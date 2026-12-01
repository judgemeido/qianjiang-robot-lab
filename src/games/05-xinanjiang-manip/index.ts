import {
  angleDiff,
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
import { drawAdditiveGlow, getHazardPattern } from '../../core/materials';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { solveTwoBoneIK, type Vec2 } from '../../core/robot-models';

interface BusbarRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

interface SlidingShutterSpec {
  x: number;
  w: number;
  h: number;
  yMin: number;
  yMax: number;
  period: number;
  phaseOffset: number;
}

interface SocketSpec {
  id: string;
  label: string;
  mouthX: number;
  mouthY: number;
  angleDeg: number; // insertion axis pointing into socket (0 = right, -24 = up-right, +26 = down-right)
  depth: number;
}

interface SocketState extends SocketSpec {
  angleRad: number;
  progress: number; // 0..1
  installed: boolean;
  flashTimer: number;
}

interface ManipLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  latencySec: number; // 0 for L1/L2, 0.22 for L3
  timeLimit: number;
  busbars: BusbarRect[];
  shutter?: SlidingShutterSpec;
  sockets: SocketSpec[];
}

interface TeleopCmd {
  t: number;
  targetX: number;
  targetY: number;
  wristAngle: number;
  bendDir: 1 | -1;
  compliance: boolean;
}

const WORLD_W = 820;
const WORLD_H = 500;

const BASE_X = 116;
const BASE_Y = 250;
const L1 = 266;
const L2 = 258;
const R_MIN = 96;
const R_MAX = L1 + L2 - 10; // 514

const DOCK_X = 472;
const DOCK_Y = 446;

const CORE_LEN = 54;
const CORE_HALF_W = 10.5;
const RIGID_TOL_DEG = 7.8;
const COMPLIANT_TOL_DEG = 16.5;

const LEVELS: ManipLevel[] = [
  {
    name: '新安江启机舱 · 逆解翻肘与轴孔插装',
    subtitle: '教学 · 0ms 直连 · 学会 F 翻肘绕母排 & 调腕角防卡死',
    objective: '从下方物料仓抓取 500kV 熔芯，按 F/右键翻转上/下肘绕过高压母排，用 Q/E 或滚轮对准倾斜插槽完成 2 组抢修！',
    codexId: 'xa-ik-elbow',
    latencySec: 0,
    timeLimit: 95,
    busbars: [
      { x: 268, y: 42, w: 136, h: 36, label: '500kV 上母排' },
      { x: 268, y: 414, w: 136, h: 36, label: '500kV 下母排' },
    ],
    sockets: [
      { id: 'A', label: 'A相 -24°', mouthX: 560, mouthY: 132, angleDeg: -24, depth: 56 },
      { id: 'B', label: 'B相 +26°', mouthX: 564, mouthY: 356, angleDeg: 26, depth: 56 },
    ],
  },
  {
    name: '钱塘特高压廊 · 动闸穿隙与柔顺力控',
    subtitle: '标准 · 动态绝缘闸门 + 3 组多角度精密插装',
    objective: '盯准开闸窗口穿隙而过！善用 C 键开启“导纳柔顺力控”以柔克刚自动纠偏，零爆弧完成全部 3 组特高压换芯！',
    codexId: 'xa-peg-in-hole',
    latencySec: 0,
    timeLimit: 115,
    busbars: [
      { x: 268, y: 42, w: 136, h: 36, label: '500kV 上母排' },
      { x: 268, y: 414, w: 136, h: 36, label: '500kV 下母排' },
    ],
    shutter: {
      x: 470,
      w: 24,
      h: 96,
      yMin: 120,
      yMax: 296,
      period: 5.2,
      phaseOffset: 0.4,
    },
    sockets: [
      { id: 'A', label: 'A相 -28°', mouthX: 560, mouthY: 128, angleDeg: -28, depth: 56 },
      { id: 'C', label: '中相 +6°', mouthX: 586, mouthY: 244, angleDeg: 6, depth: 56 },
      { id: 'B', label: 'B相 +30°', mouthX: 564, mouthY: 360, angleDeg: 30, depth: 56 },
    ],
  },
  {
    name: '深井应急遥操作 · 220ms 幽灵臂排险',
    subtitle: '硬核 · 真实 220ms 遥操作时延 + 三重母排带',
    objective: '深井强磁屏蔽导致 220ms 通信延迟！盯紧青色“预测幽灵臂”，采用慢移-等待节奏绕开三重母排完成 3 组带电排险！',
    codexId: 'xa-teleop-ghost',
    latencySec: 0.22,
    timeLimit: 135,
    busbars: [
      { x: 268, y: 42, w: 136, h: 36, label: '500kV 上母排' },
      { x: 320, y: 234, w: 66, h: 36, label: '中压隔离芯' },
      { x: 268, y: 414, w: 136, h: 36, label: '500kV 下母排' },
    ],
    shutter: {
      x: 472,
      w: 22,
      h: 82,
      yMin: 136,
      yMax: 288,
      period: 5.8,
      phaseOffset: 1.5,
    },
    sockets: [
      { id: 'A', label: 'A相 -26°', mouthX: 560, mouthY: 128, angleDeg: -26, depth: 56 },
      { id: 'C', label: '中相 -10°', mouthX: 586, mouthY: 244, angleDeg: -10, depth: 56 },
      { id: 'B', label: 'B相 +28°', mouthX: 564, mouthY: 360, angleDeg: 28, depth: 56 },
    ],
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'xa-ik-elbow': {
    title: '逆运动学多解与全身连杆避障（Elbow-Up / Down）',
    gameAction: '你通过按 F / 右键实时翻转机械臂上肘/下肘逆解构型，让大臂与肘关节丝滑绕开了 500 kV 带电高压母排。',
    realRobotFact: '工业 6-DOF 机械臂到达同一目标点时存在多组解析逆解；狭窄带电检修舱中必须结合整臂碰撞包络动态选解，绝不能只盯末端夹爪。',
    realData: '同一末端位姿存在上/下肘双解 ｜ 高压安全净距监控 500 Hz',
    codexId: 'xa-ik-elbow',
  },
  'xa-peg-in-hole': {
    title: '轴孔精密装配“楔紧卡死”与导纳柔顺力控（RCC）',
    gameAction: '你亲身对比了刚性位置模式下偏角 >8° 即触发红光楔紧卡死，以及开启 C 键导纳柔顺后借孔壁接触力矩自动纠偏滑入的过程。',
    realRobotFact: '真实协作机器人插装精密连接器时依托末端六维力/力矩传感器执行导纳方程 M·Δa + B·Δv + K·Δx = F_ext，主动顺应倒角避免折断零件。',
    realData: '刚性容差 ±7.5° vs 导纳柔顺 ±16° ｜ 六维力控闭环 1000 Hz',
    codexId: 'xa-peg-in-hole',
  },
  'xa-teleop-ghost': {
    title: '远程遥操作时延与预测幽灵臂显示（Teleop Latency）',
    gameAction: '你在 220 ms 真实指令延迟下，借助 0 ms 青色“预测幽灵臂”提前规避了实体臂过冲，掌握了“慢移-等待(Move-and-Wait)”遥操作策略。',
    realRobotFact: '在核电、深海与特高压带电抢修遥操作中，200–400 ms 延迟极易诱发操作员振荡撞机(PIO)；叠加实时运动学预测幽灵模型可降低 60% 以上碰撞率。',
    realData: '无线遥操作延迟 220 ms ｜ 预测幽灵模型降低碰撞率 > 60%',
    codexId: 'xa-teleop-ghost',
  },
};

export const xinanjiangManipMeta: GameMeta = {
  id: 'xinanjiang-manip',
  number: '05',
  shortTitle: '新安江智臂',
  title: '新安江智臂 · 机械臂精密操作与遥控抢修',
  enTitle: 'XINANJIANG 6-DOF MANIPULATION LAB',
  landmark: '杭州淳安新安江水电站 / 钱塘 500kV 特高压舱',
  robotType: '6-DOF 力控协作操作机械臂',
  genre: '逆解翻肘绕障 / 轴孔柔顺力控 / 220ms 遥操作',
  tagline: '操控 6 自由度力控机械臂深入杭州特高压带电检修舱！按 F 翻转上/下肘绕过 500kV 母排，调腕角并启 C 键导纳柔顺破解轴孔卡死，挑战 220ms 预测幽灵臂遥操作！',
  accent: '#f472b6',
  controlsHint: '鼠标控末端(WASD微调) ｜ 左键/Space 抓放熔芯 ｜ F/右键 翻折上/下肘构型 ｜ 滚轮或 Q/E 调手腕倾角 ｜ C 开关导纳柔顺力控',
  briefingSteps: [
    {
      title: '1. 按 F / 右键翻折肘部，全身避开 500kV 母排！',
      desc: '整条机械臂的大臂、肘关节与小臂都有真实碰撞！去上插槽须按 F 切【下肘构型】，去下插槽须切【上肘构型】，虚线会提前预览另一组逆解位置！',
    },
    {
      title: '2. 滚轮 / Q,E 调腕角，按 C 启“导纳柔顺”破卡死！',
      desc: '倾斜插槽刚性容差仅 ±7.8°，偏斜硬顶会冒红光“轴孔楔紧卡死”！调准角度或按 C 开启导纳柔顺力控（容差扩至 ±16.5° 并自动借力纠偏滑入）！',
    },
    {
      title: '3. L3 真实 220ms 遥操作时延 & 青色预测幽灵臂',
      desc: '第 3 关接入 220ms 指令延迟队列：青色虚线幽灵臂实时响应你的鼠标，实体碳纤维臂滞后 220ms 追随——切忌急甩过冲，稳健“慢移-确认”完成抢修！',
    },
  ],
  levels: LEVELS.map((l, i) => ({
    index: i,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['xa-ik-elbow', 'xa-peg-in-hole', 'xa-teleop-ghost'],
};

/** Exact shortest distance & closest points between line segment AB and axis-aligned rectangle R */
function segmentRectHit(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: { x: number; y: number; w: number; h: number },
  pad: number
): { hit: boolean; segPt: Vec2; rectPt: Vec2; distPx: number } {
  // Sample analytically + 10 steps for exact smooth closest point on segment vs expanded rect
  const rx1 = r.x;
  const ry1 = r.y;
  const rx2 = r.x + r.w;
  const ry2 = r.y + r.h;

  let bestDist = Infinity;
  let bestSeg: Vec2 = { x: ax, y: ay };
  let bestRect: Vec2 = { x: clamp(ax, rx1, rx2), y: clamp(ay, ry1, ry2) };

  const samples = 14;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    const cx = clamp(px, rx1, rx2);
    const cy = clamp(py, ry1, ry2);
    const d = Math.hypot(px - cx, py - cy);
    if (d < bestDist) {
      bestDist = d;
      bestSeg = { x: px, y: py };
      bestRect = { x: cx, y: cy };
    }
  }
  return { hit: bestDist <= pad, segPt: bestSeg, rectPt: bestRect, distPx: bestDist };
}

function drawElectricArc(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  segments = 6,
  jitter = 7
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const mx = lerp(x1, x2, t) + (Math.random() - 0.5) * jitter * 2;
    const my = lerp(y1, y2, t) + (Math.random() - 0.5) * jitter * 2;
    ctx.lineTo(mx, my);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export const xinanjiangManipGame: GameModule = {
  meta: xinanjiangManipMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let rafId = 0;
    let paused = false;
    let finished = false;
    let physicsOverlay = host.hud.isPhysicsOverlayEnabled();
    let levelIdx = clamp(host.getLevel(), 0, LEVELS.length - 1);

    // Simulation clock & stats
    let simTime = 0;
    let timeLeft = LEVELS[levelIdx].timeLimit;
    let shield = 100;
    let score = 0;
    let arcHits = 0;
    let jamCount = 0;
    let complianceAssists = 0;
    let flipCount = 0;
    let cleanInserts = 0;

    // Operator intent (0ms live command — drives Cyan Ghost Arm on L3)
    let opTargetX = 418;
    let opTargetY = 250;
    let opWristAngle = 0; // radians (-60° .. +60°)
    let opBendDir: 1 | -1 = -1; // -1 = Elbow-Up (上肘), +1 = Elbow-Down (下肘)
    let opCompliance = false; // C key Admittance Compliance Mode

    // Delayed command queue for real 220ms teleoperation latency on L3
    let cmdQueue: TeleopCmd[] = [];

    // Executed physical arm target (after latency queue) & smoothed physical joint state
    let execTargetX = 418;
    let execTargetY = 250;
    let execWristAngle = 0;
    let execBendDir: 1 | -1 = -1;
    let execCompliance = false;

    let armX = 418;
    let armY = 250;
    let armWristAngle = 0;
    let armElbow: Vec2 = { x: 268, y: 128 };
    let holdingCore = false;
    let activeSocketIdx = -1;

    // Live contact & hazard telemetry
    let contactForceN = 0;
    let isJammed = false;
    let jamAngleErrDeg = 0;
    let jamTimer = 0;
    let activeJamSocket: SocketState | null = null;
    let complianceGuided = false;

    let sparkTimer = 0;
    let arcAudioCooldown = 0;
    let arcToastCooldown = 0;
    let jamToastCooldown = 0;
    let activeArcs: { a: Vec2; b: Vec2; label: string }[] = [];
    let shakeMag = 0;

    // Banner feedback
    let bannerText = '';
    let bannerSub = '';
    let bannerColor = '#2dd4bf';
    let bannerTimer = 0;

    let sockets: SocketState[] = [];
    let shutterRect: BusbarRect | null = null;
    let shutterOpenRatio = 0;

    // Input state
    const keys = { left: false, right: false, up: false, down: false, rotL: false, rotR: false };
    let pointerInVault = false;

    // Tactile deck button refs
    let flipBtn: HTMLButtonElement | null = null;
    let compBtn: HTMLButtonElement | null = null;
    let grabBtn: HTMLButtonElement | null = null;

    // Viewport transform cache
    let viewScale = 1;
    let viewOffX = 24;
    let viewOffY = 100;

    const computeViewTransform = (w: number, h: number) => {
      const safeLeft = 22;
      const safeRight = Math.max(460, w - 314);
      const safeTop = 98;
      const safeBottom = Math.max(360, h - 204);
      const availW = Math.max(320, safeRight - safeLeft);
      const availH = Math.max(240, safeBottom - safeTop);
      viewScale = Math.min(availW / WORLD_W, availH / WORLD_H);
      viewOffX = safeLeft + (availW - WORLD_W * viewScale) * 0.5;
      viewOffY = safeTop + (availH - WORLD_H * viewScale) * 0.5;
    };

    const clampToWorkspace = (x: number, y: number): Vec2 => {
      let wx = clamp(x, BASE_X + 46, WORLD_W - 76);
      let wy = clamp(y, 38, WORLD_H - 34);
      const dx = wx - BASE_X;
      const dy = wy - BASE_Y;
      const d = Math.hypot(dx, dy);
      if (d > R_MAX) {
        wx = BASE_X + (dx / d) * R_MAX;
        wy = BASE_Y + (dy / d) * R_MAX;
      } else if (d < R_MIN) {
        const ang = d > 1 ? Math.atan2(dy, dx) : 0;
        wx = BASE_X + Math.cos(ang) * R_MIN;
        wy = BASE_Y + Math.sin(ang) * R_MIN;
      }
      return { x: wx, y: wy };
    };

    const showBanner = (text: string, sub: string, color: string, dur = 1.6) => {
      bannerText = text;
      bannerSub = sub;
      bannerColor = color;
      bannerTimer = dur;
    };

    const updateDeckLabels = () => {
      if (flipBtn) {
        flipBtn.textContent =
          opBendDir === -1 ? '逆解构型: 上肘 ▲ (F/右键)' : '逆解构型: 下肘 ▼ (F/右键)';
        flipBtn.classList.toggle('is-active', opBendDir === 1);
      }
      if (compBtn) {
        compBtn.textContent = opCompliance ? '导纳柔顺力控: 开 (C)' : '导纳柔顺力控: 关 (C)';
        compBtn.classList.toggle('is-active', opCompliance);
      }
      if (grabBtn) {
        grabBtn.textContent = holdingCore ? '释放熔芯 (左键/Space)' : '抓取熔芯 (左键/Space)';
        grabBtn.classList.toggle('is-gold', !holdingCore);
      }
    };

    const toggleBendDir = () => {
      if (paused || finished) return;
      opBendDir = opBendDir === -1 ? 1 : -1;
      flipCount++;
      host.audio.playServo(opBendDir === -1 ? 1.18 : 0.86);
      host.unlockCodex('xa-ik-elbow');
      updateDeckLabels();
      showBanner(
        opBendDir === -1 ? '逆解翻转 → 上肘构型 (Elbow-Up ▲)' : '逆解翻转 → 下肘构型 (Elbow-Down ▼)',
        opBendDir === -1 ? '大臂向上弓起，轻松绕开下方 500kV 母排！' : '大臂向下弯曲，轻松绕开上方 500kV 母排！',
        '#38bdf8',
        1.25
      );
    };

    const toggleCompliance = () => {
      if (paused || finished) return;
      opCompliance = !opCompliance;
      host.audio.playSwitch();
      if (opCompliance) host.unlockCodex('xa-peg-in-hole');
      updateDeckLabels();
      host.hud.pushToast(
        opCompliance
          ? '已开启【导纳柔顺力控 (RCC)】：腕部虚拟弹簧-阻尼激活！插装容差扩至 ±16.5° 并可借孔壁自动纠偏，移动略加阻尼。'
          : '已切回【刚性位置模式】：高速精准定位，但轴孔对准容差收紧至 ±7.8°，偏斜即触发楔紧卡死。',
        opCompliance ? 'nominal' : 'info',
        '柔顺力控'
      );
    };

    const nudgeWristDeg = (deltaDeg: number) => {
      if (paused || finished) return;
      const maxRad = (62 * Math.PI) / 180;
      opWristAngle = clamp(opWristAngle + (deltaDeg * Math.PI) / 180, -maxRad, maxRad);
      host.audio.playHover();
    };

    const triggerGrabOrRelease = () => {
      if (paused || finished) return;
      if (!holdingCore) {
        const dDock = dist(armX, armY, DOCK_X, DOCK_Y);
        if (dDock <= 64) {
          holdingCore = true;
          host.audio.playBolt();
          particles.burst(DOCK_X, DOCK_Y, 12, '#38bdf8', 110, 3.5, 0.55, 40);
          particles.popText(DOCK_X, DOCK_Y - 26, '已夹持 500kV 熔芯!', '#38bdf8', 13);
          updateDeckLabels();
        } else {
          host.audio.playWarning();
          host.hud.pushToast(
            '请先将机械臂末端移至下方发光【500kV 熔芯物料仓】再按左键 / Space 抓取！',
            'caution',
            '抓料提示'
          );
        }
      } else {
        // Release core safely back to stock if not deep inside a socket
        if (activeSocketIdx >= 0 && sockets[activeSocketIdx].progress > 0.35) {
          host.audio.playWarning();
          return;
        }
        holdingCore = false;
        activeSocketIdx = -1;
        host.audio.playClick();
        particles.popText(armX, armY - 18, '已释放熔芯', '#94a3b8', 12);
        updateDeckLabels();
      }
    };

    const buildTactileDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();

      const fBtn = document.createElement('button');
      fBtn.type = 'button';
      fBtn.className = 'deck-ctrl-btn';
      fBtn.style.borderColor = '#38bdf8';
      fBtn.addEventListener('click', () => toggleBendDir());
      flipBtn = fBtn;
      deck.appendChild(fBtn);

      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'deck-ctrl-btn';
      qBtn.textContent = '腕角 ↺ -8° (Q)';
      qBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        nudgeWristDeg(-8);
      });
      deck.appendChild(qBtn);

      const eBtn = document.createElement('button');
      eBtn.type = 'button';
      eBtn.className = 'deck-ctrl-btn';
      eBtn.textContent = '腕角 ↻ +8° (E)';
      eBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        nudgeWristDeg(8);
      });
      deck.appendChild(eBtn);

      const cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.className = 'deck-ctrl-btn';
      cBtn.style.borderColor = '#34d399';
      cBtn.addEventListener('click', () => toggleCompliance());
      compBtn = cBtn;
      deck.appendChild(cBtn);

      const gBtn = document.createElement('button');
      gBtn.type = 'button';
      gBtn.className = 'deck-ctrl-btn is-gold';
      gBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerGrabOrRelease();
      });
      grabBtn = gBtn;
      deck.appendChild(gBtn);

      updateDeckLabels();
    };

    const computeObstacles = (t: number, cfg: ManipLevel): BusbarRect[] => {
      const list = [...cfg.busbars];
      if (cfg.shutter) {
        const s = cfg.shutter;
        const wave = (Math.sin((t / s.period) * Math.PI * 2 + s.phaseOffset) + 1) * 0.5;
        shutterOpenRatio = wave;
        const sy = lerp(s.yMin, s.yMax, wave);
        shutterRect = {
          x: s.x,
          y: sy,
          w: s.w,
          h: s.h,
          label: '动态绝缘闸',
        };
        list.push(shutterRect);
      } else {
        shutterRect = null;
        shutterOpenRatio = 1;
      }
      return list;
    };

    const checkArmObstacles = (
      elbow: Vec2,
      wrist: Vec2,
      wristAng: number,
      hasCore: boolean,
      obstacles: BusbarRect[]
    ): { a: Vec2; b: Vec2; label: string; linkName: string }[] => {
      const hits: { a: Vec2; b: Vec2; label: string; linkName: string }[] = [];
      const tip: Vec2 = {
        x: wrist.x + Math.cos(wristAng) * (hasCore ? CORE_LEN * 0.82 : 20),
        y: wrist.y + Math.sin(wristAng) * (hasCore ? CORE_LEN * 0.82 : 20),
      };

      for (const ob of obstacles) {
        const h1 = segmentRectHit(BASE_X, BASE_Y, elbow.x, elbow.y, ob, 9.5);
        if (h1.hit) {
          hits.push({ a: h1.segPt, b: h1.rectPt, label: ob.label, linkName: '大臂/肘关节' });
          continue;
        }
        const h2 = segmentRectHit(elbow.x, elbow.y, wrist.x, wrist.y, ob, 8);
        if (h2.hit) {
          hits.push({ a: h2.segPt, b: h2.rectPt, label: ob.label, linkName: '小臂连杆' });
          continue;
        }
        const h3 = segmentRectHit(wrist.x, wrist.y, tip.x, tip.y, ob, hasCore ? 8 : 6);
        if (h3.hit) {
          hits.push({ a: h3.segPt, b: h3.rectPt, label: ob.label, linkName: hasCore ? '夹持熔芯' : '夹爪末端' });
        }
      }
      return hits;
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      finished = false;
      simTime = 0;
      timeLeft = cfg.timeLimit;
      shield = 100;
      score = 0;
      arcHits = 0;
      jamCount = 0;
      complianceAssists = 0;
      flipCount = 0;
      cleanInserts = 0;

      opTargetX = 424;
      opTargetY = 250;
      opWristAngle = 0;
      opBendDir = -1;
      opCompliance = false;
      cmdQueue = [];

      execTargetX = opTargetX;
      execTargetY = opTargetY;
      execWristAngle = 0;
      execBendDir = -1;
      execCompliance = false;

      armX = opTargetX;
      armY = opTargetY;
      armWristAngle = 0;
      const initIk = solveTwoBoneIK(BASE_X, BASE_Y, armX, armY, L1, L2, opBendDir);
      armElbow = { ...initIk.knee };

      holdingCore = false;
      activeSocketIdx = -1;
      contactForceN = 0;
      isJammed = false;
      jamAngleErrDeg = 0;
      jamTimer = 0;
      activeJamSocket = null;
      complianceGuided = false;

      sparkTimer = 0;
      arcAudioCooldown = 0;
      arcToastCooldown = 0;
      jamToastCooldown = 0;
      activeArcs = [];
      shakeMag = 0;
      particles.clear();

      sockets = cfg.sockets.map((s) => ({
        ...s,
        angleRad: (s.angleDeg * Math.PI) / 180,
        progress: 0,
        installed: false,
        flashTimer: 0,
      }));

      host.hud.setObjective(cfg.objective);
      host.hud.setControlsHint(xinanjiangManipMeta.controlsHint);
      host.hud.setMetrics([
        { id: 'progress', label: '抢修进度', value: `0 / ${sockets.length} 槽`, ratio: 0, status: 'info' },
        { id: 'shield', label: '绝缘护盾', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'wrist', label: '腕角 / 力控', value: '0° · 刚性', ratio: 0.5, status: 'info' },
        {
          id: 'link',
          label: cfg.latencySec > 0 ? '遥操作时延' : '接触力 F_c',
          value: cfg.latencySec > 0 ? '220 ms' : '0.0 N',
          ratio: cfg.latencySec > 0 ? 0.65 : 0,
          status: cfg.latencySec > 0 ? 'caution' : 'nominal',
        },
      ]);
      buildTactileDeck();

      if (cfg.latencySec > 0) {
        host.unlockCodex('xa-teleop-ghost');
        showBanner(
          '警告：深井 220 ms 遥操作时延已激活！',
          '青色虚线 = 0ms 预测幽灵臂 ｜ 实体臂滞后 220ms 追随，请慢移-等待！',
          '#38bdf8',
          2.6
        );
      } else {
        showBanner(
          `L${levelIdx + 1} ${cfg.name}`,
          '步骤 1：移至下方发光物料仓按 左键/Space 抓取 500kV 熔芯！',
          '#f472b6',
          2.2
        );
      }
    };

    const finishLevel = (won: boolean, reason: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const installedCount = sockets.filter((s) => s.installed).length;
      const timeBonus = won ? Math.round(timeLeft * 12) : 0;
      const shieldBonus = won ? Math.round(shield * 6) : 0;
      const finalScore = Math.max(0, Math.round(score + timeBonus + shieldBonus));

      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (shield >= 62 && timeLeft >= 18) stars = 2;
        if (shield >= 84 && arcHits <= 1 && timeLeft >= 28) stars = 3;
      }

      if (won) {
        host.audio.playSuccess();
        host.unlockCodex(cfg.codexId);
      } else {
        host.audio.playCritical();
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: finalScore,
        summary: reason,
        metrics: [
          {
            label: '完成换芯槽位',
            value: `${installedCount} / ${sockets.length}`,
            status: won ? 'nominal' : 'critical',
          },
          {
            label: '剩余绝缘护盾',
            value: `${Math.round(shield)}%`,
            status: shield >= 80 ? 'nominal' : shield >= 50 ? 'caution' : 'critical',
          },
          {
            label: '碰弧 / 卡死次数',
            value: `${arcHits} 次碰弧 · ${jamCount} 次卡死`,
            status: arcHits === 0 && jamCount <= 1 ? 'nominal' : 'caution',
          },
          {
            label: '翻肘 / 柔顺纠偏',
            value: `${flipCount} 次翻肘 · ${complianceAssists} 次柔顺`,
            status: 'info',
          },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['xa-ik-elbow'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      timeLeft = Math.max(0, timeLeft - dt);
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
      if (arcAudioCooldown > 0) arcAudioCooldown = Math.max(0, arcAudioCooldown - dt);
      if (arcToastCooldown > 0) arcToastCooldown = Math.max(0, arcToastCooldown - dt);
      if (jamToastCooldown > 0) jamToastCooldown = Math.max(0, jamToastCooldown - dt);
      if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 18);

      // Keyboard fine-control nudging for operator intent
      const moveSpeed = opCompliance ? 210 : 285;
      if (keys.left) opTargetX -= moveSpeed * dt;
      if (keys.right) opTargetX += moveSpeed * dt;
      if (keys.up) opTargetY -= moveSpeed * dt;
      if (keys.down) opTargetY += moveSpeed * dt;
      if (keys.rotL) {
        opWristAngle = clamp(opWristAngle - 1.55 * dt, (-62 * Math.PI) / 180, (62 * Math.PI) / 180);
      }
      if (keys.rotR) {
        opWristAngle = clamp(opWristAngle + 1.55 * dt, (-62 * Math.PI) / 180, (62 * Math.PI) / 180);
      }

      const clampedOp = clampToWorkspace(opTargetX, opTargetY);
      opTargetX = clampedOp.x;
      opTargetY = clampedOp.y;

      // Real Teleoperation Latency Ring Buffer (0ms on L1/L2, 220ms on L3!)
      if (cfg.latencySec > 0) {
        cmdQueue.push({
          t: simTime,
          targetX: opTargetX,
          targetY: opTargetY,
          wristAngle: opWristAngle,
          bendDir: opBendDir,
          compliance: opCompliance,
        });
        while (cmdQueue.length > 1 && simTime - cmdQueue[0].t >= cfg.latencySec) {
          const c = cmdQueue.shift()!;
          execTargetX = c.targetX;
          execTargetY = c.targetY;
          execWristAngle = c.wristAngle;
          execBendDir = c.bendDir;
          execCompliance = c.compliance;
        }
      } else {
        execTargetX = opTargetX;
        execTargetY = opTargetY;
        execWristAngle = opWristAngle;
        execBendDir = opBendDir;
        execCompliance = opCompliance;
      }

      // Compute dynamic obstacles for this timestamp
      const obstacles = computeObstacles(simTime, cfg);

      // Smooth heavy servo tracking toward executed target (compliance mode adds gentle velocity damping)
      const servoRate = execCompliance ? 8.2 : 12.6;
      const alpha = 1 - Math.exp(-servoRate * dt);
      let nextX = lerp(armX, execTargetX, alpha);
      let nextY = lerp(armY, execTargetY, alpha);
      let nextWrist = lerp(armWristAngle, execWristAngle, 1 - Math.exp(-14 * dt));

      // ---- Peg-in-Hole Precision Insertion & Jamming / Admittance Compliance Physics ----
      contactForceN = 0;
      isJammed = false;
      jamAngleErrDeg = 0;
      activeJamSocket = null;
      complianceGuided = false;
      activeSocketIdx = -1;

      if (holdingCore) {
        for (let i = 0; i < sockets.length; i++) {
          const s = sockets[i];
          if (s.installed) continue;

          const ux = Math.cos(s.angleRad);
          const uy = Math.sin(s.angleRad);
          const nx = -uy;
          const ny = ux;

          // Position of the held core's front tip
          const tipX = nextX + Math.cos(nextWrist) * CORE_LEN;
          const tipY = nextY + Math.sin(nextWrist) * CORE_LEN;

          const relX = tipX - s.mouthX;
          const relY = tipY - s.mouthY;
          // axial > 0 means penetrating into socket bore; lateral = perpendicular error from bore centerline
          const axial = relX * ux + relY * uy;
          const lateral = relX * nx + relY * ny;

          if (axial > -24 && axial < s.depth + 32 && Math.abs(lateral) < 34) {
            activeSocketIdx = i;
            const angErrRad = angleDiff(s.angleRad, nextWrist);
            const angErrDeg = Math.abs((angErrRad * 180) / Math.PI);
            const maxAngTol = execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG;
            const maxLatTol = execCompliance ? 17.5 : 10.5;

            if (axial > 4) {
              if (angErrDeg <= maxAngTol && Math.abs(lateral) <= maxLatTol) {
                // Smooth chamfer-guided insertion!
                const pushRatio = clamp(axial / s.depth, 0, 1);
                s.progress = Math.max(s.progress * 0.94, pushRatio);

                if (execCompliance && (angErrDeg > RIGID_TOL_DEG * 0.7 || Math.abs(lateral) > 7)) {
                  // RCC Admittance Compliance actively rotates & centers the peg via wall reaction torque!
                  complianceGuided = true;
                  nextWrist = lerp(nextWrist, s.angleRad, clamp(dt * 8.5, 0, 1));
                  opWristAngle = lerp(opWristAngle, s.angleRad, clamp(dt * 5.2, 0, 1));
                  const corrLat = -lateral * clamp(dt * 9.0, 0, 0.75);
                  nextX += nx * corrLat;
                  nextY += ny * corrLat;
                  contactForceN = clamp(6 + angErrDeg * 0.9, 6, 18);
                } else {
                  // Gentle bore slide friction
                  const corrLat = -lateral * clamp(dt * 6.5, 0, 0.5);
                  nextX += nx * corrLat;
                  nextY += ny * corrLat;
                  contactForceN = clamp(3.5 + angErrDeg * 0.7, 3, 12);
                }

                // Completed full insertion -> CLUNK-LOCK!
                if (s.progress >= 0.92) {
                  s.progress = 1;
                  s.installed = true;
                  s.flashTimer = 1.4;
                  holdingCore = false;
                  activeSocketIdx = -1;
                  if (complianceGuided) {
                    complianceAssists++;
                    host.unlockCodex('xa-peg-in-hole');
                  }
                  const clean = jamTimer <= 0.15;
                  if (clean) cleanInserts++;
                  const gain = clean ? 420 : 300;
                  score += gain;
                  host.audio.playBolt();
                  host.audio.playPluck(true);
                  const lockX = s.mouthX + ux * s.depth * 0.6;
                  const lockY = s.mouthY + uy * s.depth * 0.6;
                  particles.burst(lockX, lockY, 16, '#34d399', 150, 4, 0.75, 50);
                  particles.popText(
                    lockX,
                    lockY - 26,
                    clean ? `完美锁定! +${gain}` : `锁定成功! +${gain}`,
                    '#34d399',
                    15
                  );
                  showBanner(
                    `${s.label} 熔芯锁定通电！`,
                    complianceGuided
                      ? '导纳柔顺力控自动纠偏滑入，零卡死损伤！'
                      : '精密对准零楔紧！继续前往物料仓取下一枚熔芯',
                    '#34d399',
                    1.65
                  );
                  updateDeckLabels();

                  // Check level victory
                  if (sockets.every((sk) => sk.installed)) {
                    finishLevel(
                      true,
                      `成功完成新安江/钱塘特高压舱全部 ${sockets.length} 组 500kV 带电换芯任务（${cleanInserts} 组零卡死完美装配）！`
                    );
                    return;
                  }
                }
              } else {
                // REAL PEG-IN-HOLE JAMMING! Block deeper axial penetration & spike contact force!
                isJammed = true;
                activeJamSocket = s;
                jamAngleErrDeg = ((nextWrist - s.angleRad) * 180) / Math.PI;
                jamTimer += dt;

                // Clamp axial penetration at the jam lip (6px)
                const excessAxial = Math.max(0, axial - 6);
                nextX -= ux * excessAxial * 0.88;
                nextY -= uy * excessAxial * 0.88;

                // Force spikes sharply with push depth and misalignment angle
                contactForceN = clamp(28 + excessAxial * 2.1 + angErrDeg * 1.4, 28, 96);

                if (jamToastCooldown <= 0) {
                  jamCount++;
                  jamToastCooldown = 1.65;
                  host.audio.playWarning();
                  const dirHint = jamAngleErrDeg > 0 ? '按 Q / 滚轮向上 逆时针微调腕角' : '按 E / 滚轮向下 顺时针微调腕角';
                  host.hud.pushToast(
                    `轴孔楔紧卡死（偏角 ${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°）！${dirHint}，或按 C 开启【导纳柔顺力控】自动纠偏！`,
                    'caution',
                    'Peg-in-Hole 卡死'
                  );
                  host.unlockCodex('xa-peg-in-hole');
                }
                if (contactForceN > 72) {
                  shield = Math.max(0, shield - dt * 5.5);
                  shakeMag = Math.max(shakeMag, 2.5);
                }
              }
            } else {
              // Approaching funnel mouth cleanly
              s.progress = Math.max(0, s.progress - dt * 2.2);
            }
            break;
          } else {
            s.progress = Math.max(0, s.progress - dt * 2.5);
          }
        }
      } else {
        for (const s of sockets) {
          if (!s.installed) s.progress = Math.max(0, s.progress - dt * 3);
        }
      }

      if (!isJammed) jamTimer = Math.max(0, jamTimer - dt * 2);

      // Update socket flash timers
      for (const s of sockets) {
        if (s.flashTimer > 0) s.flashTimer = Math.max(0, s.flashTimer - dt);
      }

      const clampedArm = clampToWorkspace(nextX, nextY);
      armX = clampedArm.x;
      armY = clampedArm.y;
      armWristAngle = nextWrist;

      // Solve physical IK and smoothly animate elbow transition on F flip!
      const targetIk = solveTwoBoneIK(BASE_X, BASE_Y, armX, armY, L1, L2, execBendDir);
      const elbowLerp = 1 - Math.exp(-15 * dt);
      armElbow.x = lerp(armElbow.x, targetIk.knee.x, elbowLerp);
      armElbow.y = lerp(armElbow.y, targetIk.knee.y, elbowLerp);

      // Check WHOLE-LINK solid collision against 500kV busbars & shutter
      const hits = checkArmObstacles(armElbow, { x: armX, y: armY }, armWristAngle, holdingCore, obstacles);
      activeArcs = hits.map((h) => ({ a: h.a, b: h.b, label: h.label }));

      if (hits.length > 0) {
        const damageRate = 22 + hits.length * 7;
        shield = Math.max(0, shield - damageRate * dt);
        shakeMag = Math.max(shakeMag, 6.5);
        sparkTimer += dt;
        if (sparkTimer >= 0.06) {
          sparkTimer = 0;
          const h0 = hits[0];
          particles.burst(h0.a.x, h0.a.y, 6, '#38bdf8', 135, 3, 0.36, 90);
          particles.burst(h0.a.x, h0.a.y, 4, '#f472b6', 110, 2.5, 0.28, 60);
        }
        if (arcAudioCooldown <= 0) {
          arcHits++;
          arcAudioCooldown = 0.42;
          host.audio.playCritical();
        }
        if (arcToastCooldown <= 0) {
          arcToastCooldown = 2.0;
          const first = hits[0];
          const flipAdvice =
            first.label.includes('闸')
              ? '等待动态绝缘闸门让出通道再穿行！'
              : '立即按 F（或右键）翻转上/下肘逆解构型绕开母排！';
          host.hud.pushToast(
            `⚡ ${first.linkName}触碰【${first.label}】引发 500kV 击穿电弧！${flipAdvice}`,
            'critical',
            '高压碰弧警报'
          );
          host.unlockCodex('xa-ik-elbow');
        }
      }

      // Check failure conditions
      if (shield <= 0) {
        finishLevel(false, '机械臂绝缘护盾被 500kV 高压电弧击穿！请善用 F 键翻转上/下肘构型，让整条大臂绕开高压母排。');
        return;
      }
      if (timeLeft <= 0) {
        finishLevel(false, '抢修窗口超时！建议抓取熔芯后提前用滚轮/Q,E 预调好手腕倾角，并在接近插槽时按 C 启柔顺力控提速。');
        return;
      }

      particles.update(dt);

      // Update Live HUD Telemetry
      const doneCount = sockets.filter((s) => s.installed).length;
      const wristDeg = Math.round((armWristAngle * 180) / Math.PI);
      const shieldStatus: MetricStatus = shield >= 75 ? 'nominal' : shield >= 40 ? 'caution' : 'critical';

      host.hud.updateMetric('progress', {
        value: `${doneCount}/${sockets.length} 槽 · ${Math.ceil(timeLeft)}s`,
        ratio: doneCount / sockets.length,
        status: doneCount > 0 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('shield', {
        value: `${Math.round(shield)}%`,
        ratio: shield / 100,
        status: shieldStatus,
      });
      host.hud.updateMetric('wrist', {
        value: `${wristDeg > 0 ? '+' : ''}${wristDeg}° · ${execCompliance ? '柔顺RCC' : '刚性'}`,
        ratio: clamp((wristDeg + 62) / 124, 0, 1),
        status: isJammed ? 'critical' : execCompliance ? 'nominal' : 'info',
      });

      if (cfg.latencySec > 0) {
        const lagPx = Math.round(dist(opTargetX, opTargetY, armX, armY));
        host.hud.updateMetric('link', {
          label: '220ms 滞后距',
          value: `${lagPx} mm`,
          ratio: clamp(lagPx / 160, 0, 1),
          status: lagPx > 90 ? 'critical' : lagPx > 40 ? 'caution' : 'nominal',
        });
      } else {
        host.hud.updateMetric('link', {
          label: '末端接触力 F_c',
          value: isJammed ? `${Math.round(contactForceN)} N 卡死!` : `${contactForceN.toFixed(1)} N`,
          ratio: clamp(contactForceN / 90, 0, 1),
          status: isJammed ? 'critical' : complianceGuided ? 'nominal' : 'info',
        });
      }
    };

    const drawArmSkeleton = (
      ctx: CanvasRenderingContext2D,
      elbow: Vec2,
      wrist: Vec2,
      wristAng: number,
      hasCore: boolean,
      isGhost: boolean,
      ghostColliding: boolean,
      complianceOn: boolean
    ) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (isGhost) {
        ctx.setLineDash([7, 5]);
        const ghostColor = ghostColliding ? 'rgba(251, 113, 133, 0.85)' : 'rgba(56, 217, 255, 0.72)';
        ctx.strokeStyle = ghostColor;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(BASE_X, BASE_Y);
        ctx.lineTo(elbow.x, elbow.y);
        ctx.lineTo(wrist.x, wrist.y);
        ctx.stroke();

        ctx.fillStyle = ghostColliding ? 'rgba(251, 113, 133, 0.28)' : 'rgba(56, 217, 255, 0.2)';
        ctx.beginPath();
        ctx.arc(elbow.x, elbow.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(wrist.x, wrist.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Ghost wrist orientation vector
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(wrist.x, wrist.y);
        ctx.lineTo(
          wrist.x + Math.cos(wristAng) * (hasCore ? CORE_LEN : 28),
          wrist.y + Math.sin(wristAng) * (hasCore ? CORE_LEN : 28)
        );
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = ghostColliding ? '#fda4af' : '#7dd3fc';
        ctx.fillText(ghostColliding ? '预测路径撞母排!' : '0ms 预测幽灵臂', wrist.x - 36, wrist.y - 18);
        ctx.restore();
        return;
      }

      // ---- PHYSICAL HEAVY CARBON-TITANIUM 6-DOF ROBOTIC ARM ----
      // Drop shadow for mechanical depth
      ctx.strokeStyle = 'rgba(2, 6, 15, 0.55)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y + 5);
      ctx.lineTo(elbow.x, elbow.y + 5);
      ctx.stroke();

      // Upper Arm outer casing (dark carbon beam)
      ctx.strokeStyle = '#1d2d44';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      // Upper Arm metallic highlight & magenta/cyan fiber conduit
      ctx.strokeStyle = '#475f7e';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      ctx.strokeStyle = activeArcs.length > 0 ? '#fb7185' : '#f472b6';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      // Forearm casing
      ctx.strokeStyle = '#253954';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(elbow.x, elbow.y);
      ctx.lineTo(wrist.x, wrist.y);
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(elbow.x, elbow.y);
      ctx.lineTo(wrist.x, wrist.y);
      ctx.stroke();

      ctx.strokeStyle = complianceOn ? '#34d399' : '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(elbow.x, elbow.y);
      ctx.lineTo(wrist.x, wrist.y);
      ctx.stroke();

      // Shoulder QDD actuator drum
      ctx.fillStyle = '#0d1726';
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(BASE_X, BASE_Y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(BASE_X, BASE_Y, 7, 0, Math.PI * 2);
      ctx.fill();

      // Elbow actuator drum with glowing posture indicator arrow
      ctx.fillStyle = '#0c1625';
      ctx.strokeStyle = execBendDir === -1 ? '#38bdf8' : '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(elbow.x, elbow.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = execBendDir === -1 ? '#38bdf8' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(elbow.x, elbow.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // ---- 6-Axis F/T Sensor Collar + Rotating Parallel Gripper + Held Core ----
      ctx.save();
      ctx.translate(wrist.x, wrist.y);
      ctx.rotate(wristAng);

      // Admittance compliance virtual spring aura when C mode active
      if (complianceOn) {
        drawAdditiveGlow(ctx, 8, 0, 32, '52, 211, 153', 0.45);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        // Tiny compliant spring coils around wrist
        for (let side of [-1, 1]) {
          ctx.moveTo(-4, side * 13);
          ctx.lineTo(1, side * 17);
          ctx.lineTo(6, side * 12);
          ctx.lineTo(11, side * 17);
          ctx.lineTo(15, side * 13);
        }
        ctx.stroke();
      }

      // Wrist F/T sensor ring
      ctx.fillStyle = '#0f1c2e';
      ctx.strokeStyle = isJammed ? '#fb7185' : complianceOn ? '#34d399' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-10, -11, 20, 22, 6);
      ctx.fill();
      ctx.stroke();

      // Parallel-jaw gripper fingers
      const jawSpread = hasCore ? CORE_HALF_W + 2.5 : 15;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(9, -8);
      ctx.lineTo(16, -jawSpread);
      ctx.lineTo(28, -jawSpread);
      ctx.moveTo(9, 8);
      ctx.lineTo(16, jawSpread);
      ctx.lineTo(28, jawSpread);
      ctx.stroke();

      // Held 500 kV Superconducting Breaker Core (Peg!)
      if (hasCore) {
        const coreGrad = ctx.createLinearGradient(6, -CORE_HALF_W, 6, CORE_HALF_W);
        coreGrad.addColorStop(0, '#bae6fd');
        coreGrad.addColorStop(0.5, '#0284c7');
        coreGrad.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = coreGrad;
        ctx.strokeStyle = isJammed ? '#fb7185' : complianceGuided ? '#34d399' : '#fbbf24';
        ctx.lineWidth = isJammed ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.moveTo(8, -CORE_HALF_W);
        ctx.lineTo(CORE_LEN - 8, -CORE_HALF_W);
        ctx.lineTo(CORE_LEN, -CORE_HALF_W + 4); // Chamfered peg tip!
        ctx.lineTo(CORE_LEN, CORE_HALF_W - 4);
        ctx.lineTo(CORE_LEN - 8, CORE_HALF_W);
        ctx.lineTo(8, CORE_HALF_W);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Copper-gold superconducting bands on cartridge
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(18, -CORE_HALF_W + 1.5, 6, CORE_HALF_W * 2 - 3);
        ctx.fillRect(34, -CORE_HALF_W + 1.5, 6, CORE_HALF_W * 2 - 3);

        // Glowing center alignment laser dot on tip
        ctx.fillStyle = isJammed ? '#fb7185' : '#34d399';
        ctx.beginPath();
        ctx.arc(CORE_LEN - 2, 0, 3, 0, Math.PI * 2);
        ctx.fill();

        // Jamming opposing reaction force arrows right on the peg chamfer edges!
        if (isJammed) {
          drawAdditiveGlow(ctx, CORE_LEN - 4, 0, 26, '251, 113, 133', 0.72);
          ctx.strokeStyle = '#fb7185';
          ctx.fillStyle = '#fb7185';
          ctx.lineWidth = 2.6;
          for (const sy of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(CORE_LEN + 6, sy * (CORE_HALF_W + 2));
            ctx.lineTo(CORE_LEN - 16, sy * (CORE_HALF_W + 14));
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(CORE_LEN + 2, sy * (CORE_HALF_W + 1), 3.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();
      ctx.restore();
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      computeViewTransform(w, h);
      drawSceneBackdrop(ctx, 'xinanjiang', w, h, 0.24, 0.36);

      ctx.save();
      const sx = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;
      const sy = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;
      ctx.translate(viewOffX + sx, viewOffY + sy);
      ctx.scale(viewScale, viewScale);

      // ---- 1. Armored 500kV Maintenance Vault Chamber Frame ----
      ctx.fillStyle = 'rgba(7, 15, 28, 0.76)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(6, 6, WORLD_W - 12, WORLD_H - 12, 16);
      ctx.fill();
      ctx.stroke();

      // Subtle engineering blueprint grid inside vault
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
      ctx.lineWidth = 1;
      for (let gx = 56; gx < WORLD_W - 20; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 14);
        ctx.lineTo(gx, WORLD_H - 14);
        ctx.stroke();
      }
      for (let gy = 48; gy < WORLD_H - 20; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(14, gy);
        ctx.lineTo(WORLD_W - 14, gy);
        ctx.stroke();
      }

      // Left heavy turbine wall pedestal mount for robotic arm base
      ctx.fillStyle = '#132035';
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(16, BASE_Y - 58, 100, 116, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText('新安江·6-DOF', 24, BASE_Y - 36);
      ctx.fillStyle = '#f472b6';
      ctx.fillText('底座基座', 24, BASE_Y - 21);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(execBendDir === -1 ? '构型: 上肘 ▲' : '构型: 下肘 ▼', 24, BASE_Y + 46);

      // Right high-voltage UHV power bus bulkhead wall
      ctx.fillStyle = 'rgba(15, 26, 44, 0.9)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(WORLD_W - 186, 20, 168, WORLD_H - 40, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText('500kV 断路器插槽排', WORLD_W - 166, 44);

      // ---- 2. Physics X-Ray Overlay (Workspace Arc + Alternate IK Branch Preview!) ----
      if (physicsOverlay) {
        ctx.save();
        // Reachable workspace outer arc
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(BASE_X, BASE_Y, R_MAX, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();

        // Alternate IK Solution Preview (shows player EXACTLY where the arm flips if they press F!)
        const altDir: 1 | -1 = execBendDir === -1 ? 1 : -1;
        const altIk = solveTwoBoneIK(BASE_X, BASE_Y, armX, armY, L1, L2, altDir);
        const curObs = computeObstacles(simTime, cfg);
        const altHits = checkArmObstacles(altIk.knee, { x: armX, y: armY }, armWristAngle, holdingCore, curObs);
        const altSafe = altHits.length === 0;

        ctx.strokeStyle = altSafe ? 'rgba(52, 211, 153, 0.34)' : 'rgba(251, 113, 133, 0.26)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(BASE_X, BASE_Y);
        ctx.lineTo(altIk.knee.x, altIk.knee.y);
        ctx.lineTo(armX, armY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = altSafe ? 'rgba(52, 211, 153, 0.65)' : 'rgba(251, 113, 133, 0.55)';
        ctx.beginPath();
        ctx.arc(altIk.knee.x, altIk.knee.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText(
          altSafe ? `按 F 切${altDir === -1 ? '上肘' : '下肘'}(安全)` : `${altDir === -1 ? '上肘' : '下肘'}(碰障)`,
          clamp(altIk.knee.x - 42, 26, WORLD_W - 150),
          clamp(altIk.knee.y + (altDir === -1 ? -10 : 18), 24, WORLD_H - 16)
        );
        ctx.restore();
      }

      // ---- 3. 500kV Supply Dock (Bottom-Center-Right Bay) ----
      const dockNear = !holdingCore && dist(armX, armY, DOCK_X, DOCK_Y) <= 64;
      const dockPulse = 0.5 + 0.5 * Math.sin(simTime * 5.2);
      ctx.save();
      ctx.fillStyle = dockNear ? 'rgba(14, 58, 78, 0.92)' : 'rgba(15, 29, 48, 0.88)';
      ctx.strokeStyle = !holdingCore
        ? dockNear
          ? '#34d399'
          : `rgba(56, 217, 255, ${0.55 + dockPulse * 0.4})`
        : 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = dockNear ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.roundRect(DOCK_X - 58, DOCK_Y - 26, 116, 52, 10);
      ctx.fill();
      ctx.stroke();

      if (!holdingCore) {
        drawAdditiveGlow(ctx, DOCK_X, DOCK_Y, dockNear ? 44 : 28, dockNear ? '52, 211, 153' : '56, 217, 255', 0.48);
        // Spare glowing cartridge ready for pickup
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(DOCK_X - 24, DOCK_Y - 10, 48, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(DOCK_X - 10, DOCK_Y - 9, 5, 18);
        ctx.fillRect(DOCK_X + 6, DOCK_Y - 9, 5, 18);
      }

      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = dockNear ? '#6ee7b7' : '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.fillText(
        holdingCore ? '500kV 备件物料仓' : dockNear ? '点击左键 / Space 抓取!' : '1. 移至此抓取熔芯',
        DOCK_X,
        DOCK_Y + 38
      );
      ctx.textAlign = 'left';
      ctx.restore();

      // ---- 4. 500kV Live Busbars & L2/L3 Sliding Insulator Shutter ----
      const hazardPat = getHazardPattern(ctx);
      const drawBusbar = (b: BusbarRect, isShutter = false) => {
        ctx.save();
        // Danger electric field halo
        ctx.fillStyle = isShutter ? 'rgba(251, 191, 36, 0.10)' : 'rgba(251, 113, 133, 0.12)';
        ctx.beginPath();
        ctx.roundRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12, 8);
        ctx.fill();

        // Main busbar body with hazard pattern
        ctx.fillStyle = hazardPat ?? '#2a1622';
        ctx.strokeStyle = isShutter ? '#fbbf24' : '#fb7185';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.fill();
        ctx.stroke();

        // Subtle live voltage rail line
        ctx.fillStyle = 'rgba(12, 18, 30, 0.78)';
        ctx.fillRect(b.x + 5, b.y + b.h * 0.5 - 9, b.w - 10, 18);
        ctx.fillStyle = isShutter ? '#fde68a' : '#fda4af';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        if (b.w >= 54) {
          ctx.fillText(`⚡ ${b.label}`, b.x + b.w * 0.5, b.y + b.h * 0.5 + 3.5);
        } else {
          ctx.fillText('闸', b.x + b.w * 0.5, b.y + b.h * 0.5 + 3.5);
        }
        ctx.textAlign = 'left';

        // Ambient micro-sparks on live busbars
        if (!isShutter && Math.sin(simTime * 11 + b.y) > 0.75) {
          drawElectricArc(
            ctx,
            b.x + 12,
            b.y + b.h * 0.5,
            b.x + b.w - 12,
            b.y + b.h * 0.5,
            'rgba(56, 217, 255, 0.55)',
            5,
            5
          );
        }
        ctx.restore();
      };

      for (const b of cfg.busbars) {
        drawBusbar(b, false);
      }

      if (cfg.shutter && shutterRect) {
        // Draw shutter guide rail track
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.lineWidth = 4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(cfg.shutter.x + cfg.shutter.w * 0.5, cfg.shutter.yMin);
        ctx.lineTo(cfg.shutter.x + cfg.shutter.w * 0.5, cfg.shutter.yMax + cfg.shutter.h);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        drawBusbar(shutterRect, true);
      }

      // ---- 5. Tilted Precision Peg-in-Hole Sockets ----
      for (let i = 0; i < sockets.length; i++) {
        const s = sockets[i];
        const isCurrent = i === activeSocketIdx;
        const ux = Math.cos(s.angleRad);
        const uy = Math.sin(s.angleRad);

        ctx.save();
        ctx.translate(s.mouthX, s.mouthY);
        ctx.rotate(s.angleRad);

        // Physics X-Ray & Live Alignment Cone (turns bright emerald when wrist angle matches within tolerance!)
        if (!s.installed) {
          const tolRad = ((execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG) * Math.PI) / 180;
          const liveAngErr = Math.abs(angleDiff(s.angleRad, armWristAngle));
          const alignedNow = holdingCore && liveAngErr <= tolRad;
          if (physicsOverlay || isCurrent) {
            const coneLen = 78;
            ctx.fillStyle = alignedNow
              ? 'rgba(52, 211, 153, 0.20)'
              : execCompliance
              ? 'rgba(52, 211, 153, 0.11)'
              : 'rgba(56, 217, 255, 0.09)';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-Math.cos(tolRad) * coneLen, -Math.sin(tolRad) * coneLen);
            ctx.lineTo(-Math.cos(tolRad) * coneLen, Math.sin(tolRad) * coneLen);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = alignedNow
              ? '#34d399'
              : activeJamSocket === s
              ? '#fb7185'
              : execCompliance
              ? 'rgba(52, 211, 153, 0.65)'
              : 'rgba(56, 217, 255, 0.55)';
            ctx.lineWidth = alignedNow ? 2.2 : 1.4;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(-coneLen, 0);
            ctx.lineTo(s.depth, 0);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // Socket outer armored housing with chamfered entry funnel
        ctx.fillStyle = s.installed ? 'rgba(16, 62, 52, 0.92)' : '#112036';
        ctx.strokeStyle =
          activeJamSocket === s
            ? '#fb7185'
            : s.installed
            ? '#34d399'
            : isCurrent
            ? '#fbbf24'
            : '#38bdf8';
        ctx.lineWidth = isCurrent || s.installed ? 2.4 : 1.8;

        ctx.beginPath();
        ctx.moveTo(-8, -22);
        ctx.lineTo(0, -14); // Upper chamfer bevel
        ctx.lineTo(s.depth + 14, -14);
        ctx.lineTo(s.depth + 14, 14);
        ctx.lineTo(0, 14); // Lower chamfer bevel
        ctx.lineTo(-8, 22);
        ctx.lineTo(-8, 26);
        ctx.lineTo(s.depth + 22, 26);
        ctx.lineTo(s.depth + 22, -26);
        ctx.lineTo(-8, -26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark bore interior
        ctx.fillStyle = s.installed ? '#064e3b' : '#050b14';
        ctx.fillRect(0, -12, s.depth + 12, 24);

        // Installed glowing core inside socket
        if (s.installed) {
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(4, -CORE_HALF_W, CORE_LEN, CORE_HALF_W * 2);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(14, -CORE_HALF_W + 2, 7, CORE_HALF_W * 2 - 4);
          ctx.fillRect(32, -CORE_HALF_W + 2, 7, CORE_HALF_W * 2 - 4);
          drawAdditiveGlow(ctx, s.depth * 0.5, 0, 38, '52, 211, 153', 0.45 + s.flashTimer * 0.25);
        } else if (s.progress > 0.02) {
          // Insertion depth fill glow
          ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
          ctx.fillRect(0, -11, s.depth * s.progress, 22);
        }

        ctx.restore();

        // Socket label & required angle badge (always upright & crisp)
        const lx = s.mouthX + ux * (s.depth + 32);
        const ly = s.mouthY + uy * (s.depth + 32);
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = s.installed ? '#34d399' : activeJamSocket === s ? '#fb7185' : '#e2e8f0';
        ctx.fillText(s.installed ? `✓ ${s.id}相已通电` : s.label, clamp(lx - 10, 580, WORLD_W - 102), clamp(ly + 4, 58, WORLD_H - 22));
        if (!s.installed) {
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(
            `目标角 ${s.angleDeg > 0 ? '+' : ''}${s.angleDeg}°`,
            clamp(lx - 10, 580, WORLD_W - 102),
            clamp(ly + 18, 72, WORLD_H - 10)
          );
        }
        ctx.restore();
      }

      // ---- 6. L3 Cyan Predictive Ghost Arm (0 ms Operator Intent) ----
      if (cfg.latencySec > 0) {
        const ghostIk = solveTwoBoneIK(BASE_X, BASE_Y, opTargetX, opTargetY, L1, L2, opBendDir);
        const curObs = computeObstacles(simTime, cfg);
        const ghostHits = checkArmObstacles(ghostIk.knee, { x: opTargetX, y: opTargetY }, opWristAngle, holdingCore, curObs);
        drawArmSkeleton(ctx, ghostIk.knee, { x: opTargetX, y: opTargetY }, opWristAngle, holdingCore, true, ghostHits.length > 0, opCompliance);

        // Draw lag vector tether between Ghost Wrist (0ms) and Physical Wrist (+220ms)
        if (dist(opTargetX, opTargetY, armX, armY) > 6) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 217, 255, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(armX, armY);
          ctx.lineTo(opTargetX, opTargetY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // ---- 7. Physical 6-DOF Carbon Manipulator ----
      drawArmSkeleton(ctx, armElbow, { x: armX, y: armY }, armWristAngle, holdingCore, false, false, execCompliance);

      // ---- 8. Active 500kV High-Voltage Collision Arcs ----
      for (const arc of activeArcs) {
        drawAdditiveGlow(ctx, arc.a.x, arc.a.y, 34, '56, 217, 255', 0.85);
        drawElectricArc(ctx, arc.a.x, arc.a.y, arc.b.x, arc.b.y, '#e0f2fe', 7, 9);
        drawElectricArc(ctx, arc.a.x, arc.a.y, arc.b.x, arc.b.y, '#38bdf8', 6, 6);
      }

      // ---- 9. Live Wrist Protractor & Jam Diagnosis Pill right near End-Effector ----
      if (holdingCore || isJammed || pointerInVault) {
        const wDeg = Math.round((armWristAngle * 180) / Math.PI);
        const curSock = activeSocketIdx >= 0 ? sockets[activeSocketIdx] : null;
        const curTol = execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG;
        const alignedReady =
          Boolean(holdingCore && curSock && !curSock.installed && !isJammed) &&
          Math.abs((angleDiff(curSock!.angleRad, armWristAngle) * 180) / Math.PI) <= curTol;
        const pillW = isJammed ? 156 : alignedReady ? 142 : 98;
        const pillX = clamp(armX - pillW * 0.5, 24, WORLD_W - pillW - 12);
        const pillY = clamp(armY - 40, 22, WORLD_H - 30);
        ctx.save();
        ctx.fillStyle = isJammed
          ? 'rgba(69, 10, 26, 0.92)'
          : alignedReady
          ? 'rgba(6, 56, 44, 0.92)'
          : 'rgba(9, 18, 34, 0.84)';
        ctx.strokeStyle = isJammed
          ? '#fb7185'
          : alignedReady || complianceGuided
          ? '#34d399'
          : 'rgba(56, 217, 255, 0.5)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = isJammed ? '#fda4af' : alignedReady || complianceGuided ? '#6ee7b7' : '#bae6fd';
        ctx.fillText(
          isJammed
            ? `卡死! 偏角 ${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°`
            : complianceGuided
            ? `柔顺纠偏 ${wDeg > 0 ? '+' : ''}${wDeg}°`
            : alignedReady
            ? `已对准 ${wDeg > 0 ? '+' : ''}${wDeg}° 推进!`
            : `腕角 ${wDeg > 0 ? '+' : ''}${wDeg}°`,
          pillX + 8,
          pillY + 14.5
        );
        ctx.restore();
      }

      // ---- 10. Particles ----
      particles.draw(ctx);

      // ---- 11. Center Top Vault Status Banner ----
      if (bannerTimer > 0) {
        const fade = clamp(bannerTimer / 0.35, 0, 1);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = 'rgba(7, 15, 29, 0.9)';
        ctx.strokeStyle = bannerColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(WORLD_W * 0.5 - 230, 14, 460, 46, 10);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = bannerColor;
        ctx.font = '700 13px "JetBrains Mono", sans-serif';
        ctx.fillText(bannerText, WORLD_W * 0.5, 33);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 10.5px sans-serif';
        ctx.fillText(bannerSub, WORLD_W * 0.5, 50);
        ctx.textAlign = 'left';
        ctx.restore();
      }

      // L3 Teleop indicator chip inside vault corner
      if (cfg.latencySec > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(12, 32, 54, 0.88)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(20, 18, 210, 26, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.fillText('📡 遥操作链路: 220ms + 幽灵臂', 30, 35);
        ctx.restore();
      }

      // L2 Shutter phase chip
      if (cfg.shutter) {
        ctx.save();
        ctx.fillStyle = 'rgba(30, 24, 12, 0.84)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(20, WORLD_H - 42, 214, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const shutterPosLabel = shutterOpenRatio < 0.4 ? '上行区闭锁 · 下通道开' : shutterOpenRatio > 0.6 ? '下行区闭锁 · 上通道开' : '中相闸门穿行切换中';
        ctx.fillText(`⚡ 动闸: ${shutterPosLabel}`, 28, WORLD_H - 26);
        ctx.restore();
      }

      ctx.restore();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wx = (sx - viewOffX) / viewScale;
      const wy = (sy - viewOffY) / viewScale;
      pointerInVault = wx >= 0 && wx <= WORLD_W && wy >= 0 && wy <= WORLD_H;
      const c = clampToWorkspace(wx, wy);
      opTargetX = c.x;
      opTargetY = c.y;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished) return;
      if (e.button === 2) {
        e.preventDefault();
        toggleBendDir();
        return;
      }
      if (e.button === 0) {
        triggerGrabOrRelease();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      if (paused || finished) return;
      e.preventDefault();
      nudgeWristDeg(e.deltaY > 0 ? 5 : -5);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused || finished) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (k === 'q') keys.rotL = true;
      if (k === 'e') keys.rotR = true;
      if (k === 'f' && !e.repeat) {
        e.preventDefault();
        toggleBendDir();
      } else if (k === 'c' && !e.repeat) {
        e.preventDefault();
        toggleCompliance();
      } else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        triggerGrabOrRelease();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
      if (k === 'q') keys.rotL = false;
      if (k === 'e') keys.rotR = false;
    };

    canvasHandle.canvas.addEventListener('pointermove', onPointerMove);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    canvasHandle.canvas.addEventListener('contextmenu', onContextMenu);
    canvasHandle.canvas.addEventListener('wheel', onWheel, { passive: false });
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
        canvasHandle.canvas.removeEventListener('contextmenu', onContextMenu);
        canvasHandle.canvas.removeEventListener('wheel', onWheel);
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
