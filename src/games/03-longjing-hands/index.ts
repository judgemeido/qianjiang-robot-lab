import {
  clamp,
  dist,
  drawSceneBackdrop,
  drawVectorArrow,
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
import { drawDexterousHand } from '../../core/robot-models';

type SprigKind = 'bud' | 'old' | 'ladybug';

interface TeaItem {
  id: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  phase: number;
  kind: SprigKind;
  picked: boolean;
  crushed: boolean;
  respawnTimer: number;
}

interface FlyingBud {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

interface LevelCfg {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  targetBuds: number;
  timeLimit: number;
  breezeAmp: number;
  breezeFreq: number;
  sweetMin: number;
  sweetMax: number;
  budCount: number;
  oldCount: number;
  bugCount: number;
}

const LEVELS: LevelCfg[] = [
  {
    name: '梅家坞晨雾·柔顺采青',
    subtitle: '教学 · 视触觉微力甜区捏摘',
    objective: '移至泛金嫩绿的“明前特级一芽一叶”上方，按住鼠标/空格将指尖力控在 0.55–1.25 N 翠绿甜区松手采摘 10 颗！',
    codexId: 'lj-visuotactile',
    targetBuds: 10,
    timeLimit: 60,
    breezeAmp: 12,
    breezeFreq: 1.1,
    sweetMin: 0.55,
    sweetMax: 1.25,
    budCount: 6,
    oldCount: 5,
    bugCount: 2,
  },
  {
    name: '狮峰山春风·动态晃枝',
    subtitle: '标准 · 阻抗柔顺对抗山风晃动',
    objective: '在阵阵山风晃动中采摘 14 颗特级明前芽，按 E 开启阻抗柔顺阻尼防止误捏碎嫩芽！',
    codexId: 'lj-impedance',
    targetBuds: 14,
    timeLimit: 65,
    breezeAmp: 28,
    breezeFreq: 1.65,
    sweetMin: 0.58,
    sweetMax: 1.22,
    budCount: 7,
    oldCount: 7,
    bugCount: 3,
  },
  {
    name: '御茶园竞速·微距极精分拣',
    subtitle: '硬核 · 窄力控窗口与生态护虫',
    objective: '68 秒内在强春风与瓢虫栖息茶蓬中零失误采满 18 颗明前龙井嫩芽，冲击 3 星茶艺大师！',
    codexId: 'lj-fine-vision',
    targetBuds: 18,
    timeLimit: 68,
    breezeAmp: 40,
    breezeFreq: 2.1,
    sweetMin: 0.62,
    sweetMax: 1.18,
    budCount: 8,
    oldCount: 9,
    bugCount: 4,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'lj-visuotactile': {
    title: 'GelSight 视触觉传感器与微牛级指尖感知',
    gameAction: '你盯着指尖触觉环，将抓握力精准控制在 0.55–1.25 N 甜区后迅速释力提摘，既不打滑也不捏碎。',
    realRobotFact: '视触觉灵巧手在透明弹性硅胶下布置微距镜头与三色光，能以 0.05 N 分辨率感知接触法向力与切向微滑移。',
    realData: '法向力分辨率 0.05 N ｜ 采样率 120 Hz ｜ 防压损采摘成功率 > 96%',
    codexId: 'lj-visuotactile',
  },
  'lj-impedance': {
    title: '阻抗与导纳柔顺力控防捏碎机制',
    gameAction: '面对山风晃动的茶枝，开启柔顺阻抗阻尼让指尖夹力增速柔和可控，避免刚性碰撞碾碎娇嫩茶芽。',
    realRobotFact: '通过虚拟弹簧-阻尼方程 F = K(x_d - x) + B(v_d - v)，灵巧手能像人类手指一样“以柔克刚”贴合随风晃动的柔软目标。',
    realData: '虚拟刚度 K 可实时调节 ｜ 接触冲击峰值降低 70%',
    codexId: 'lj-impedance',
  },
  'lj-fine-vision': {
    title: '眼在手上（Eye-in-Hand）微距视觉分级',
    gameAction: '你凭腕部微距视框从密集老叶与瓢虫间准确锁定了泛金一芽一叶，并保持了极高采青纯度。',
    realRobotFact: '手腕微型 RGB-D 相机在距茶蓬 15 cm 处实时完成语义分割与 6D 芽柄位姿估计，精准区分明前嫩芽与老化粗叶。',
    realData: '腕部微距定位 ±0.4 mm ｜ 单芽采摘节拍 < 1.8 s',
    codexId: 'lj-fine-vision',
  },
};

export const longjingHandsMeta: GameMeta = {
  id: 'longjing-hands',
  number: '03',
  shortTitle: '龙井采青',
  title: '龙井采青 · 灵巧手微力茶艺',
  enTitle: 'LONGJING TACTILE HARVEST',
  landmark: '西湖龙井村 · 梅家坞明前茶山',
  robotType: '五指视触觉灵巧手',
  genre: '模拟微力控 / 精准捏摘',
  tagline: '操控装备 GelSight 视触觉指尖的五指灵巧手，在梅家坞晨雾茶山精准控力捏摘“一芽一叶”明前西湖龙井！',
  accent: '#34d399',
  controlsHint: '鼠标移动或 WASD 定位灵巧手 ｜ 按住鼠标左键 / Space 施加捏力，进入翠绿甜区松手采摘 ｜ E 切换阻抗柔顺阻尼',
  briefingSteps: [
    {
      title: '瞄准明前“一芽一叶”',
      desc: '移动五指灵巧手对准泛着金绿光泽的嫩芽（避开深绿老叶与红色七星瓢虫），腕部视觉框会自动锁定目标。',
    },
    {
      title: '控力环进入翠绿甜区松手',
      desc: '按住左键或 Space 缓慢加压：力太小(<0.55N)会滑脱，力太大(>1.25N)会捏碎失汁；亮起翠绿瞬间松手完美采青！',
    },
    {
      title: '开启阻抗柔顺稳抗春风',
      desc: '按 E 切换“阻抗柔顺模式”可放缓指尖加压斜率并平滑抗抖，助你在晃动茶枝上轻松打出高连击！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['lj-visuotactile', 'lj-impedance', 'lj-fine-vision'],
};

export const longjingHandsGame: GameModule = {
  meta: longjingHandsMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    let handX = 480;
    let handY = 300;
    let targetHandX = 480;
    let targetHandY = 300;
    let isPinching = false;
    let gripForce = 0; // 0..2.1 N
    let complianceMode = true;

    let items: TeaItem[] = [];
    let flyingBuds: FlyingBud[] = [];
    let nextId = 1;

    let budsPicked = 0;
    let crushedCount = 0;
    let slipCount = 0;
    let wrongCount = 0;
    let combo = 0;
    let maxCombo = 0;
    let timeLeft = 60;
    let qualityScore = 100;
    let lockedItem: TeaItem | null = null;

    const keys = { w: false, a: false, s: false, d: false };
    let complianceBtn: HTMLButtonElement | null = null;

    const spawnItem = (kind: SprigKind, w: number, h: number): TeaItem => {
      const marginX = Math.max(120, w * 0.14);
      const rightPad = Math.max(260, w * 0.28);
      const bx = marginX + Math.random() * Math.max(160, w - marginX - rightPad);
      const by = h * 0.25 + Math.random() * (h * 0.44);
      return {
        id: nextId++,
        baseX: bx,
        baseY: by,
        x: bx,
        y: by,
        phase: Math.random() * Math.PI * 2,
        kind,
        picked: false,
        crushed: false,
        respawnTimer: 0,
      };
    };

    const populateField = () => {
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      items = [];
      for (let i = 0; i < cfg.budCount; i++) items.push(spawnItem('bud', w, h));
      for (let i = 0; i < cfg.oldCount; i++) items.push(spawnItem('old', w, h));
      for (let i = 0; i < cfg.bugCount; i++) items.push(spawnItem('ladybug', w, h));
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();

      const compBtn = document.createElement('button');
      compBtn.type = 'button';
      compBtn.className = `deck-ctrl-btn${complianceMode ? ' is-active' : ''}`;
      compBtn.textContent = complianceMode ? '阻抗柔顺: 开 (E)' : '阻抗柔顺: 关 (E)';
      compBtn.addEventListener('click', () => {
        complianceMode = !complianceMode;
        host.audio.playSwitch();
        compBtn.classList.toggle('is-active', complianceMode);
        compBtn.textContent = complianceMode ? '阻抗柔顺: 开 (E)' : '阻抗柔顺: 关 (E)';
        host.hud.pushToast(
          complianceMode
            ? '已开启虚拟阻抗阻尼：指尖力控斜率柔和，大幅降低捏碎嫩芽风险！'
            : '已切换刚性高速夹持：加压更快但需极致精准控手！',
          'info',
          '柔顺控制切换'
        );
      });
      complianceBtn = compBtn;
      deck.appendChild(compBtn);

      const pinchBtn = document.createElement('button');
      pinchBtn.type = 'button';
      pinchBtn.className = 'deck-ctrl-btn is-gold';
      pinchBtn.textContent = '按住控力采青 (Space)';
      pinchBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        beginPinch();
      });
      pinchBtn.addEventListener('pointerup', () => releasePinch());
      pinchBtn.addEventListener('pointerleave', () => {
        if (isPinching) releasePinch();
      });
      deck.appendChild(pinchBtn);
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      particles.clear();
      flyingBuds = [];
      finished = false;
      simTime = 0;

      handX = w * 0.42;
      handY = h * 0.48;
      targetHandX = handX;
      targetHandY = handY;
      isPinching = false;
      gripForce = 0;
      complianceMode = true;

      budsPicked = 0;
      crushedCount = 0;
      slipCount = 0;
      wrongCount = 0;
      combo = 0;
      maxCombo = 0;
      timeLeft = cfg.timeLimit;
      qualityScore = 100;
      lockedItem = null;

      populateField();

      host.hud.setMetrics([
        { id: 'buds', label: '明前嫩芽入篓', value: `0 / ${cfg.targetBuds}`, ratio: 0, status: 'info' },
        { id: 'force', label: '指尖视触觉力', value: '0.00 N', ratio: 0, status: 'info' },
        { id: 'purity', label: '茶青品质 / 连击', value: '100% · 0x', ratio: 1, status: 'nominal' },
        { id: 'time', label: '清明晨露计时', value: `${cfg.timeLimit.toFixed(0)} s`, ratio: 1, status: 'nominal' },
      ]);
      mountDeck();
      host.hud.pushToast(`已抵达 ${cfg.name}：按住鼠标或空格将捏力停在翠绿区间再松手！`, 'info', '采青就绪');
    };

    const finishSession = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const score = Math.round(
        (won ? 600 : 150) +
          budsPicked * 55 +
          maxCombo * 38 +
          qualityScore * 4 +
          timeLeft * 6 -
          crushedCount * 35
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (qualityScore >= 75 && crushedCount <= 2) stars = 2;
        if (qualityScore >= 88 && crushedCount <= 1 && maxCombo >= 5) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: Math.max(0, score),
        summary,
        metrics: [
          { label: '采摘特级嫩芽', value: `${budsPicked} / ${cfg.targetBuds} 颗` },
          { label: '茶青完好品质', value: `${Math.round(qualityScore)}%` },
          { label: '最高连续完好采青', value: `${maxCombo}x` },
          { label: '捏碎 / 滑脱 / 误采', value: `${crushedCount} / ${slipCount} / ${wrongCount}` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['lj-visuotactile'],
      });
    };

    const beginPinch = () => {
      if (finished || paused) return;
      isPinching = true;
      gripForce = 0.08;
      host.audio.playServo(1.05);
    };

    const releasePinch = () => {
      if (!isPinching || finished || paused) return;
      isPinching = false;
      const cfg = LEVELS[levelIdx];
      const f = gripForce;
      gripForce = 0;

      if (!lockedItem) {
        host.audio.playHover();
        return;
      }

      const item = lockedItem;
      if (item.kind === 'bud') {
        if (f < cfg.sweetMin) {
          // Too gentle -> slipped!
          slipCount++;
          combo = 0;
          host.audio.playWarning();
          particles.popText(item.x, item.y - 24, `滑脱 (${f.toFixed(2)}N 偏轻)`, '#7dd3fc', 13);
          host.hud.pushToast(`捏力 ${f.toFixed(2)} N 低于静摩擦阈值，茶芽从指腹滑脱！`, 'caution', '切向滑移检测');
        } else if (f <= cfg.sweetMax) {
          // PERFECT PLUCK!
          item.picked = true;
          item.respawnTimer = 2.6;
          budsPicked++;
          combo++;
          maxCombo = Math.max(maxCombo, combo);
          host.audio.playPluck(true);
          particles.burst(item.x, item.y, 12, '#a3e635', 110, 3.5, 0.45, 70);
          particles.popText(item.x, item.y - 24, `一芽一叶! ${f.toFixed(2)}N (${combo}x)`, '#34d399', 15);
          flyingBuds.push({ x: item.x, y: item.y, vx: 0, vy: -90, t: 0 });
          if (combo % 3 === 0) {
            host.hud.pushToast(`连续 ${combo} 次微牛级完好采青！视触觉柔顺闭环表现卓越！`, 'nominal', '明前特级连摘');
          }
          if (budsPicked >= cfg.targetBuds) {
            finishSession(true, `圆满采满 ${budsPicked} 颗明前西湖龙井特级嫩芽！茶青完好度 ${Math.round(qualityScore)}%。`);
          }
        } else {
          // Over-squeezed (should already trigger live, fallback here)
          crushItem(item, f);
        }
      } else if (item.kind === 'old') {
        item.picked = true;
        item.respawnTimer = 3.2;
        wrongCount++;
        combo = 0;
        qualityScore = Math.max(20, qualityScore - 10);
        host.audio.playPluck(false);
        particles.burst(item.x, item.y, 8, '#65a30d', 80, 3, 0.4, 90);
        particles.popText(item.x, item.y - 24, '误采老化粗叶 -10%', '#fbbf24', 14);
        host.hud.pushToast('腕部视觉提示：深绿宽叶为老化粗叶，请专挑泛金尖芽！', 'caution', '品质分级告警');
      } else {
        item.picked = true;
        item.respawnTimer = 4.0;
        wrongCount++;
        combo = 0;
        qualityScore = Math.max(20, qualityScore - 14);
        host.audio.playCritical();
        particles.burst(item.x, item.y, 10, '#fb7185', 100, 3.5, 0.45, 110);
        particles.popText(item.x, item.y - 24, '惊扰茶园瓢虫 -14%', '#fb7185', 14);
        host.hud.pushToast('生态保护提醒：茶山七星瓢虫是天然益虫，请柔顺避让！', 'critical', '生态误触');
      }
    };

    const crushItem = (item: TeaItem, f: number) => {
      item.crushed = true;
      item.picked = true;
      item.respawnTimer = 2.8;
      crushedCount++;
      combo = 0;
      qualityScore = Math.max(20, qualityScore - 12);
      isPinching = false;
      gripForce = 0;
      host.audio.playPluck(false);
      particles.burst(item.x, item.y, 14, '#84cc16', 140, 4, 0.5, 160);
      particles.popText(item.x, item.y - 24, `过载捏碎! ${f.toFixed(2)}N`, '#fb7185', 15);
      host.hud.pushToast(`法向力飙升至 ${f.toFixed(2)} N 捏碎了嫩芽！请在翠绿甜区及时松手！`, 'critical', '微力过载');
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      simTime += dt;
      timeLeft = Math.max(0, timeLeft - dt);

      // Keyboard nudge support in addition to smooth mouse follow
      const kbSpeed = 340;
      if (keys.a) targetHandX -= kbSpeed * dt;
      if (keys.d) targetHandX += kbSpeed * dt;
      if (keys.w) targetHandY -= kbSpeed * dt;
      if (keys.s) targetHandY += kbSpeed * dt;
      targetHandX = clamp(targetHandX, 55, w - 55);
      targetHandY = clamp(targetHandY, 75, h - 75);

      const followK = complianceMode ? 12 : 18;
      handX = lerp(handX, targetHandX, clamp(dt * followK, 0, 1));
      handY = lerp(handY, targetHandY, clamp(dt * followK, 0, 1));

      // Update swaying tea canopy sprigs
      const gust = Math.sin(simTime * cfg.breezeFreq) + 0.45 * Math.sin(simTime * cfg.breezeFreq * 2.1 + 1.2);
      let nearest: TeaItem | null = null;
      let bestDist = 42;
      const tipX = handX - 11;
      const tipY = handY;

      for (const it of items) {
        if (it.picked) {
          it.respawnTimer -= dt;
          if (it.respawnTimer <= 0) {
            const fresh = spawnItem(it.kind, w, h);
            it.baseX = fresh.baseX;
            it.baseY = fresh.baseY;
            it.x = fresh.x;
            it.y = fresh.y;
            it.picked = false;
            it.crushed = false;
          }
          continue;
        }
        const swayX = (gust * cfg.breezeAmp) * (0.65 + 0.35 * Math.sin(it.phase));
        const swayY = Math.cos(simTime * cfg.breezeFreq * 1.3 + it.phase) * (cfg.breezeAmp * 0.28);
        it.x = it.baseX + swayX;
        it.y = it.baseY + swayY;

        const d = dist(tipX, tipY, it.x, it.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = it;
        }
      }
      lockedItem = nearest;

      // Update tactile grip force ramp while holding
      if (isPinching) {
        const inSweet = gripForce >= cfg.sweetMin && gripForce <= cfg.sweetMax;
        // Impedance compliance visibly slows ramp inside sweet-spot so players feel virtual damping!
        const rate = complianceMode ? (inSweet ? 0.62 : 1.05) : 1.85;
        gripForce = clamp(gripForce + rate * dt, 0, 2.0);

        if (lockedItem && lockedItem.kind === 'bud' && gripForce > cfg.sweetMax + 0.16) {
          crushItem(lockedItem, gripForce);
        }
      } else {
        gripForce = Math.max(0, gripForce - dt * 5);
      }

      // Animate plucked buds arcing into celadon basket at bottom-center
      const basketX = w * 0.46;
      const basketY = h * 0.84;
      for (let i = flyingBuds.length - 1; i >= 0; i--) {
        const fb = flyingBuds[i];
        fb.t += dt * 1.9;
        fb.x = lerp(fb.x, basketX, dt * 6);
        fb.y = lerp(fb.y, basketY, dt * 6) - Math.sin(clamp(fb.t, 0, 1) * Math.PI) * 3.5;
        if (fb.t >= 1) flyingBuds.splice(i, 1);
      }

      particles.update(dt);

      // Update HUD
      const inSweet = gripForce >= cfg.sweetMin && gripForce <= cfg.sweetMax;
      const forceStatus: MetricStatus =
        gripForce > cfg.sweetMax ? 'critical' : inSweet ? 'nominal' : 'info';

      host.hud.updateMetric('buds', {
        value: `${budsPicked} / ${cfg.targetBuds}`,
        ratio: clamp(budsPicked / cfg.targetBuds, 0, 1),
        status: budsPicked >= cfg.targetBuds ? 'nominal' : 'info',
      });
      host.hud.updateMetric('force', {
        value: `${gripForce.toFixed(2)} N`,
        ratio: clamp(gripForce / 1.8, 0, 1),
        status: forceStatus,
      });
      host.hud.updateMetric('purity', {
        value: `${Math.round(qualityScore)}% · ${combo}x`,
        ratio: qualityScore / 100,
        status: qualityScore < 65 ? 'caution' : 'nominal',
      });
      host.hud.updateMetric('time', {
        value: `${Math.ceil(timeLeft)} s`,
        ratio: clamp(timeLeft / cfg.timeLimit, 0, 1),
        status: timeLeft < 12 ? 'critical' : timeLeft < 24 ? 'caution' : 'nominal',
      });

      if (timeLeft <= 0 && !finished) {
        finishSession(false, `晨露采青时段结束，已入篓 ${budsPicked}/${cfg.targetBuds} 颗明前芽。开启阻抗柔顺可更稳更快！`);
      }
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      drawSceneBackdrop(ctx, 'longjing', w, h, 0.24, 0.34);

      // Soft foreground tea bush canopy silhouettes
      ctx.fillStyle = 'rgba(8, 38, 32, 0.72)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 36) {
        const y = h * 0.76 + Math.sin(x * 0.014 + simTime * 0.8) * 14;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Draw swaying tea branches & botanical items
      for (const it of items) {
        if (it.picked) continue;
        // Branch twig connecting downward
        ctx.strokeStyle = 'rgba(52, 118, 86, 0.62)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(it.baseX, it.baseY + 46);
        ctx.quadraticCurveTo(it.baseX, it.baseY + 18, it.x, it.y);
        ctx.stroke();

        const isLocked = lockedItem?.id === it.id;

        if (it.kind === 'bud') {
          // Radiant Tender Longjing Twin-Leaf Bud ("明前特级一芽一叶")
          drawAdditiveGlow(ctx, it.x, it.y, isLocked ? 30 : 20, '163, 230, 53', isLocked ? 0.55 : 0.28);
          ctx.save();
          ctx.translate(it.x, it.y);
          // Central golden-lime upright spear bud
          ctx.fillStyle = '#bef264';
          ctx.strokeStyle = '#365314';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -17);
          ctx.quadraticCurveTo(7, -6, 0, 8);
          ctx.quadraticCurveTo(-7, -6, 0, -17);
          ctx.fill();
          ctx.stroke();
          // Accompanying tender curling leaf
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.moveTo(0, 6);
          ctx.quadraticCurveTo(16, -2, 14, -14);
          ctx.quadraticCurveTo(4, -10, 0, 6);
          ctx.fill();
          ctx.restore();
        } else if (it.kind === 'old') {
          // Tough dark old leaf
          ctx.save();
          ctx.translate(it.x, it.y);
          ctx.rotate(0.35);
          ctx.fillStyle = '#1b4332';
          ctx.strokeStyle = '#40916c';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-14, 0);
          ctx.lineTo(14, 0);
          ctx.stroke();
          ctx.restore();
        } else {
          // Ecological Seven-Spot Ladybug on leaf
          ctx.save();
          ctx.translate(it.x, it.y);
          ctx.fillStyle = '#e11d48';
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(0, -8, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(-3.5, -2, 2.2, 2.2);
          ctx.fillRect(2, -1, 2.2, 2.2);
          ctx.fillRect(-1.5, 3, 2.2, 2.2);
          ctx.restore();
        }

        // Eye-in-Hand 6D pose lock reticle around hovered target
        if (isLocked) {
          const boxCol = it.kind === 'bud' ? '#34d399' : '#fb7185';
          ctx.strokeStyle = boxCol;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(it.x - 24, it.y - 24, 48, 48, 8);
          ctx.stroke();
          ctx.fillStyle = 'rgba(5, 13, 24, 0.85)';
          ctx.fillRect(it.x - 36, it.y - 44, 72, 16);
          ctx.fillStyle = boxCol;
          ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            it.kind === 'bud' ? '特级一芽一叶' : it.kind === 'old' ? '老化粗叶 勿采' : '益虫瓢虫 避让',
            it.x,
            it.y - 32
          );
        }
      }

      // Draw Celadon Harvest Basket ("青瓷茶篓") at bottom center
      const basketX = w * 0.46;
      const basketY = h * 0.84;
      ctx.save();
      ctx.translate(basketX, basketY);
      ctx.fillStyle = '#113a3f';
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0b272c';
      ctx.beginPath();
      ctx.moveTo(-54, 2);
      ctx.lineTo(-40, 42);
      ctx.lineTo(40, 42);
      ctx.lineTo(54, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#99f6e4';
      ctx.font = '700 12px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`青瓷茶篓 ${budsPicked}/${cfg.targetBuds}`, 0, 26);
      ctx.restore();

      // Flying plucked buds
      for (const fb of flyingBuds) {
        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw 5-Finger Visuotactile Robotic Hand
      const pinchVisual = clamp(gripForce / 1.4, 0, 1);
      drawDexterousHand(ctx, handX, handY, pinchVisual, gripForce, cfg.sweetMin, cfg.sweetMax);

      // Curved GelSight Tactile Force Arc Gauge right around fingertips!
      const tipX = handX - 11;
      const tipY = handY;
      const gaugeR = 38;
      const maxF = 1.8;
      const startA = Math.PI * 0.65;
      const endA = Math.PI * 1.85;
      const mapA = (f: number) => lerp(startA, endA, clamp(f / maxF, 0, 1));

      // Background arc
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.arc(tipX, tipY, gaugeR, startA, endA);
      ctx.stroke();

      // Sweet-spot Emerald Zone Highlight
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(tipX, tipY, gaugeR, mapA(cfg.sweetMin), mapA(cfg.sweetMax));
      ctx.stroke();

      // Red overload zone
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(tipX, tipY, gaugeR, mapA(cfg.sweetMax), endA);
      ctx.stroke();

      // Live active needle/fill arc
      if (gripForce > 0.02) {
        const curA = mapA(gripForce);
        const col =
          gripForce > cfg.sweetMax ? '#fb7185' : gripForce >= cfg.sweetMin ? '#34d399' : '#38bdf8';
        ctx.strokeStyle = col;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(tipX, tipY, gaugeR, startA, curA);
        ctx.stroke();

        // Crisp live force badge
        ctx.fillStyle = 'rgba(5, 13, 24, 0.9)';
        ctx.beginPath();
        ctx.roundRect(tipX - 36, tipY + 42, 72, 20, 8);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.font = '700 11px "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          gripForce >= cfg.sweetMin && gripForce <= cfg.sweetMax
            ? `✓ ${gripForce.toFixed(2)}N`
            : `${gripForce.toFixed(2)}N`,
          tipX,
          tipY + 56
        );
      }

      // Physics X-Ray Overlay (V): Live GelSight Tactile Sensor Matrix + Mountain Wind Vector
      if (physicsOverlay) {
        const gx = handX + 62;
        const gy = handY - 34;
        ctx.fillStyle = 'rgba(6, 15, 28, 0.86)';
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(gx, gy, 74, 70, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#99f6e4';
        ctx.font = '700 9.5px "Cascadia Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GelSight阵列', gx + 37, gy + 13);

        const norm = clamp(gripForce / 1.5, 0, 1);
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            const dx = c - 1.5;
            const dy = r - 1.5;
            const d2 = dx * dx + dy * dy;
            const press = clamp(norm * (1.2 - d2 * 0.22), 0, 1);
            ctx.fillStyle =
              gripForce > cfg.sweetMax
                ? `rgba(251, 113, 133, ${0.2 + press * 0.8})`
                : `rgba(52, 211, 153, ${0.18 + press * 0.82})`;
            ctx.beginPath();
            ctx.arc(gx + 15 + c * 14, gy + 24 + r * 12, 2.2 + press * 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const gustVec = Math.sin(simTime * cfg.breezeFreq) * cfg.breezeAmp * 1.4;
        drawVectorArrow(ctx, w * 0.16, h * 0.2, w * 0.16 + gustVec, h * 0.2, '#7dd3fc', '山风扰动');
      }

      particles.draw(ctx);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      targetHandX = e.clientX - rect.left;
      targetHandY = e.clientY - rect.top;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      targetHandX = e.clientX - rect.left;
      targetHandY = e.clientY - rect.top;
      beginPinch();
    };

    const onPointerUp = () => releasePinch();

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
      if (k === 's' || e.key === 'ArrowDown') keys.s = true;
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = true;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        beginPinch();
      } else if (k === 'e' && !e.repeat) {
        e.preventDefault();
        complianceBtn?.click();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
      if (k === 's' || e.key === 'ArrowDown') keys.s = false;
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
      if (e.code === 'Space') releasePinch();
    };

    canvasHandle.canvas.addEventListener('pointermove', onPointerMove);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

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
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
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
