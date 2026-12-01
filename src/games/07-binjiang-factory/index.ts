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
import { solveTwoBoneIK, type Vec2 } from '../../core/robot-models';

type PartType = 'stator' | 'gear' | 'lidar';

interface BeltPart {
  id: number;
  belt: 0 | 1; // 0 = top (left->right), 1 = bottom (right->left)
  x: number;
  type: PartType;
  defective: boolean;
  grabbed: boolean;
  angle: number;
}

interface FactoryLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  targetOrders: number;
  timeLimit: number;
  beltSpeed: number;
  spawnInterval: number;
  defectRate: number;
}

const LEVELS: FactoryLevel[] = [
  {
    name: '滨江试产线·三件套装配',
    subtitle: '教学 · 双带抓料与伺服锁附',
    objective: '从上下传送带抓取“定子+减速器+雷达”装入中央工位，集齐后按 Space 伺服锁附下线 4 台机器人！',
    codexId: 'bj-dualarm-plan',
    targetOrders: 4,
    timeLimit: 68,
    beltSpeed: 108,
    spawnInterval: 1.55,
    defectRate: 0.2,
  },
  {
    name: '中国视谷量产线·高速质检',
    subtitle: '标准 · 6D 锁框与红色次品剔除',
    objective: '72 秒内组装 6 台整机！发现冒火花红色次品件务必按 D（或右键/点击次品）果断剔除防误装！',
    codexId: 'bj-6d-pose',
    targetOrders: 6,
    timeLimit: 72,
    beltSpeed: 138,
    spawnInterval: 1.25,
    defectRate: 0.3,
  },
  {
    name: '杭州六小龙加急单·极限节拍',
    subtitle: '硬核 · 双臂极速并行零失误下线',
    objective: '应对高节拍双线来料，76 秒内零误装下线 8 台旗舰人形整机，夺取滨江智造 3 星标杆！',
    codexId: 'bj-torque-bolt',
    targetOrders: 8,
    timeLimit: 76,
    beltSpeed: 168,
    spawnInterval: 1.02,
    defectRate: 0.36,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'bj-dualarm-plan': {
    title: '双臂无碰撞协同运动规划（Dual-Arm）',
    gameAction: '你调度左臂处理上带、右臂处理下带，实现零件抓取、装配与次品剔除的高效并行流水作业。',
    realRobotFact: '杭州滨江智能产线的轮式双臂具身机器人通过关节空间实时避障规划，双臂并行压缩单件装配节拍至 4.5 秒以内。',
    realData: '双臂并行节拍 < 4.5 s/件 ｜ 末端重复定位精度 ±0.1 mm',
    codexId: 'bj-dualarm-plan',
  },
  'bj-6d-pose': {
    title: '高速移动件 6D 视觉位姿估计与动态追踪',
    gameAction: '你在零件滑入高亮 6D 视觉抓取框时精准出手，既捕获了合格件又把裂纹火花次品拦截在线外。',
    realRobotFact: '工业级 6D 视觉引导结合传送带编码器前馈预测，可在 1 m/s 移动速度下锁定零件三维位姿并完成缺陷质检。',
    realData: '视觉推理 60 FPS ｜ 动态追踪误差 ±0.2 mm',
    codexId: 'bj-6d-pose',
  },
  'bj-torque-bolt': {
    title: '伺服拧紧力矩闭环与柔性防滑牙',
    gameAction: '每当三件套集齐，你及时触发伺服批头 18 N·m 精确锁附，零返工高连击完成了加急订单！',
    realRobotFact: '具身装配末端内置高精扭矩传感器，实时监测拧紧斜率曲线并在落座瞬间关断电机，杜绝滑牙或虚接隐患。',
    realData: '额定拧紧力矩 18 ± 0.5 N·m ｜ 一次下线合格率 > 99.6%',
    codexId: 'bj-torque-bolt',
  },
};

export const binjiangFactoryMeta: GameMeta = {
  id: 'binjiang-factory',
  number: '07',
  shortTitle: '滨江智造',
  title: '滨江智造 · 双臂极速产线',
  enTitle: 'BINJIANG GIGA-LINE',
  landmark: '杭州滨江高新区 · 中国视谷工厂',
  robotType: '双臂轮式具身装配机器人',
  genre: '高速流水线装配 / 质检手速',
  tagline: '坐镇杭州滨江“中国视谷”具身机器人总装线！调度双机械臂从高速双线传送带抓料装配、剔除火花次品、伺服锁附下线！',
  accent: '#fb923c',
  controlsHint: '直接点击传送带零件（点合格件装配 / 点红框次品直接剔除）或键盘：W 抓上带 ｜ S 抓下带 ｜ D 剔除区内次品 ｜ Space 伺服锁附下线！',
  briefingSteps: [
    {
      title: '凑齐三件套：定子 + 减速器 + 雷达',
      desc: '上下两条传送带源源不断运来青色定子、金色减速器、翠绿雷达模组，点击零件或按 W/S 让双臂精准抓取装入中央工位！',
    },
    {
      title: '果断剔除红色冒火花次品',
      desc: '遇到红色裂纹冒火花的残次品千万别装入整机！直接点击它（或按 D 键）即可由机械臂扫入废料槽并赚取质检加分！',
    },
    {
      title: '集齐三件立刻 Space 伺服锁附',
      desc: '工位三槽全亮后按下 Space（或点击中央工位台）完成 18 N·m 伺服锁附下线，连续交付触发产线高效连击！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['bj-dualarm-plan', 'bj-6d-pose', 'bj-torque-bolt'],
};

const PART_INFO: Record<PartType, { name: string; color: string; short: string }> = {
  stator: { name: 'QDD 定子', color: '#38bdf8', short: '定子' },
  gear: { name: '谐波减速器', color: '#fbbf24', short: '减速' },
  lidar: { name: '固态雷达', color: '#2dd4bf', short: '雷达' },
};

export const binjiangFactoryGame: GameModule = {
  meta: binjiangFactoryMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    let parts: BeltPart[] = [];
    let nextPartId = 1;
    let spawnTimer = 0.4;
    let timeLeft = 68;

    let jigSlots: Record<PartType, boolean> = { stator: false, gear: false, lidar: false };
    let ordersDone = 0;
    let defectsRejected = 0;
    let mistakes = 0;
    let combo = 0;
    let maxCombo = 0;
    let score = 0;
    let boltFlash = 0;

    // Articulated Dual-Arm IK Targets
    let leftArmCur: Vec2 = { x: 0, y: -50 };
    let leftArmTarget: Vec2 = { x: 0, y: -50 };
    let rightArmCur: Vec2 = { x: 0, y: 50 };
    let rightArmTarget: Vec2 = { x: 0, y: 50 };
    let armReturnTimerL = 0;
    let armReturnTimerR = 0;

    const getLayout = (w: number, h: number) => {
      const beltLeft = Math.round(Math.max(24, w * 0.03));
      const beltRight = Math.round(Math.max(beltLeft + 420, w - 314));
      const cx = Math.round((beltLeft + beltRight) * 0.5);
      const topBeltY = Math.round(h * 0.27);
      const cy = Math.round(h * 0.46);
      const botBeltY = Math.round(h * 0.65);
      const zoneHalfW = 88;
      return { cx, cy, topBeltY, botBeltY, beltLeft, beltRight, zoneHalfW };
    };

    const isJigReady = () => jigSlots.stator && jigSlots.gear && jigSlots.lidar;

    const spawnPart = () => {
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      const { beltLeft, beltRight } = getLayout(w, h);
      const belt: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
      const types: PartType[] = ['stator', 'gear', 'lidar'];
      // Slight smart bias toward missing jig parts so gameplay feels snappy and fair!
      const missing = types.filter((t) => !jigSlots[t]);
      const type =
        missing.length > 0 && Math.random() < 0.65
          ? missing[Math.floor(Math.random() * missing.length)]
          : types[Math.floor(Math.random() * types.length)];
      const defective = Math.random() < cfg.defectRate;
      parts.push({
        id: nextPartId++,
        belt,
        x: belt === 0 ? beltLeft - 24 : beltRight + 24,
        type,
        defective,
        grabbed: false,
        angle: (Math.random() - 0.5) * 0.35,
      });
    };

    const reachArmTo = (belt: 0 | 1, px: number, py: number) => {
      if (belt === 0) {
        leftArmTarget = { x: px, y: py };
        armReturnTimerL = 0.28;
      } else {
        rightArmTarget = { x: px, y: py };
        armReturnTimerR = 0.28;
      }
    };

    const processPartAction = (part: BeltPart, forceReject: boolean) => {
      if (finished || paused || part.grabbed) return;
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, cy, topBeltY, botBeltY, zoneHalfW } = getLayout(w, h);
      const py = part.belt === 0 ? topBeltY : botBeltY;
      const inVisionZone = Math.abs(part.x - cx) <= zoneHalfW + 18;

      part.grabbed = true;
      reachArmTo(part.belt, part.x, py);

      if (part.defective) {
        if (forceReject) {
          defectsRejected++;
          combo++;
          maxCombo = Math.max(maxCombo, combo);
          score += inVisionZone ? 90 : 60;
          host.audio.playSwitch();
          particles.burst(part.x, py, 10, '#fb923c', 150, 3.5, 0.4, 90);
          particles.popText(part.x, py - 24, `质检剔除 +${inVisionZone ? 90 : 60}`, '#fbbf24', 14);
        } else {
          // Accidentally installed a defective part!
          mistakes++;
          combo = 0;
          score = Math.max(0, score - 80);
          host.audio.playCritical();
          particles.burst(cx, cy, 14, '#fb7185', 160, 4, 0.48, 110);
          particles.popText(cx, cy - 36, '误装残次品! -80', '#fb7185', 16);
          host.hud.pushToast('警报：把火花残次品装进了工位！遇到红框次品请按 D 或直接点击次品剔除！', 'critical', '质检失误');
        }
        return;
      }

      // Good part
      if (forceReject) {
        mistakes++;
        combo = 0;
        host.audio.playWarning();
        particles.popText(part.x, py - 24, '误剔合格件!', '#fbbf24', 13);
        return;
      }

      if (jigSlots[part.type]) {
        // Slot already filled!
        host.audio.playWarning();
        particles.popText(part.x, py - 24, `${PART_INFO[part.type].name}已装满`, '#fbbf24', 13);
        return;
      }

      jigSlots[part.type] = true;
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      const pts = inVisionZone ? 110 : 75;
      score += pts;
      host.audio.playPluck(true);
      particles.burst(part.x, py, 9, PART_INFO[part.type].color, 130, 3.5, 0.4, 60);
      particles.popText(part.x, py - 24, `${PART_INFO[part.type].name}到位 +${pts}`, PART_INFO[part.type].color, 14);

      if (isJigReady()) {
        host.hud.pushToast('三件套全齐！立刻按 Space（或点击中央工位）执行 18 N·m 伺服锁附下线！', 'nominal', '准备锁附');
      }
    };

    const grabFromBeltZone = (belt: 0 | 1, rejectMode: boolean) => {
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, zoneHalfW } = getLayout(w, h);
      const cand = parts
        .filter((p) => !p.grabbed && p.belt === belt && Math.abs(p.x - cx) <= zoneHalfW + 46)
        .sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx))[0];
      if (!cand) {
        host.audio.playHover();
        return;
      }
      processPartAction(cand, rejectMode);
    };

    const rejectNearestDefect = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, zoneHalfW } = getLayout(w, h);
      const cand = parts
        .filter((p) => !p.grabbed && p.defective && Math.abs(p.x - cx) <= zoneHalfW + 85)
        .sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx))[0];
      if (cand) {
        processPartAction(cand, true);
      } else {
        host.audio.playHover();
      }
    };

    const shipOrder = () => {
      if (finished || paused) return;
      if (!isJigReady()) {
        host.audio.playWarning();
        host.hud.pushToast('尚有模组未装齐！需同时装入【定子 + 减速器 + 雷达】后再伺服锁附！', 'caution', '缺件提醒');
        return;
      }
      const cfg = LEVELS[levelIdx];
      ordersDone++;
      combo += 2;
      maxCombo = Math.max(maxCombo, combo);
      score += 240 + combo * 15;
      boltFlash = 0.55;
      jigSlots = { stator: false, gear: false, lidar: false };
      host.audio.playBolt();

      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, cy } = getLayout(w, h);
      particles.burst(cx, cy, 18, '#fbbf24', 210, 4.5, 0.55, 100);
      particles.spawn({ x: cx, y: cy, vx: 0, vy: 0, life: 0.36, size: 42, color: '#2dd4bf', kind: 'ring' });
      particles.popText(cx, cy - 48, `整机锁附下线! (${ordersDone}/${cfg.targetOrders})`, '#34d399', 18);

      if (ordersDone >= cfg.targetOrders) {
        finishShift(true, `高节拍完成滨江产线 ${ordersDone} 台具身机器人总装下线！剔除次品 ${defectsRejected} 件。`);
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const add = (label: string, cls: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn ${cls}`;
        b.textContent = label;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          fn();
        });
        deck.appendChild(b);
      };
      add('左臂抓上带 (W)', '', () => grabFromBeltZone(0, false));
      add('右臂抓下带 (S)', '', () => grabFromBeltZone(1, false));
      add('剔除红框次品 (D)', 'is-danger', () => rejectNearestDefect());
      add('18N·m 伺服锁附 (Space)', 'is-gold', () => shipOrder());
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, cy } = getLayout(w, h);
      particles.clear();
      parts = [];
      finished = false;
      simTime = 0;
      timeLeft = cfg.timeLimit;
      spawnTimer = 0.25;
      jigSlots = { stator: false, gear: false, lidar: false };
      ordersDone = 0;
      defectsRejected = 0;
      mistakes = 0;
      combo = 0;
      maxCombo = 0;
      score = 0;
      boltFlash = 0;
      leftArmCur = { x: cx - 50, y: cy - 60 };
      leftArmTarget = { ...leftArmCur };
      rightArmCur = { x: cx + 50, y: cy + 60 };
      rightArmTarget = { ...rightArmCur };

      host.hud.setMetrics([
        { id: 'orders', label: '整机下线进度', value: `0 / ${cfg.targetOrders} 台`, ratio: 0, status: 'info' },
        { id: 'qc', label: '质检剔除 / 失误', value: '0 剔 · 0 误', status: 'nominal' },
        { id: 'score', label: '产线效能 / 连击', value: '0 · 0x', ratio: 0, status: 'info' },
        { id: 'time', label: '订单剩余交期', value: `${cfg.timeLimit} s`, ratio: 1, status: 'nominal' },
      ]);
      mountDeck();
      host.hud.pushToast(`已切入 ${cfg.name}：点击合格零件装配，点击红色次品剔除，齐三件按 Space 下线！`, 'info', '产线开机');
    };

    const finishShift = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const totalScore = Math.round(score + timeLeft * 12 + (won ? 400 : 0));
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (mistakes <= 2) stars = 2;
        if (mistakes <= 1 && timeLeft >= 12) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: Math.max(0, totalScore),
        summary,
        metrics: [
          { label: '交付整机数', value: `${ordersDone} / ${cfg.targetOrders} 台` },
          { label: '拦截次品 / 装配失误', value: `${defectsRejected} 件 / ${mistakes} 次` },
          { label: '最高高效连击', value: `${maxCombo}x` },
          { label: '剩余交期', value: `${timeLeft.toFixed(1)} s` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['bj-dualarm-plan'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, cy, beltLeft, beltRight } = getLayout(w, h);
      simTime += dt;
      timeLeft = Math.max(0, timeLeft - dt);
      boltFlash = Math.max(0, boltFlash - dt * 2.2);

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = cfg.spawnInterval * (0.85 + Math.random() * 0.3);
        spawnPart();
      }

      // Advance conveyor belt parts
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        if (p.grabbed) {
          parts.splice(i, 1);
          continue;
        }
        p.x += (p.belt === 0 ? 1 : -1) * cfg.beltSpeed * dt;
        if (p.x > beltRight + 50 || p.x < beltLeft - 50) {
          parts.splice(i, 1);
        }
      }

      // Smooth IK arm return to rest pose around central jig
      if (armReturnTimerL > 0) armReturnTimerL -= dt;
      else leftArmTarget = { x: cx - 54, y: cy - 58 };
      if (armReturnTimerR > 0) armReturnTimerR -= dt;
      else rightArmTarget = { x: cx + 54, y: cy + 58 };

      leftArmCur.x = lerp(leftArmCur.x, leftArmTarget.x, clamp(dt * 18, 0, 1));
      leftArmCur.y = lerp(leftArmCur.y, leftArmTarget.y, clamp(dt * 18, 0, 1));
      rightArmCur.x = lerp(rightArmCur.x, rightArmTarget.x, clamp(dt * 18, 0, 1));
      rightArmCur.y = lerp(rightArmCur.y, rightArmTarget.y, clamp(dt * 18, 0, 1));

      particles.update(dt);

      const timeStatus: MetricStatus = timeLeft < 12 ? 'critical' : timeLeft < 24 ? 'caution' : 'nominal';
      host.hud.updateMetric('orders', {
        value: `${ordersDone} / ${cfg.targetOrders} 台`,
        ratio: clamp(ordersDone / cfg.targetOrders, 0, 1),
        status: isJigReady() ? 'nominal' : 'info',
      });
      host.hud.updateMetric('qc', {
        value: `${defectsRejected} 剔 · ${mistakes} 误`,
        status: mistakes >= 3 ? 'critical' : mistakes >= 1 ? 'caution' : 'nominal',
      });
      host.hud.updateMetric('score', {
        value: `${score} · ${combo}x`,
        ratio: clamp(combo / 12, 0, 1),
        status: combo >= 5 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('time', {
        value: `${Math.ceil(timeLeft)} s`,
        ratio: clamp(timeLeft / cfg.timeLimit, 0, 1),
        status: timeStatus,
      });

      if (timeLeft <= 0 && !finished) {
        finishShift(false, `交期已到，已下线 ${ordersDone}/${cfg.targetOrders} 台整机。善用直接点击或 W/S/D/Space 提速！`);
      }
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];
      const { cx, cy, topBeltY, botBeltY, beltLeft, beltRight, zoneHalfW } = getLayout(w, h);

      drawSceneBackdrop(ctx, 'binjiang', w, h, 0.22, 0.34);

      // Draw Top & Bottom Moving Conveyor Belts
      const drawBelt = (by: number, dir: 1 | -1, label: string) => {
        const bw = beltRight - beltLeft;
        ctx.fillStyle = '#0f1c2e';
        ctx.strokeStyle = 'rgba(130, 224, 214, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(beltLeft, by - 32, bw, 64, 14);
        ctx.fill();
        ctx.stroke();

        // Animated conveyor slat lines
        const offset = ((simTime * cfg.beltSpeed * dir) % 36 + 36) % 36;
        ctx.strokeStyle = 'rgba(148, 205, 255, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = beltLeft + offset; x < beltRight - 8; x += 36) {
          ctx.moveTo(x, by - 28);
          ctx.lineTo(x, by + 28);
        }
        ctx.stroke();

        // 6D Vision Capture Zone highlight in center
        ctx.fillStyle = 'rgba(45, 212, 191, 0.10)';
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(cx - zoneHalfW, by - 36, zoneHalfW * 2, 72);
        ctx.fillRect(cx - zoneHalfW, by - 36, zoneHalfW * 2, 72);
        ctx.setLineDash([]);

        ctx.fillStyle = '#99f6e4';
        ctx.font = '700 11px "Cascadia Mono", "Microsoft YaHei UI", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, beltLeft + 14, by - 40);
      };

      drawBelt(topBeltY, 1, '上带 A 线 · 左臂抓取 (W) →');
      drawBelt(botBeltY, -1, '← 下带 B 线 · 右臂抓取 (S)');

      // Draw Dual-Arm Wheeled Humanoid Robot Torso + Articulated IK Arms!
      const shoulderL = { x: cx - 34, y: cy - 16 };
      const shoulderR = { x: cx + 34, y: cy + 16 };
      const drawArm = (sh: Vec2, tgt: Vec2, col: string, bend: 1 | -1) => {
        const ik = solveTwoBoneIK(sh.x, sh.y, tgt.x, tgt.y, 82, 82, bend);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#dce7f5';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(ik.knee.x, ik.knee.y);
        ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(ik.knee.x, ik.knee.y);
        ctx.lineTo(ik.foot.x, ik.foot.y);
        ctx.stroke();
        ctx.fillStyle = '#091524';
        ctx.beginPath();
        ctx.arc(ik.knee.x, ik.knee.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.stroke();
        // Gripper head
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(ik.foot.x, ik.foot.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
      };
      drawArm(shoulderL, leftArmCur, '#2dd4bf', -1);
      drawArm(shoulderR, rightArmCur, '#fbbf24', 1);

      // Central Assembly Jig Worktable ("滨江整机总装工位")
      const ready = isJigReady();
      if (ready || boltFlash > 0) {
        drawAdditiveGlow(ctx, cx, cy, 108, ready ? '251, 191, 36' : '45, 212, 191', 0.45);
      }
      ctx.fillStyle = ready ? 'rgba(42, 34, 12, 0.94)' : 'rgba(11, 26, 44, 0.94)';
      ctx.strokeStyle = ready ? '#fbbf24' : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = ready ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(cx - 132, cy - 52, 264, 104, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ready ? '#fde047' : '#bae6fd';
      ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        ready ? '⚡ 三件齐备！点此或按 Space 伺服锁附下线 ⚡' : '滨江具身机器人整机装配工位',
        cx,
        cy - 28
      );

      // 3 Module Slots inside Jig
      const slotTypes: PartType[] = ['stator', 'gear', 'lidar'];
      slotTypes.forEach((st, idx) => {
        const sx = cx - 80 + idx * 80;
        const sy = cy + 12;
        const filled = jigSlots[st];
        const info = PART_INFO[st];
        ctx.fillStyle = filled ? info.color : 'rgba(6, 15, 28, 0.85)';
        ctx.strokeStyle = info.color;
        ctx.lineWidth = filled ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.roundRect(sx - 32, sy - 22, 64, 44, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = filled ? '#05111e' : info.color;
        ctx.font = '800 12px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(filled ? `✓ ${info.short}` : info.short, sx, sy + 5);
      });

      // Draw Parts on Belts
      for (const p of parts) {
        const py = p.belt === 0 ? topBeltY : botBeltY;
        const info = PART_INFO[p.type];
        const inZone = Math.abs(p.x - cx) <= zoneHalfW + 18;

        ctx.save();
        ctx.translate(p.x, py);
        ctx.rotate(p.angle);

        if (p.defective) {
          drawAdditiveGlow(ctx, 0, 0, 26, '251, 113, 133', 0.5);
          ctx.fillStyle = '#4c0519';
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.roundRect(-24, -19, 48, 38, 8);
          ctx.fill();
          ctx.stroke();
          // Crack lightning glyph
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, -10);
          ctx.lineTo(2, 0);
          ctx.lineTo(-4, 4);
          ctx.lineTo(10, 12);
          ctx.stroke();
          ctx.fillStyle = '#fecdd3';
          ctx.font = '800 10.5px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('次品·剔', 0, 4);
        } else {
          ctx.fillStyle = '#0c1c30';
          ctx.strokeStyle = info.color;
          ctx.lineWidth = inZone ? 2.8 : 1.8;
          ctx.beginPath();
          ctx.roundRect(-24, -19, 48, 38, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = info.color;
          ctx.font = '800 11.5px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(info.short, 0, 4);
        }
        ctx.restore();

        // Physics X-Ray Overlay (V): 6D Vision Pose Box when inside zone
        if (physicsOverlay && inZone) {
          ctx.strokeStyle = p.defective ? '#fb7185' : '#34d399';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(p.x - 28, py - 24, 56, 48);
          ctx.fillStyle = p.defective ? '#fda4af' : '#86efac';
          ctx.font = '700 9px "Cascadia Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(p.defective ? 'DEFECT 99%' : '6D LOCK', p.x, py - 28);
        }
      }

      if (physicsOverlay) {
        drawVectorArrow(ctx, beltLeft + 24, topBeltY + 46, beltLeft + 114, topBeltY + 46, '#38bdf8', `v=${(cfg.beltSpeed / 120).toFixed(2)}m/s`);
      }

      particles.draw(ctx);
    };

    const onCanvasDown = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      const { cx, cy, topBeltY, botBeltY } = getLayout(w, h);

      // Check central jig click -> Servo Bolt!
      if (Math.abs(mx - cx) < 134 && Math.abs(my - cy) < 54 && isJigReady()) {
        shipOrder();
        return;
      }

      // Check clicking any moving belt part!
      let clicked: BeltPart | null = null;
      let bestD = 38;
      for (const p of parts) {
        if (p.grabbed) continue;
        const py = p.belt === 0 ? topBeltY : botBeltY;
        const d = dist(mx, my, p.x, py);
        if (d < bestD) {
          bestD = d;
          clicked = p;
        }
      }
      if (clicked) {
        // Smart intuitive click: clicking a red defective part rejects it; clicking a good part installs it!
        const forceReject = e.button === 2 || clicked.defective;
        processPartAction(clicked, forceReject);
      }
    };

    const onContext = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || e.key === 'ArrowUp') {
        e.preventDefault();
        grabFromBeltZone(0, false);
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        grabFromBeltZone(1, false);
      } else if (k === 'd' || k === 'x' || k === 'f') {
        e.preventDefault();
        rejectNearestDefect();
      } else if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        shipOrder();
      }
    };

    canvasHandle.canvas.addEventListener('pointerdown', onCanvasDown);
    canvasHandle.canvas.addEventListener('contextmenu', onContext);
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
        canvasHandle.canvas.removeEventListener('pointerdown', onCanvasDown);
        canvasHandle.canvas.removeEventListener('contextmenu', onContext);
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
