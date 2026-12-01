import {
  clamp,
  dist,
  drawSceneBackdrop,
  lerp,
  ParticleSystem,
  setupHiDPICanvas,
} from '../../core/canvas-utils';
import type {
  GameHostAPI,
  GameInstance,
  GameMeta,
  GameModule,
  MetricStatus,
  ScienceComparison,
} from '../../core/game-interface';
import { drawAdditiveGlow } from '../../core/materials';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { drawQuadrupedTopLimbs, type Vec2 } from '../../core/robot-models';

type HoldKind = 'dry' | 'moss' | 'crumbly' | 'summit';

interface RockHold {
  id: number;
  x: number; // world x (-240 .. +240 relative to cliff center)
  y: number; // world y (0 = base, negative = UP! summit at -cliffHeight)
  kind: HoldKind;
  integrity: number; // 0..1 (for crumbly)
  broken: boolean;
}

interface FallingStone {
  x: number;
  y: number;
  vy: number;
  warnTimer: number;
}

interface ClimbLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  cliffHeightPx: number;
  heightM: number;
  mossRate: number;
  crumblyRate: number;
  stoneInterval: number;
  seed: number;
}

const LEVELS: ClimbLevel[] = [
  {
    name: '灵隐飞来峰·丹霞初壁',
    subtitle: '教学 · 四足支撑多边形交替攀爬',
    objective: '按 1/2/3/4 选择四只机械爪（或直接点选爪子）再点击高亮可达岩点，步步稳攀 18 m 登顶！',
    codexId: 'fl-support-poly',
    cliffHeightPx: 900,
    heightM: 18,
    mossRate: 0.16,
    crumblyRate: 0.08,
    stoneInterval: 0,
    seed: 411,
  },
  {
    name: '宝石山蛤蟆峰·青苔碎岩',
    subtitle: '标准 · 湿苔摩擦锥与风化脆岩',
    objective: '攀越 24 m 宝石山摩崖岩壁！勿在湿绿青苔与琥珀风化碎岩上久留，防打滑脱壁！',
    codexId: 'fl-friction-cone',
    cliffHeightPx: 1200,
    heightM: 24,
    mossRate: 0.28,
    crumblyRate: 0.22,
    stoneInterval: 7.5,
    seed: 523,
  },
  {
    name: '保俶绝壁·极限冲顶挑战',
    subtitle: '硬核 · 高空落石与极速稳态攀登',
    objective: '直面 30 m 保俶山绝壁与高空落石，保持极高支撑稳定裕度与满格附着力冲击 3 星！',
    codexId: 'fl-ik-workspace',
    cliffHeightPx: 1500,
    heightM: 30,
    mossRate: 0.3,
    crumblyRate: 0.28,
    stoneInterval: 5.2,
    seed: 677,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'fl-support-poly': {
    title: '四足静力学支撑多边形与质心稳定裕度',
    gameAction: '你逐肢交替移动四只机械爪，始终把机体质心稳稳锁在四足围成的翠绿支撑多边形内安全登顶。',
    realRobotFact: '攀爬机器人在抬起任一只脚时仅靠三足着壁，只有当质心投影位于三足三角形内部且留出足够稳定裕度，才不会发生倾覆。',
    realData: '三足支撑稳定裕度 SM > 15% ｜ 质心偏移实时重规划',
    codexId: 'fl-support-poly',
  },
  'fl-friction-cone': {
    title: '微刺仿生爪与库仑摩擦锥约束',
    gameAction: '你避开了低摩擦湿滑青苔并迅速离开风化碎石，像力控规划器一样优先挑选高摩擦干岩点。',
    realRobotFact: '岩壁攀爬四足足端装有微刺阵列，干岩等效摩擦系数可达 0.85；渗水青苔会使库仑摩擦锥骤缩至 0.28 导致滑脱。',
    realData: '切向力 F_t ≤ μ·F_n ｜ 干岩 μ ≈ 0.85 vs 湿苔 μ ≈ 0.28',
    codexId: 'fl-friction-cone',
  },
  'fl-ik-workspace': {
    title: '关节逆运动学（IK）可达工作空间规划',
    gameAction: '你利用每条机械腿的青色可达工作环合理规划跨步顺序，避免了关节过伸奇异位形。',
    realRobotFact: '每条腿的几何伸展上限为 L₁+L₂，越靠近伸直边界雅可比矩阵越接近奇异点，所需电机扭矩急剧飙升。',
    realData: '单腿可达跨距 0.65 m ｜ 2-Link 解析逆解 < 0.05 ms',
    codexId: 'fl-ik-workspace',
  },
};

export const feilaiClimbMeta: GameMeta = {
  id: 'feilai-climb',
  number: '06',
  shortTitle: '飞来攀岩',
  title: '飞来攀岩 · 四足绝壁登顶',
  enTitle: 'FEILAI PEAK CLIMB',
  landmark: '灵隐飞来峰 · 宝石山保俶巅',
  robotType: '微刺足攀爬四足机器狗',
  genre: '四肢逐点落足攀岩 / 重心物理',
  tagline: '挑战杭州灵隐飞来峰与宝石山丹霞绝壁！逐肢操控四只仿生机械爪抓握岩点，维持支撑多边形重心平衡稳步登顶！',
  accent: '#38bdf8',
  controlsHint: '按 1(左前)/2(右前)/3(左后)/4(右后) 或点击机械爪选腿 ｜ 点击青色高亮可达岩点迈步 ｜ 避开青苔久留与碎岩！',
  briefingSteps: [
    {
      title: '1-4 选爪，点击高亮岩点迈步',
      desc: '选中左前(1)、右前(2)、左后(3)或右后(4)机械爪，岩壁上会高亮该腿 IK 可达的岩点，点击即可伸爪抓牢！',
    },
    {
      title: '交替迈腿守住翠绿支撑多边形',
      desc: '前爪拉高后要及时把后爪跟上！始终保持四爪围绕质心均衡发力，过度拉伸会消耗大量附着稳定度。',
    },
    {
      title: '甄别干岩 / 湿苔 / 风化碎岩',
      desc: '青灰干岩最稳；绿苔湿滑久踩掉附着力；琥珀碎岩会迅速裂解脱落！双前爪触达顶峰金台即胜利！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['fl-support-poly', 'fl-friction-cone', 'fl-ik-workspace'],
};

const LIMB_NAMES = ['1 左前爪 FL', '2 右前爪 FR', '3 左后爪 RL', '4 右后爪 RR'];
const MAX_REACH_FROM_BODY = 138;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export const feilaiClimbGame: GameModule = {
  meta: feilaiClimbMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    let holds: RockHold[] = [];
    let footHoldIds: [number, number, number, number] = [0, 1, 2, 3];
    let footPos: [Vec2, Vec2, Vec2, Vec2] = [
      { x: -46, y: -90 },
      { x: 46, y: -90 },
      { x: -46, y: -15 },
      { x: 46, y: -15 },
    ];
    let bodyPos: Vec2 = { x: 0, y: -52 };
    let camY = -120;
    let selectedLimb = 0; // 0=FL, 1=FR, 2=RL, 3=RR
    let gripHealth = 100;
    let stepCount = 0;
    let slipEvents = 0;
    let stones: FallingStone[] = [];
    let nextStoneTimer = 4;
    let hoverHoldId = -1;

    const limbButtons: HTMLButtonElement[] = [];

    const getHold = (id: number): RockHold | undefined => holds.find((h) => h.id === id);

    const buildCliff = (idx: number) => {
      const cfg = LEVELS[idx] ?? LEVELS[0];
      const rand = makeRng(cfg.seed);
      holds = [];
      let id = 1;

      // Guaranteed starting 4 dry rock holds
      holds.push({ id: id++, x: -50, y: -98, kind: 'dry', integrity: 1, broken: false }); // FL
      holds.push({ id: id++, x: 50, y: -98, kind: 'dry', integrity: 1, broken: false });  // FR
      holds.push({ id: id++, x: -48, y: -18, kind: 'dry', integrity: 1, broken: false }); // RL
      holds.push({ id: id++, x: 48, y: -18, kind: 'dry', integrity: 1, broken: false });  // RR

      // Generate dense climbable tiers every ~64px up to summit
      for (let y = -162; y > -cfg.cliffHeightPx + 55; y -= 62) {
        const count = 4 + (rand() < 0.45 ? 1 : 0);
        for (let k = 0; k < count; k++) {
          const slotX = -175 + (k / (count - 1)) * 350 + (rand() - 0.5) * 44;
          const slotY = y + (rand() - 0.5) * 20;
          const r = rand();
          // Ensure at least half are sturdy dry holds so path is always fair!
          const kind: HoldKind =
            k === 1 || k === count - 2
              ? r < cfg.mossRate * 0.55
                ? 'moss'
                : 'dry'
              : r < cfg.mossRate
              ? 'moss'
              : r < cfg.mossRate + cfg.crumblyRate
              ? 'crumbly'
              : 'dry';
          holds.push({
            id: id++,
            x: clamp(slotX, -210, 210),
            y: slotY,
            kind,
            integrity: 1,
            broken: false,
          });
        }
      }

      // Summit golden ledge holds (Baoshu Summit!)
      for (const sx of [-110, -38, 38, 110]) {
        holds.push({
          id: id++,
          x: sx,
          y: -cfg.cliffHeightPx,
          kind: 'summit',
          integrity: 1,
          broken: false,
        });
      }

      footHoldIds = [1, 2, 3, 4];
      for (let i = 0; i < 4; i++) {
        const h = getHold(footHoldIds[i])!;
        footPos[i] = { x: h.x, y: h.y };
      }
      bodyPos = { x: 0, y: -58 };
      camY = -180;
    };

    const isHoldReachable = (limbIdx: number, hold: RockHold): boolean => {
      if (hold.broken) return false;
      if (footHoldIds.includes(hold.id)) return false;
      const dBody = dist(bodyPos.x, bodyPos.y, hold.x, hold.y);
      if (dBody > MAX_REACH_FROM_BODY) return false;
      // Anatomical side preference prevents tangled cross-over knots
      const isLeft = limbIdx === 0 || limbIdx === 2;
      if (isLeft && hold.x > bodyPos.x + 48) return false;
      if (!isLeft && hold.x < bodyPos.x - 48) return false;
      return true;
    };

    const selectLimb = (idx: number) => {
      selectedLimb = clamp(idx, 0, 3);
      limbButtons.forEach((b, i) => b.classList.toggle('is-active', i === selectedLimb));
      host.audio.playHover();
    };

    const moveLimbToHold = (limbIdx: number, hold: RockHold) => {
      if (finished || paused) return;
      if (!isHoldReachable(limbIdx, hold)) {
        host.audio.playWarning();
        return;
      }

      footHoldIds[limbIdx] = hold.id;
      stepCount++;
      host.audio.playBolt();

      // Auto-advance limb selector in ergonomic climbing rhythm (FL -> FR -> RL -> RR)
      const nextOrder = [1, 2, 3, 0];
      selectLimb(nextOrder[limbIdx]);

      const { width: w, height: h } = canvasHandle.getSize();
      const sx = getCliffCenterX(w) + hold.x;
      const sy = h * 0.54 + (hold.y - camY);
      particles.burst(sx, sy, 8, hold.kind === 'summit' ? '#fbbf24' : '#38bdf8', 100, 3, 0.35, 90);

      if (hold.kind === 'moss') {
        host.hud.pushToast('踩上灵隐湿滑青苔点 (μ=0.32)！附着力正在下滑，请尽快移走该爪！', 'caution', '低摩擦告警');
      } else if (hold.kind === 'crumbly') {
        host.hud.pushToast('踩上丹霞风化碎石点！岩点即将崩裂，请迅速迈向稳固干岩！', 'caution', '脆岩告警');
      }

      // Check summit victory: either front claw on summit & body near top, or both front claws on summit
      const flHold = getHold(footHoldIds[0]);
      const frHold = getHold(footHoldIds[1]);
      if (flHold?.kind === 'summit' && frHold?.kind === 'summit') {
        finishClimb(true, `四足机器狗成功登顶 ${LEVELS[levelIdx].name}！共迈出 ${stepCount} 步，剩余附着力 ${Math.round(gripHealth)}%。`);
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      limbButtons.length = 0;
      const deck = host.hud.getTactileDeck();
      for (let i = 0; i < 4; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn${i === selectedLimb ? ' is-active' : ''}`;
        b.textContent = LIMB_NAMES[i];
        b.addEventListener('click', () => selectLimb(i));
        deck.appendChild(b);
        limbButtons.push(b);
      }
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      stones = [];
      nextStoneTimer = Math.max(2.5, cfg.stoneInterval * 0.7);
      finished = false;
      simTime = 0;
      gripHealth = 100;
      stepCount = 0;
      slipEvents = 0;
      selectedLimb = 0;
      buildCliff(levelIdx);

      host.hud.setMetrics([
        { id: 'alt', label: '攀岩垂直高度', value: `0.0 / ${cfg.heightM} m`, ratio: 0, status: 'info' },
        { id: 'grip', label: '微刺附着稳定', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'margin', label: '支撑多边形裕度', value: '良好', ratio: 0.9, status: 'nominal' },
        { id: 'limb', label: '当前操控机械爪', value: LIMB_NAMES[0], status: 'info' },
      ]);
      mountDeck();
      host.hud.pushToast(`已就位 ${cfg.name}：点击青色高亮岩点依次上移四只机械爪，双前爪登顶金台过关！`, 'info', '绝壁启攀');
    };

    const finishClimb = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const altM = clamp((-bodyPos.y / cfg.cliffHeightPx) * cfg.heightM, 0, cfg.heightM);
      const score = Math.round(
        (won ? 680 : 120) +
          altM * 18 +
          gripHealth * 5 -
          slipEvents * 60 -
          Math.max(0, stepCount - 28) * 6
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (gripHealth >= 65 && slipEvents <= 1) stars = 2;
        if (gripHealth >= 82 && slipEvents === 0) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: Math.max(0, score),
        summary,
        metrics: [
          { label: '攀升高度', value: `${altM.toFixed(1)} / ${cfg.heightM} m` },
          { label: '剩余微刺附着力', value: `${Math.round(gripHealth)}%` },
          { label: '攀爬总步数 / 滑脱', value: `${stepCount} 步 · ${slipEvents} 次` },
          { label: '耗时', value: `${simTime.toFixed(1)} s` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['fl-support-poly'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;

      // Smoothly move foot visuals toward their target holds
      let sumX = 0;
      let sumY = 0;
      let mossFeet = 0;
      let maxStretch = 0;

      for (let i = 0; i < 4; i++) {
        const h = getHold(footHoldIds[i]);
        if (!h) continue;
        footPos[i].x = lerp(footPos[i].x, h.x, clamp(dt * 12, 0, 1));
        footPos[i].y = lerp(footPos[i].y, h.y, clamp(dt * 12, 0, 1));
        sumX += footPos[i].x;
        sumY += footPos[i].y;

        if (h.kind === 'moss') mossFeet++;
        if (h.kind === 'crumbly') {
          h.integrity -= dt * 0.42;
          if (h.integrity <= 0) {
            h.broken = true;
            slipEvents++;
            gripHealth = Math.max(0, gripHealth - 18);
            host.audio.playCritical();
            // Emergency auto-grab nearest intact lower hold
            const fallback = holds
              .filter((cand) => !cand.broken && !footHoldIds.includes(cand.id) && cand.y >= h.y - 20)
              .sort((a, b) => dist(a.x, a.y, h.x, h.y) - dist(b.x, b.y, h.x, h.y))[0];
            if (fallback) footHoldIds[i] = fallback.id;
            host.hud.pushToast('风化脆岩崩裂！微刺爪应急下抓稳住机身，消耗 18% 附着力！', 'critical', '脆岩崩裂');
          }
        }
      }

      const targetBodyX = sumX * 0.25;
      const targetBodyY = sumY * 0.25;
      bodyPos.x = lerp(bodyPos.x, targetBodyX, clamp(dt * 7, 0, 1));
      bodyPos.y = lerp(bodyPos.y, targetBodyY, clamp(dt * 7, 0, 1));
      camY = lerp(camY, bodyPos.y - 68, clamp(dt * 4.5, 0, 1));

      for (let i = 0; i < 4; i++) {
        maxStretch = Math.max(maxStretch, dist(bodyPos.x, bodyPos.y, footPos[i].x, footPos[i].y));
      }

      // Compute stability margin based on limb span balance
      const overStretch = Math.max(0, maxStretch - 108);
      const drain = mossFeet * 5.2 + overStretch * 0.14;
      if (drain > 0) {
        gripHealth = Math.max(0, gripHealth - drain * dt);
      } else {
        gripHealth = Math.min(100, gripHealth + 2.8 * dt);
      }

      // Falling limestone pebbles on L2/L3
      if (cfg.stoneInterval > 0) {
        nextStoneTimer -= dt;
        if (nextStoneTimer <= 0) {
          nextStoneTimer = cfg.stoneInterval * (0.8 + Math.random() * 0.4);
          stones.push({
            x: bodyPos.x + (Math.random() - 0.5) * 140,
            y: camY - 380,
            vy: 340,
            warnTimer: 1.1,
          });
        }
        for (let i = stones.length - 1; i >= 0; i--) {
          const st = stones[i];
          if (st.warnTimer > 0) {
            st.warnTimer -= dt;
            continue;
          }
          st.y += st.vy * dt;
          if (dist(st.x, st.y, bodyPos.x, bodyPos.y) < 34) {
            gripHealth = Math.max(0, gripHealth - 16);
            slipEvents++;
            host.audio.playHit(0.9);
            host.hud.pushToast('遭到高空滚石擦碰！附着力下降 16%！', 'critical', '落石冲击');
            stones.splice(i, 1);
            continue;
          }
          if (st.y > camY + 460) stones.splice(i, 1);
        }
      }

      particles.update(dt);

      const altM = clamp((-bodyPos.y / cfg.cliffHeightPx) * cfg.heightM, 0, cfg.heightM);
      const marginRatio = clamp(1 - overStretch / 45, 0.15, 1);
      const gripStatus: MetricStatus = gripHealth < 35 ? 'critical' : gripHealth < 65 ? 'caution' : 'nominal';

      host.hud.updateMetric('alt', {
        value: `${altM.toFixed(1)} / ${cfg.heightM} m`,
        ratio: clamp(altM / cfg.heightM, 0, 1),
        status: 'info',
      });
      host.hud.updateMetric('grip', {
        value: `${Math.round(gripHealth)}%`,
        ratio: gripHealth / 100,
        status: gripStatus,
      });
      host.hud.updateMetric('margin', {
        value: marginRatio > 0.7 ? '宽裕稳定' : marginRatio > 0.4 ? '略微拉伸' : '过伸临界!',
        ratio: marginRatio,
        status: marginRatio > 0.7 ? 'nominal' : marginRatio > 0.4 ? 'caution' : 'critical',
      });
      host.hud.updateMetric('limb', {
        value: LIMB_NAMES[selectedLimb],
        status: 'info',
      });

      if (gripHealth <= 0) {
        finishClimb(false, '四足微刺附着力耗尽发生脱壁！注意及时移开湿滑青苔并交替收拢四肢防止过度拉伸。');
      }
    };

    const getCliffCenterX = (w: number): number => Math.round((w - 304) * 0.50);

    const worldToScreen = (wx: number, wy: number, w: number, h: number): Vec2 => ({
      x: getCliffCenterX(w) + wx,
      y: h * 0.54 + (wy - camY),
    });

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      drawSceneBackdrop(ctx, 'feilai', w, h, 0.25, 0.34);

      const cliffCx = getCliffCenterX(w);
      const cliffW = 446;
      const cliffLeft = cliffCx - cliffW * 0.5;

      // Towering Danxia Limestone Cliff Column
      const rockGrad = ctx.createLinearGradient(cliffLeft, 0, cliffLeft + cliffW, 0);
      rockGrad.addColorStop(0, 'rgba(20, 30, 42, 0.94)');
      rockGrad.addColorStop(0.5, 'rgba(34, 46, 58, 0.96)');
      rockGrad.addColorStop(1, 'rgba(18, 28, 38, 0.94)');
      ctx.fillStyle = rockGrad;
      ctx.fillRect(cliffLeft, 0, cliffW, h);

      ctx.strokeStyle = 'rgba(130, 224, 214, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cliffLeft, 0);
      ctx.lineTo(cliffLeft, h);
      ctx.moveTo(cliffLeft + cliffW, 0);
      ctx.lineTo(cliffLeft + cliffW, h);
      ctx.stroke();

      // Summit Baoshu Golden Terrace Banner
      const summitS = worldToScreen(0, -cfg.cliffHeightPx, w, h);
      if (summitS.y > -60 && summitS.y < h + 80) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.fillRect(cliffLeft, summitS.y - 34, cliffW, 38);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cliffLeft, summitS.y + 4);
        ctx.lineTo(cliffLeft + cliffW, summitS.y + 4);
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲ 保俶观景峰顶 · 双前爪抓牢金色岩点即登顶 ▲', cliffCx, summitS.y - 12);
      }

      // IK Reachable Workspace Circle around Body (Physics X-Ray or always subtle)
      const bodyS = worldToScreen(bodyPos.x, bodyPos.y, w, h);
      ctx.strokeStyle = physicsOverlay ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(bodyS.x, bodyS.y, MAX_REACH_FROM_BODY, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Rock Holds
      for (const hold of holds) {
        if (hold.broken) continue;
        const p = worldToScreen(hold.x, hold.y, w, h);
        if (p.y < -30 || p.y > h + 30) continue;

        const reachable = isHoldReachable(selectedLimb, hold);
        const hovered = hold.id === hoverHoldId && reachable;

        if (reachable) {
          drawAdditiveGlow(ctx, p.x, p.y, hovered ? 26 : 18, '56, 189, 248', hovered ? 0.65 : 0.32);
        }

        // Hold rock shape
        ctx.fillStyle =
          hold.kind === 'summit'
            ? '#fbbf24'
            : hold.kind === 'moss'
            ? '#16a34a'
            : hold.kind === 'crumbly'
            ? '#d97706'
            : '#64748b';
        ctx.strokeStyle = reachable ? '#93c5fd' : 'rgba(226, 232, 240, 0.4)';
        ctx.lineWidth = hovered ? 3 : reachable ? 2.2 : 1.3;

        ctx.beginPath();
        ctx.roundRect(p.x - 14, p.y - 9, 28, 18, 7);
        ctx.fill();
        ctx.stroke();

        // Crumbly fracture progress bar
        if (hold.kind === 'crumbly' && hold.integrity < 0.99) {
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(p.x - 12, p.y + 11, 24 * clamp(hold.integrity, 0, 1), 3);
        }

        // Tiny semantic cue on special holds
        if (hold.kind === 'moss' || hold.kind === 'crumbly') {
          ctx.fillStyle = hold.kind === 'moss' ? '#bbf7d0' : '#fef3c7';
          ctx.font = '700 9px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(hold.kind === 'moss' ? '苔' : '脆', p.x, p.y + 3);
        }
      }

      // Physics X-Ray Overlay (V): Support Polygon + Center of Mass Crosshair!
      const screenFeet: [Vec2, Vec2, Vec2, Vec2] = [
        worldToScreen(footPos[0].x, footPos[0].y, w, h),
        worldToScreen(footPos[1].x, footPos[1].y, w, h),
        worldToScreen(footPos[2].x, footPos[2].y, w, h),
        worldToScreen(footPos[3].x, footPos[3].y, w, h),
      ];

      if (physicsOverlay) {
        // Order: FL -> FR -> RR -> RL
        ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(screenFeet[0].x, screenFeet[0].y);
        ctx.lineTo(screenFeet[1].x, screenFeet[1].y);
        ctx.lineTo(screenFeet[3].x, screenFeet[3].y);
        ctx.lineTo(screenFeet[2].x, screenFeet[2].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Draw Articulated 4-Limb Climbing Quadruped Dog!
      drawQuadrupedTopLimbs(ctx, bodyS.x, bodyS.y, 0, screenFeet, selectedLimb, '#38bdf8', 1.05);

      // CoM dot in X-ray mode
      if (physicsOverlay) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bodyS.x, bodyS.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw limb number badges next to each claw so clicking/selecting is effortless
      for (let i = 0; i < 4; i++) {
        const f = screenFeet[i];
        const active = i === selectedLimb;
        ctx.fillStyle = active ? '#fbbf24' : 'rgba(6, 15, 28, 0.88)';
        ctx.strokeStyle = active ? '#ffffff' : '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(f.x + (i % 2 === 0 ? -18 : 18), f.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = active ? '#05111e' : '#e0f2fe';
        ctx.font = '800 10.5px "Cascadia Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), f.x + (i % 2 === 0 ? -18 : 18), f.y + 3.8);
      }

      // Draw Falling Limestone Pebbles & Telegraph Lines
      for (const st of stones) {
        const sp = worldToScreen(st.x, st.y, w, h);
        if (st.warnTimer > 0) {
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(sp.x, 0);
          ctx.lineTo(sp.x, h);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fb7185';
          ctx.font = '800 12px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('▼ 落石预警', sp.x, 82);
        } else {
          ctx.fillStyle = '#cbd5e1';
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      particles.draw(ctx);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      let bestId = -1;
      let bestD = 30;
      for (const hold of holds) {
        if (hold.broken) continue;
        const p = worldToScreen(hold.x, hold.y, w, h);
        const d = dist(mx, my, p.x, p.y);
        if (d < bestD) {
          bestD = d;
          bestId = hold.id;
        }
      }
      hoverHoldId = bestId;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished || e.button !== 0) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();

      // First check if user clicked one of the 4 feet to select that limb!
      for (let i = 0; i < 4; i++) {
        const f = worldToScreen(footPos[i].x, footPos[i].y, w, h);
        if (dist(mx, my, f.x, f.y) < 26) {
          selectLimb(i);
          return;
        }
      }

      // Otherwise check if user clicked a reachable rock hold
      let clickedHold: RockHold | null = null;
      let bestD = 32;
      for (const hold of holds) {
        if (hold.broken) continue;
        const p = worldToScreen(hold.x, hold.y, w, h);
        const d = dist(mx, my, p.x, p.y);
        if (d < bestD) {
          bestD = d;
          clickedHold = hold;
        }
      }
      if (clickedHold) {
        moveLimbToHold(selectedLimb, clickedHold);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      if (e.key === '1') selectLimb(0);
      else if (e.key === '2') selectLimb(1);
      else if (e.key === '3') selectLimb(2);
      else if (e.key === '4') selectLimb(3);
      else if (e.code === 'Space') {
        e.preventDefault();
        selectLimb((selectedLimb + 1) % 4);
      }
    };

    canvasHandle.canvas.addEventListener('pointermove', onPointerMove);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);

    resetLevel(levelIdx);

    let lastTime = performance.now();
    let lastDraw = 0;
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (paused || document.hidden || finished) {
        lastTime = now;
        return;
      }
      if (now - lastDraw < getTargetFrameIntervalMs(false)) return;
      const dt = clamp((now - lastTime) * 0.001, 0.001, 0.04);
      lastTime = now;
      lastDraw = now;

      const t0 = performance.now();
      update(dt);
      draw();
      reportRenderCostMs(performance.now() - t0);
    };
    rafId = requestAnimationFrame(loop);

    return {
      destroy() {
        cancelAnimationFrame(rafId);
        canvasHandle.canvas.removeEventListener('pointermove', onPointerMove);
        canvasHandle.canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('keydown', onKeyDown);
        canvasHandle.destroy();
      },
      setLevel(idx: number) {
        resetLevel(idx);
      },
      restart() {
        resetLevel(levelIdx);
      },
      setPaused(p: boolean) {
        paused = p;
      },
      setPhysicsOverlay(enabled: boolean) {
        physicsOverlay = enabled;
      },
    };
  },
};
