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

type BayState = 'hot' | 'empty' | 'healthy' | 'bystander';

interface BaySpec {
  id: string;
  label: string;
  mouthX: number;
  mouthY: number;
  angleDeg: number;
  depth: number;
  initialState: BayState;
  startTemp: number; // °C
  heatRate: number; // °C/s
}

interface BayRuntime extends BaySpec {
  angleRad: number;
  state: BayState;
  temp: number;
  extractProgress: number; // 0 = seated inside bay, 1 = fully extracted
  insertProgress: number; // 0 = mouth, 1 = locked home
  flashTimer: number;
  receivingConduction: boolean;
}

interface BatteryLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  latencySec: number; // 0 on L1/L2, 0.20 on L3
  conductionCoeff: number;
  busbars: BusbarRect[];
  shutter?: SlidingShutterSpec;
  bays: BaySpec[];
}

interface HeldCell {
  kind: 'hot' | 'fresh';
  temp: number;
  heatRate: number;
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

const FEEDER_X = 458;
const FEEDER_Y = 56;
const QUENCH_X = 458;
const QUENCH_Y = 446;

const CORE_LEN = 54;
const CORE_HALF_W = 10.5;
const CRITICAL_TEMP = 180;
const CONDUCTION_THRESHOLD = 115;
const RIGID_TOL_DEG = 8.2;
const COMPLIANT_TOL_DEG = 16.8;

const LEVELS: BatteryLevel[] = [
  {
    name: '钱塘拆解线 · 800V 热失控急冷抢险',
    subtitle: '教学 · 0ms 直连 · 优先拔出红热电芯投液氮槽，再换新芯',
    objective: '盯紧红外温度！优先夹持最高温红热电芯，按 F 翻肘绕过 800V 母排，调腕角(或按 C 柔顺)拔出投入液氮淬火槽，再取上方绿芯回装通电！',
    codexId: 'qb-ik-elbow',
    latencySec: 0,
    conductionCoeff: 0.55,
    busbars: [
      { x: 248, y: 42, w: 132, h: 36, label: '800V 上汇流排' },
      { x: 248, y: 414, w: 132, h: 36, label: '800V 下汇流排' },
    ],
    bays: [
      {
        id: 'A',
        label: 'A槽 -24°',
        mouthX: 560,
        mouthY: 130,
        angleDeg: -24,
        depth: 54,
        initialState: 'hot',
        startTemp: 102,
        heatRate: 1.75,
      },
      {
        id: 'C',
        label: '中槽(健康)',
        mouthX: 584,
        mouthY: 246,
        angleDeg: 0,
        depth: 54,
        initialState: 'bystander',
        startTemp: 38,
        heatRate: 0,
      },
      {
        id: 'B',
        label: 'B槽 +26°',
        mouthX: 564,
        mouthY: 360,
        angleDeg: 26,
        depth: 54,
        initialState: 'hot',
        startTemp: 74,
        heatRate: 1.35,
      },
    ],
  },
  {
    name: '萧山超充仓 · 链式热蔓延与动闸抢修',
    subtitle: '标准 · 3 颗多角度过热电芯 + 邻芯热传导 + 动态防爆闸',
    objective: '中槽高温正烘烤邻近电芯！抢先拔除最高温热源投入液氮急冷阻断热蔓延，绕开移动防爆闸并善用 C 键导纳柔顺完成全 3 槽换新！',
    codexId: 'qb-peg-in-hole',
    latencySec: 0,
    conductionCoeff: 0.95,
    busbars: [
      { x: 248, y: 42, w: 132, h: 36, label: '800V 上汇流排' },
      { x: 248, y: 414, w: 132, h: 36, label: '800V 下汇流排' },
    ],
    shutter: {
      x: 494,
      w: 22,
      h: 88,
      yMin: 124,
      yMax: 294,
      period: 5.4,
      phaseOffset: 0.5,
    },
    bays: [
      {
        id: 'A',
        label: 'A槽 -26°',
        mouthX: 560,
        mouthY: 130,
        angleDeg: -26,
        depth: 54,
        initialState: 'hot',
        startTemp: 76,
        heatRate: 1.45,
      },
      {
        id: 'C',
        label: '中槽 +6°',
        mouthX: 584,
        mouthY: 246,
        angleDeg: 6,
        depth: 54,
        initialState: 'hot',
        startTemp: 108,
        heatRate: 1.85,
      },
      {
        id: 'B',
        label: 'B槽 +28°',
        mouthX: 564,
        mouthY: 360,
        angleDeg: 28,
        depth: 54,
        initialState: 'hot',
        startTemp: 66,
        heatRate: 1.35,
      },
    ],
  },
  {
    name: '防爆隔离间 · 200ms 遥控极速排险',
    subtitle: '硬核 · 真实 200ms 隔墙遥操作时延 + 青色预测幽灵臂',
    objective: '三级热失控预警启动防爆隔室遥控！紧盯青色 0ms 预测幽灵臂，绕过三重 800V 母排在 180°C 临界前完成 3 组急冷换新！',
    codexId: 'qb-teleop-thermal',
    latencySec: 0.2,
    conductionCoeff: 1.1,
    busbars: [
      { x: 248, y: 42, w: 132, h: 36, label: '800V 上汇流排' },
      { x: 292, y: 234, w: 64, h: 36, label: '中压母排' },
      { x: 248, y: 414, w: 132, h: 36, label: '800V 下汇流排' },
    ],
    shutter: {
      x: 494,
      w: 22,
      h: 78,
      yMin: 136,
      yMax: 292,
      period: 6.0,
      phaseOffset: 1.6,
    },
    bays: [
      {
        id: 'A',
        label: 'A槽 -26°',
        mouthX: 560,
        mouthY: 130,
        angleDeg: -26,
        depth: 54,
        initialState: 'hot',
        startTemp: 82,
        heatRate: 1.45,
      },
      {
        id: 'C',
        label: '中槽 -10°',
        mouthX: 584,
        mouthY: 246,
        angleDeg: -10,
        depth: 54,
        initialState: 'hot',
        startTemp: 68,
        heatRate: 1.35,
      },
      {
        id: 'B',
        label: 'B槽 +28°',
        mouthX: 564,
        mouthY: 360,
        angleDeg: 28,
        depth: 54,
        initialState: 'hot',
        startTemp: 104,
        heatRate: 1.75,
      },
    ],
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'qb-ik-elbow': {
    title: '逆运动学双解与 800V 高压电池包全身避障',
    gameAction: '你在密集的 800V 动力电池汇流排之间按 F / 右键实时翻转上/下肘逆解，让整条机械臂无碰弧抵达高低槽位。',
    realRobotFact: '新能源汽车 800V 动力电池退役拆解中，空间极其狭小且高压铜排裸露，工业机械臂必须综合整臂包络切换逆解构型防短路。',
    realData: '同一末端位姿存在上/下肘双解 ｜ 800V 绝缘安全净距实时闭环',
    codexId: 'qb-ik-elbow',
  },
  'qb-peg-in-hole': {
    title: '热鼓包电芯双向“防卡死”与导纳柔顺力控（RCC）',
    gameAction: '你对比了刚性偏斜强拔导致卡死挤压升温，以及开启 C 键导纳柔顺后借槽壁力矩自动顺应拔出并精准装入新电芯的过程。',
    realRobotFact: '受热膨胀的故障锂电芯极易在槽壁发生轴孔楔紧卡死，暴力硬拔会刺破电芯隔膜引发热失控；六维力控导纳柔顺是拆解产线的安全基石。',
    realData: '刚性容差 ±8° vs 导纳柔顺 ±16.5° ｜ 1000 Hz 六维力矩顺应',
    codexId: 'qb-peg-in-hole',
  },
  'qb-teleop-thermal': {
    title: '防爆隔室遥操作时延与红外热失控优先级处置',
    gameAction: '你在 200 ms 防爆墙遥控延迟下借助青色 0 ms 预测幽灵臂稳健操作，并按红外温度梯度优先拔除最危险热源阻断了链式热蔓延。',
    realRobotFact: '面对高危热失控电池包，工程师须撤离至防爆墙外通过红外热像仪分级处置，并依托预测幽灵显示消除通信延迟带来的过冲碰撞。',
    realData: '热失控临界 180°C ｜ 200 ms 遥操作延迟 + 预测幽灵臂降碰撞 > 60%',
    codexId: 'qb-teleop-thermal',
  },
};

export const qiantangBatteryMeta: GameMeta = {
  id: 'qiantang-battery',
  number: '05',
  shortTitle: '钱塘电驱',
  title: '钱塘电驱 · 800V 动力电池热失控抢险臂',
  enTitle: 'QIANTANG 800V EV BATTERY DISASSEMBLY LAB',
  landmark: '杭州钱塘区 / 萧山 800V 新能源电池防爆拆解线',
  robotType: '6-DOF 力控应急拆解机械臂',
  genre: '热失控急冷抢险 / 翻肘绕 800V 母排 / 柔顺拔插与遥操作',
  tagline: '直面 800V 新能源动力电池热失控危机！盯紧红外热成像优先拔出红热电芯投入液氮淬火槽，按 F 翻肘绕过高压母排、按 C 启柔顺防卡死升温，并完成绿芯换装通电！',
  accent: '#f472b6',
  controlsHint: '鼠标移末端(WASD微调) ｜ 左键/Space 夹持热芯·投液氮槽·抓绿芯 ｜ F/右键 翻上/下肘 ｜ 滚轮/Q,E 调腕角 ｜ C 开导纳柔顺力控',
  briefingSteps: [
    {
      title: '1. 盯紧红外温度！先拔最热红芯投液氮淬火槽！',
      desc: '红热电芯正冲向 180°C 热失控临界且烘烤邻芯！移至红热槽口按 左键/Space 夹紧并沿槽向外平稳拔出，立刻投入下方【❄️ 液氮急冷槽】熄灭热源！',
    },
    {
      title: '2. 按 F 翻肘绕 800V 母排，按 C 柔顺防卡死升温！',
      desc: '整条大臂碰 800V 橘红母排会爆弧扣盾（按 F/右键翻折上/下肘绕开）；拔/插电芯若偏角硬怼会楔紧卡死且挤压加速升温，滚轮/Q,E 对准或按 C 开导纳柔顺自动纠偏！',
    },
    {
      title: '3. 全灭热源后抓绿芯回装 + L3 200ms 遥控幽灵臂',
      desc: '拔完红芯后从上方【🔋 新电芯补料台】抓取绿色健康电芯推入空槽锁定通电！L3 切入防爆隔室 200ms 遥操作，紧盯青色 0ms 预测幽灵臂稳步排险！',
    },
  ],
  levels: LEVELS.map((l, i) => ({
    index: i,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['qb-ik-elbow', 'qb-peg-in-hole', 'qb-teleop-thermal'],
};

function segmentRectHit(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: { x: number; y: number; w: number; h: number },
  pad: number
): { hit: boolean; segPt: Vec2; rectPt: Vec2; distPx: number } {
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

function tempToColor(temp: number): string {
  if (temp >= 145) return '#ef4444';
  if (temp >= 115) return '#f97316';
  if (temp >= 80) return '#fbbf24';
  return '#34d399';
}

export const qiantangBatteryGame: GameModule = {
  meta: qiantangBatteryMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let rafId = 0;
    let paused = false;
    let finished = false;
    let physicsOverlay = host.hud.isPhysicsOverlayEnabled();
    let levelIdx = clamp(host.getLevel(), 0, LEVELS.length - 1);

    let simTime = 0;
    let shield = 100;
    let score = 0;
    let arcHits = 0;
    let jamCount = 0;
    let complianceAssists = 0;
    let flipCount = 0;
    let quenchedCount = 0;
    let installedCount = 0;
    let peakTempSeen = 0;

    // Operator intent (0ms — drives Cyan Predictive Ghost Arm on L3)
    let opTargetX = 420;
    let opTargetY = 250;
    let opWristAngle = 0;
    let opBendDir: 1 | -1 = -1; // -1 = Elbow-Up, +1 = Elbow-Down
    let opCompliance = false;

    let cmdQueue: TeleopCmd[] = [];

    // Executed physical targets
    let execTargetX = 420;
    let execTargetY = 250;
    let execWristAngle = 0;
    let execBendDir: 1 | -1 = -1;
    let execCompliance = false;

    let armX = 420;
    let armY = 250;
    let armWristAngle = 0;
    let armElbow: Vec2 = { x: 268, y: 128 };

    // Manipulation state
    let heldCell: HeldCell | null = null;
    let extractingBayIdx = -1; // >= 0 when gripper is latched onto a hot cell inside a bay
    let activeInsertBayIdx = -1;

    // Live diagnostics
    let contactForceN = 0;
    let isJammed = false;
    let jamAngleErrDeg = 0;
    let jamMode: 'extract' | 'insert' | null = null;
    let activeJamBay: BayRuntime | null = null;
    let complianceGuided = false;

    let sparkTimer = 0;
    let steamTimer = 0;
    let arcAudioCooldown = 0;
    let arcToastCooldown = 0;
    let jamToastCooldown = 0;
    let tempAlarmCooldown = 0;
    let activeArcs: { a: Vec2; b: Vec2; label: string }[] = [];
    let shakeMag = 0;

    let bannerText = '';
    let bannerSub = '';
    let bannerColor = '#f472b6';
    let bannerTimer = 0;

    let bays: BayRuntime[] = [];
    let totalFaultyBays = 2;
    let shutterRect: BusbarRect | null = null;
    let shutterOpenRatio = 0;

    const keys = { left: false, right: false, up: false, down: false, rotL: false, rotR: false };
    let pointerInVault = false;

    let flipBtn: HTMLButtonElement | null = null;
    let compBtn: HTMLButtonElement | null = null;
    let actionBtn: HTMLButtonElement | null = null;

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
      let wy = clamp(y, 36, WORLD_H - 34);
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

    const getBayGrabPoint = (b: BayRuntime): Vec2 => {
      const ux = Math.cos(b.angleRad);
      const uy = Math.sin(b.angleRad);
      // Protruding grab tab extends slightly outward (-u) from bay mouth and pulls outward with extractProgress
      const pullDist = 14 + b.extractProgress * b.depth;
      return {
        x: b.mouthX - ux * pullDist,
        y: b.mouthY - uy * pullDist,
      };
    };

    const showBanner = (text: string, sub: string, color: string, dur = 1.7) => {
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
      if (actionBtn) {
        if (extractingBayIdx >= 0) {
          actionBtn.textContent = '松开夹爪 (左键/Space)';
          actionBtn.classList.remove('is-gold');
        } else if (heldCell?.kind === 'hot') {
          actionBtn.textContent = '投入液氮淬火槽 (左键/Space)';
          actionBtn.classList.add('is-gold');
        } else if (heldCell?.kind === 'fresh') {
          actionBtn.textContent = '释放绿色新芯 (左键/Space)';
          actionBtn.classList.remove('is-gold');
        } else {
          actionBtn.textContent = '夹持热芯 / 抓新芯 (左键/Space)';
          actionBtn.classList.add('is-gold');
        }
      }
    };

    const toggleBendDir = () => {
      if (paused || finished) return;
      opBendDir = opBendDir === -1 ? 1 : -1;
      flipCount++;
      host.audio.playServo(opBendDir === -1 ? 1.18 : 0.86);
      host.unlockCodex('qb-ik-elbow');
      updateDeckLabels();
      showBanner(
        opBendDir === -1 ? '逆解翻转 → 上肘构型 (Elbow-Up ▲)' : '逆解翻转 → 下肘构型 (Elbow-Down ▼)',
        opBendDir === -1 ? '大臂向上弓起，避开下方 800V 汇流排并可直入液氮槽！' : '大臂向下弯曲，避开上方 800V 汇流排并可直达上槽/补料台！',
        '#38bdf8',
        1.25
      );
    };

    const toggleCompliance = () => {
      if (paused || finished) return;
      opCompliance = !opCompliance;
      host.audio.playSwitch();
      if (opCompliance) host.unlockCodex('qb-peg-in-hole');
      updateDeckLabels();
      host.hud.pushToast(
        opCompliance
          ? '已开启【导纳柔顺力控 (RCC)】：拔出鼓包热芯与回装新芯容差扩至 ±16.8° 且自动顺槽纠偏，防卡死挤压升温！'
          : '已切回【刚性位置模式】：高速响应，但拔插容差收紧至 ±8.2°，偏角硬怼易触发卡死挤压升温。',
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

    const triggerPrimaryAction = () => {
      if (paused || finished) return;

      // 1. Currently latched onto a hot cell -> release latch cleanly
      if (extractingBayIdx >= 0) {
        extractingBayIdx = -1;
        host.audio.playClick();
        particles.popText(armX, armY - 18, '松开热芯夹爪', '#94a3b8', 12);
        updateDeckLabels();
        return;
      }

      // 2. Currently holding a HOT cell -> dunk into Bottom LN2 Quench Tank!
      if (heldCell?.kind === 'hot') {
        const dQuench = dist(armX, armY, QUENCH_X, QUENCH_Y);
        if (dQuench <= 74) {
          const savedMargin = Math.max(0, Math.round(CRITICAL_TEMP - heldCell.temp));
          const gain = 420 + savedMargin * 3;
          score += gain;
          quenchedCount++;
          heldCell = null;
          host.audio.playPluck(true);
          host.audio.playBolt();
          // Dramatic frosty LN2 cryo-quench steam burst!
          particles.burst(QUENCH_X, QUENCH_Y - 6, 16, '#38bdf8', 155, 4.5, 0.85, -55);
          particles.burst(QUENCH_X, QUENCH_Y - 10, 14, '#e0f2fe', 120, 5.2, 0.95, -70);
          particles.popText(QUENCH_X, QUENCH_Y - 30, `液氮急冷成功! +${gain}`, '#38bdf8', 15);

          const remainingHot = bays.filter((b) => b.state === 'hot').length;
          if (remainingHot > 0) {
            showBanner(
              `热芯已淬火解危！（还剩 ${remainingHot} 颗红热电芯）`,
              '建议优先拔出剩余红热电芯投入液氮槽彻底止损，再统一换新！',
              '#38bdf8',
              1.9
            );
          } else {
            showBanner(
              '全部热失控源已熄灭！',
              '现在移至上方【🔋 绿色新电芯补料台】抓新芯，依次推入空槽通电复产！',
              '#34d399',
              2.2
            );
          }
          updateDeckLabels();
          return;
        } else {
          host.audio.playWarning();
          host.hud.pushToast(
            '手中正夹持红热失控电芯！请尽快移至下方发光【❄️ 液氮防爆淬火槽】按左键 / Space 投入急冷！',
            'caution',
            '急冷提示'
          );
          return;
        }
      }

      // 3. Currently holding a FRESH green cell -> allow releasing outside bay
      if (heldCell?.kind === 'fresh') {
        if (activeInsertBayIdx >= 0 && bays[activeInsertBayIdx].insertProgress > 0.35) {
          host.audio.playWarning();
          return;
        }
        heldCell = null;
        activeInsertBayIdx = -1;
        host.audio.playClick();
        particles.popText(armX, armY - 18, '已放回新电芯', '#94a3b8', 12);
        updateDeckLabels();
        return;
      }

      // 4. Empty-handed: check nearest HOT bay grab handle first!
      const tipX = armX + Math.cos(armWristAngle) * 18;
      const tipY = armY + Math.sin(armWristAngle) * 18;
      let bestHotIdx = -1;
      let bestHotDist = 52;
      for (let i = 0; i < bays.length; i++) {
        const b = bays[i];
        if (b.state !== 'hot') continue;
        const gp = getBayGrabPoint(b);
        const d = Math.min(dist(armX, armY, gp.x, gp.y), dist(tipX, tipY, gp.x, gp.y));
        if (d < bestHotDist) {
          bestHotDist = d;
          bestHotIdx = i;
        }
      }

      if (bestHotIdx >= 0) {
        extractingBayIdx = bestHotIdx;
        const b = bays[bestHotIdx];
        host.audio.playBolt();
        particles.burst(b.mouthX, b.mouthY, 8, '#fbbf24', 90, 3, 0.4, 30);
        particles.popText(b.mouthX - 18, b.mouthY - 24, `已夹紧 ${b.id}槽热芯！沿轴向外拉出`, '#fbbf24', 13);
        updateDeckLabels();
        return;
      }

      // 5. Empty-handed: check Top Fresh Cell Feeder!
      if (dist(armX, armY, FEEDER_X, FEEDER_Y) <= 70) {
        const hasEmptyBay = bays.some((b) => b.state === 'empty');
        if (!hasEmptyBay) {
          host.audio.playWarning();
          host.hud.pushToast(
            '当前还没有空出的电池槽位！请先从右侧拔出红热故障电芯投入下方液氮槽！',
            'caution',
            '先拔后装'
          );
          return;
        }
        heldCell = { kind: 'fresh', temp: 24, heatRate: 0 };
        host.audio.playBolt();
        particles.burst(FEEDER_X, FEEDER_Y, 10, '#34d399', 105, 3.5, 0.5, 40);
        particles.popText(FEEDER_X, FEEDER_Y + 28, '已抓取 24°C 新电芯！', '#34d399', 13);
        updateDeckLabels();
        return;
      }

      host.audio.playWarning();
      const anyHot = bays.some((b) => b.state === 'hot');
      host.hud.pushToast(
        anyHot
          ? '请先将末端移至右侧闪烁的【红热故障电芯槽口】点击夹紧并沿槽拔出！'
          : '请移至上方发光【🔋 绿色新电芯补料台】点击抓取新电芯回装！',
        'info',
        '操作引导'
      );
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

      const aBtn = document.createElement('button');
      aBtn.type = 'button';
      aBtn.className = 'deck-ctrl-btn is-gold';
      aBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerPrimaryAction();
      });
      actionBtn = aBtn;
      deck.appendChild(aBtn);

      updateDeckLabels();
    };

    const computeObstacles = (t: number, cfg: BatteryLevel): BusbarRect[] => {
      const list = [...cfg.busbars];
      if (cfg.shutter) {
        const s = cfg.shutter;
        const wave = (Math.sin((t / s.period) * Math.PI * 2 + s.phaseOffset) + 1) * 0.5;
        shutterOpenRatio = wave;
        shutterRect = {
          x: s.x,
          y: lerp(s.yMin, s.yMax, wave),
          w: s.w,
          h: s.h,
          label: '防爆排烟闸',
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
      hasPayload: boolean,
      obstacles: BusbarRect[]
    ): { a: Vec2; b: Vec2; label: string; linkName: string }[] => {
      const hits: { a: Vec2; b: Vec2; label: string; linkName: string }[] = [];
      const tip: Vec2 = {
        x: wrist.x + Math.cos(wristAng) * (hasPayload ? CORE_LEN * 0.78 : 20),
        y: wrist.y + Math.sin(wristAng) * (hasPayload ? CORE_LEN * 0.78 : 20),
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
        const h3 = segmentRectHit(wrist.x, wrist.y, tip.x, tip.y, ob, hasPayload ? 7.5 : 5.5);
        if (h3.hit) {
          hits.push({
            a: h3.segPt,
            b: h3.rectPt,
            label: ob.label,
            linkName: hasPayload ? '夹持电芯' : '机械夹爪',
          });
        }
      }
      return hits;
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      finished = false;
      simTime = 0;
      shield = 100;
      score = 0;
      arcHits = 0;
      jamCount = 0;
      complianceAssists = 0;
      flipCount = 0;
      quenchedCount = 0;
      installedCount = 0;
      peakTempSeen = 0;

      opTargetX = 418;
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

      heldCell = null;
      extractingBayIdx = -1;
      activeInsertBayIdx = -1;
      contactForceN = 0;
      isJammed = false;
      jamAngleErrDeg = 0;
      jamMode = null;
      activeJamBay = null;
      complianceGuided = false;

      sparkTimer = 0;
      steamTimer = 0;
      arcAudioCooldown = 0;
      arcToastCooldown = 0;
      jamToastCooldown = 0;
      tempAlarmCooldown = 0;
      activeArcs = [];
      shakeMag = 0;
      particles.clear();

      bays = cfg.bays.map((b) => ({
        ...b,
        angleRad: (b.angleDeg * Math.PI) / 180,
        state: b.initialState,
        temp: b.startTemp,
        extractProgress: 0,
        insertProgress: 0,
        flashTimer: 0,
        receivingConduction: false,
      }));
      totalFaultyBays = bays.filter((b) => b.initialState === 'hot').length;

      host.hud.setObjective(cfg.objective);
      host.hud.setControlsHint(qiantangBatteryMeta.controlsHint);
      host.hud.setMetrics([
        { id: 'progress', label: '急冷 / 换新', value: `急冷0 · 换新0/${totalFaultyBays}`, ratio: 0, status: 'info' },
        { id: 'thermal', label: '最高芯温', value: '104°C / 180°C', ratio: 0.5, status: 'caution' },
        { id: 'shield', label: '800V 绝缘盾', value: '100%', ratio: 1, status: 'nominal' },
        {
          id: 'link',
          label: cfg.latencySec > 0 ? '200ms 滞后距' : '腕角 / 力控',
          value: cfg.latencySec > 0 ? '0 mm' : '0° · 刚性',
          ratio: 0,
          status: cfg.latencySec > 0 ? 'caution' : 'info',
        },
      ]);
      buildTactileDeck();

      if (cfg.latencySec > 0) {
        host.unlockCodex('qb-teleop-thermal');
        showBanner(
          '防爆隔室 200ms 遥操作已接入！',
          '青色虚线=0ms 幽灵臂 ｜ 先按温度最高槽位拔芯投液氮急冷！',
          '#38bdf8',
          2.6
        );
      } else {
        showBanner(
          `L${levelIdx + 1} ${cfg.name}`,
          '红外预警：先夹持最红热电芯沿槽拔出 → 投入下方液氮急冷槽！',
          '#f97316',
          2.4
        );
      }
    };

    const finishLevel = (won: boolean, reason: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const shieldBonus = won ? Math.round(shield * 6) : 0;
      const thermalBonus = won ? Math.max(0, Math.round((CRITICAL_TEMP - peakTempSeen) * 8)) : 0;
      const finalScore = Math.max(0, Math.round(score + shieldBonus + thermalBonus));

      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (shield >= 65 && peakTempSeen < 165) stars = 2;
        if (shield >= 84 && arcHits <= 1 && peakTempSeen < 152) stars = 3;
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
            label: '急冷 / 换新完成',
            value: `急冷 ${quenchedCount}/${totalFaultyBays} · 换新 ${installedCount}/${totalFaultyBays}`,
            status: won ? 'nominal' : 'critical',
          },
          {
            label: '峰值最高芯温',
            value: `${Math.round(peakTempSeen)}°C (临界 180°C)`,
            status: peakTempSeen < 150 ? 'nominal' : peakTempSeen < 175 ? 'caution' : 'critical',
          },
          {
            label: '800V 绝缘护盾',
            value: `${Math.round(shield)}% (${arcHits} 次碰弧)`,
            status: shield >= 80 ? 'nominal' : shield >= 50 ? 'caution' : 'critical',
          },
          {
            label: '翻肘 / 柔顺纠偏',
            value: `${flipCount} 次翻肘 · ${complianceAssists} 次柔顺 · ${jamCount} 次卡死`,
            status: 'info',
          },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['qb-ik-elbow'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
      if (arcAudioCooldown > 0) arcAudioCooldown = Math.max(0, arcAudioCooldown - dt);
      if (arcToastCooldown > 0) arcToastCooldown = Math.max(0, arcToastCooldown - dt);
      if (jamToastCooldown > 0) jamToastCooldown = Math.max(0, jamToastCooldown - dt);
      if (tempAlarmCooldown > 0) tempAlarmCooldown = Math.max(0, tempAlarmCooldown - dt);
      if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 18);

      // ---- 1. Real Battery Thermal Runaway & Inter-Cell Heat Conduction Simulation ----
      let maxTemp = 24;
      let criticalExplodedLabel = '';

      for (let i = 0; i < bays.length; i++) {
        bays[i].receivingConduction = false;
      }

      for (let i = 0; i < bays.length; i++) {
        const b = bays[i];
        if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);

        if (b.state === 'hot') {
          // Self-heating accelerates mildly as temperature rises (Arrhenius thermal runaway!)
          const arrhenius = b.temp > 130 ? 1.28 : 1.0;
          b.temp += b.heatRate * arrhenius * dt;

          // Radiate heat to adjacent bays once above 115°C!
          if (b.temp > CONDUCTION_THRESHOLD) {
            const excess = (b.temp - CONDUCTION_THRESHOLD) / 65;
            for (const ni of [i - 1, i + 1]) {
              if (ni < 0 || ni >= bays.length) continue;
              const nb = bays[ni];
              if (nb.state === 'hot' || nb.state === 'bystander' || nb.state === 'healthy') {
                nb.temp += cfg.conductionCoeff * (0.45 + excess * 1.15) * dt;
                nb.receivingConduction = true;
              }
            }
          }
        } else if (b.state === 'bystander' || b.state === 'healthy') {
          // Natural cooling back toward ambient 36°C / 26°C when no neighbor is roasting it
          const targetCool = b.state === 'healthy' ? 24 : 38;
          if (!b.receivingConduction && b.temp > targetCool) {
            b.temp = Math.max(targetCool, b.temp - 4.5 * dt);
          }
        }

        if (b.state === 'hot' || b.state === 'bystander') {
          if (b.temp > maxTemp) maxTemp = b.temp;
          if (b.temp >= CRITICAL_TEMP) criticalExplodedLabel = b.label;
        }
      }

      if (heldCell?.kind === 'hot') {
        heldCell.temp += Math.max(1.8, heldCell.heatRate * 1.1) * dt;
        if (heldCell.temp > maxTemp) maxTemp = heldCell.temp;
        if (heldCell.temp >= CRITICAL_TEMP) criticalExplodedLabel = '夹爪中的热失控电芯';
      }

      peakTempSeen = Math.max(peakTempSeen, maxTemp);

      if (criticalExplodedLabel) {
        particles.burst(armX, armY, 20, '#ef4444', 190, 5, 0.9, 60);
        finishLevel(
          false,
          `【${criticalExplodedLabel}】突破 180°C 热失控临界点触发防爆停机！请盯紧最高温红热电芯优先拔出投入液氮淬火槽，并善用 C 键柔顺防卡死挤压升温。`
        );
        return;
      }

      if (maxTemp >= 145 && tempAlarmCooldown <= 0) {
        tempAlarmCooldown = 1.15;
        host.audio.playWarning();
      }

      // Emit subtle rising heat wisps from overheating cells
      steamTimer += dt;
      if (steamTimer >= 0.14) {
        steamTimer = 0;
        for (const b of bays) {
          if (b.state === 'hot' && b.temp >= 105) {
            particles.spawn({
              x: b.mouthX + (Math.random() - 0.5) * 16,
              y: b.mouthY + (Math.random() - 0.5) * 12,
              vx: -12 + (Math.random() - 0.5) * 16,
              vy: -32 - Math.random() * 20,
              life: 0.55,
              size: b.temp > 140 ? 4.2 : 3.0,
              color: b.temp > 140 ? '#ef4444' : '#f97316',
              kind: 'dot',
              gravity: -15,
            });
          }
        }
        if (heldCell?.kind === 'hot') {
          particles.spawn({
            x: armX + Math.cos(armWristAngle) * 28,
            y: armY + Math.sin(armWristAngle) * 28,
            vx: (Math.random() - 0.5) * 20,
            vy: -38,
            life: 0.45,
            size: 3.6,
            color: '#f97316',
            kind: 'dot',
            gravity: -12,
          });
        }
      }

      // ---- 2. Operator Input & Teleoperation Latency Queue ----
      const moveSpeed = opCompliance ? 215 : 295;
      if (keys.left) opTargetX -= moveSpeed * dt;
      if (keys.right) opTargetX += moveSpeed * dt;
      if (keys.up) opTargetY -= moveSpeed * dt;
      if (keys.down) opTargetY += moveSpeed * dt;
      if (keys.rotL) {
        opWristAngle = clamp(opWristAngle - 1.6 * dt, (-62 * Math.PI) / 180, (62 * Math.PI) / 180);
      }
      if (keys.rotR) {
        opWristAngle = clamp(opWristAngle + 1.6 * dt, (-62 * Math.PI) / 180, (62 * Math.PI) / 180);
      }

      const clampedOp = clampToWorkspace(opTargetX, opTargetY);
      opTargetX = clampedOp.x;
      opTargetY = clampedOp.y;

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

      const obstacles = computeObstacles(simTime, cfg);

      const servoRate = execCompliance ? 8.6 : 13.0;
      const alpha = 1 - Math.exp(-servoRate * dt);
      let nextX = lerp(armX, execTargetX, alpha);
      let nextY = lerp(armY, execTargetY, alpha);
      let nextWrist = lerp(armWristAngle, execWristAngle, 1 - Math.exp(-14.5 * dt));

      // ---- 3. Bidirectional Peg-in-Hole Physics: (A) Swollen Hot Cell Extraction OR (B) Fresh Cell Insertion ----
      contactForceN = 0;
      isJammed = false;
      jamAngleErrDeg = 0;
      jamMode = null;
      activeJamBay = null;
      complianceGuided = false;
      activeInsertBayIdx = -1;

      const maxAngTol = execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG;
      const maxLatTol = execCompliance ? 20 : 12.5;

      // (A) EXTRACTING A LATCHED SWOLLEN HOT CELL OUT OF ITS BAY
      if (extractingBayIdx >= 0) {
        const b = bays[extractingBayIdx];
        if (!b || b.state !== 'hot') {
          extractingBayIdx = -1;
        } else {
          const ux = Math.cos(b.angleRad);
          const uy = Math.sin(b.angleRad);
          const nx = -uy;
          const ny = ux;

          // Pull coordinate measured outward along -u from bay mouth
          const relX = nextX - b.mouthX;
          const relY = nextY - b.mouthY;
          const pullDist = -(relX * ux + relY * uy); // >14 means pulling outward!
          const lateral = relX * nx + relY * ny;

          const angErrRad = angleDiff(b.angleRad, nextWrist);
          const angErrDeg = Math.abs((angErrRad * 180) / Math.PI);
          const desiredProgress = clamp((pullDist - 12) / b.depth, 0, 1);

          // Trying to pull outward beyond current seated depth
          if (desiredProgress > b.extractProgress + 0.02) {
            if (angErrDeg <= maxAngTol && Math.abs(lateral) <= maxLatTol) {
              // Smooth straight extraction!
              const step = Math.min(desiredProgress - b.extractProgress, dt * (execCompliance ? 1.55 : 1.9));
              b.extractProgress = clamp(b.extractProgress + step, 0, 1);
              contactForceN = clamp(6 + angErrDeg * 0.8, 6, 18);

              if (execCompliance && (angErrDeg > RIGID_TOL_DEG * 0.7 || Math.abs(lateral) > 7)) {
                complianceGuided = true;
                nextWrist = lerp(nextWrist, b.angleRad, clamp(dt * 9.0, 0, 1));
                opWristAngle = lerp(opWristAngle, b.angleRad, clamp(dt * 5.8, 0, 1));
              }

              // Keep wrist constrained nicely to the sliding grab tab while extracting
              const gp = getBayGrabPoint(b);
              nextX = lerp(nextX, gp.x, 0.72);
              nextY = lerp(nextY, gp.y, 0.72);

              if (b.extractProgress >= 0.92) {
                // POP! Extracted cleanly into gripper!
                const extractedTemp = b.temp;
                const extractedRate = b.heatRate;
                b.state = 'empty';
                b.extractProgress = 0;
                b.insertProgress = 0;
                b.temp = 32;
                extractingBayIdx = -1;
                heldCell = { kind: 'hot', temp: extractedTemp, heatRate: extractedRate };
                if (complianceGuided) {
                  complianceAssists++;
                  host.unlockCodex('qb-peg-in-hole');
                }
                score += 180;
                host.audio.playPluck(true);
                particles.burst(b.mouthX - ux * 36, b.mouthY - uy * 36, 12, '#fbbf24', 120, 3.6, 0.55, 35);
                particles.popText(b.mouthX - 28, b.mouthY - 26, '热芯已拔出！速投液氮槽！', '#38bdf8', 14);
                showBanner(
                  `已安全拔出 ${b.id}槽热芯（${Math.round(extractedTemp)}°C）！`,
                  '绕开 800V 母排，立即移至下方【❄️ 液氮急冷槽】按左键/Space 投入急冷！',
                  '#f97316',
                  1.9
                );
                updateDeckLabels();
              }
            } else {
              // REAL SWOLLEN-CELL EXTRACTION JAMMING -> shear compression accelerates temperature spike!!
              isJammed = true;
              jamMode = 'extract';
              activeJamBay = b;
              jamAngleErrDeg = ((nextWrist - b.angleRad) * 180) / Math.PI;
              const pullExcess = Math.max(4, (desiredProgress - b.extractProgress) * b.depth);
              contactForceN = clamp(32 + pullExcess * 1.9 + angErrDeg * 1.5, 32, 98);

              // Constrain wrist right at jammed grab tab so player feels the physical snag!
              const gp = getBayGrabPoint(b);
              nextX = lerp(gp.x, nextX, 0.14);
              nextY = lerp(gp.y, nextY, 0.14);

              // Squeezing a swollen Li-ion cell heats it rapidly!!
              b.temp += 10.5 * dt;
              shakeMag = Math.max(shakeMag, 2.8);

              if (jamToastCooldown <= 0) {
                jamCount++;
                jamToastCooldown = 1.6;
                host.audio.playWarning();
                const hint = jamAngleErrDeg > 0 ? '按 Q / 滚轮向上 逆时针调腕角' : '按 E / 滚轮向下 顺时针调腕角';
                host.hud.pushToast(
                  `🔥 鼓包热芯偏角卡死（${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°），挤压致温升飙升！${hint} 或按 C 开柔顺力控！`,
                  'critical',
                  '拔芯楔紧卡死'
                );
                host.unlockCodex('qb-peg-in-hole');
              }
            }
          } else {
            // Holding steady near grab tab (allow comfortable micro-rotation to align before pulling!)
            const gp = getBayGrabPoint(b);
            nextX = lerp(nextX, gp.x, 0.55);
            nextY = lerp(nextY, gp.y, 0.55);
          }
        }
      }

      // (B) INSERTING A FRESH GREEN CELL INTO AN EMPTY BAY
      if (heldCell?.kind === 'fresh') {
        for (let i = 0; i < bays.length; i++) {
          const b = bays[i];
          if (b.state !== 'empty') continue;

          const ux = Math.cos(b.angleRad);
          const uy = Math.sin(b.angleRad);
          const nx = -uy;
          const ny = ux;

          const tipX = nextX + Math.cos(nextWrist) * CORE_LEN;
          const tipY = nextY + Math.sin(nextWrist) * CORE_LEN;

          const relX = tipX - b.mouthX;
          const relY = tipY - b.mouthY;
          const axial = relX * ux + relY * uy;
          const lateral = relX * nx + relY * ny;

          if (axial > -24 && axial < b.depth + 32 && Math.abs(lateral) < 34) {
            activeInsertBayIdx = i;
            const angErrRad = angleDiff(b.angleRad, nextWrist);
            const angErrDeg = Math.abs((angErrRad * 180) / Math.PI);

            if (axial > 4) {
              if (angErrDeg <= maxAngTol && Math.abs(lateral) <= maxLatTol) {
                const pushRatio = clamp(axial / b.depth, 0, 1);
                b.insertProgress = Math.max(b.insertProgress * 0.94, pushRatio);

                if (execCompliance && (angErrDeg > RIGID_TOL_DEG * 0.7 || Math.abs(lateral) > 7)) {
                  complianceGuided = true;
                  nextWrist = lerp(nextWrist, b.angleRad, clamp(dt * 8.5, 0, 1));
                  opWristAngle = lerp(opWristAngle, b.angleRad, clamp(dt * 5.2, 0, 1));
                  const corrLat = -lateral * clamp(dt * 9.0, 0, 0.75);
                  nextX += nx * corrLat;
                  nextY += ny * corrLat;
                  contactForceN = clamp(6 + angErrDeg * 0.85, 6, 18);
                } else {
                  const corrLat = -lateral * clamp(dt * 6.5, 0, 0.5);
                  nextX += nx * corrLat;
                  nextY += ny * corrLat;
                  contactForceN = clamp(3.5 + angErrDeg * 0.7, 3, 12);
                }

                if (b.insertProgress >= 0.92) {
                  b.insertProgress = 1;
                  b.state = 'healthy';
                  b.temp = 24;
                  b.flashTimer = 1.5;
                  heldCell = null;
                  activeInsertBayIdx = -1;
                  installedCount++;
                  if (complianceGuided) {
                    complianceAssists++;
                    host.unlockCodex('qb-peg-in-hole');
                  }
                  const gain = 360;
                  score += gain;
                  host.audio.playBolt();
                  host.audio.playPluck(true);
                  const lockX = b.mouthX + ux * b.depth * 0.55;
                  const lockY = b.mouthY + uy * b.depth * 0.55;
                  particles.burst(lockX, lockY, 16, '#34d399', 145, 4, 0.75, 45);
                  particles.popText(lockX, lockY - 26, `新芯通电锁定! +${gain}`, '#34d399', 14);
                  updateDeckLabels();

                  // Check full mission completion (all faulty bays quenched & restored to healthy!)
                  const allRestored = bays.every((bx) => bx.state === 'healthy' || bx.state === 'bystander');
                  if (allRestored) {
                    finishLevel(
                      true,
                      `成功阻断 800V 动力电池热失控蔓延！全部 ${totalFaultyBays} 颗热芯完成液氮急冷并换装全新电芯通电复产（峰值最高芯温仅 ${Math.round(peakTempSeen)}°C）！`
                    );
                    return;
                  } else {
                    const leftHot = bays.filter((bx) => bx.state === 'hot').length;
                    showBanner(
                      `${b.id}槽已换装通电（24°C）！`,
                      leftHot > 0
                        ? `注意：仍有 ${leftHot} 颗红热电芯持续升温，请优先拔出急冷！`
                        : '全部热源已熄灭，继续从上方抓绿芯补齐剩余空槽！',
                      '#34d399',
                      1.7
                    );
                  }
                }
              } else {
                // Insertion Peg-in-Hole jamming!
                isJammed = true;
                jamMode = 'insert';
                activeJamBay = b;
                jamAngleErrDeg = ((nextWrist - b.angleRad) * 180) / Math.PI;
                const excessAxial = Math.max(0, axial - 6);
                nextX -= ux * excessAxial * 0.88;
                nextY -= uy * excessAxial * 0.88;
                contactForceN = clamp(28 + excessAxial * 2.1 + angErrDeg * 1.4, 28, 96);

                if (jamToastCooldown <= 0) {
                  jamCount++;
                  jamToastCooldown = 1.6;
                  host.audio.playWarning();
                  const hint = jamAngleErrDeg > 0 ? '按 Q / 滚轮向上 逆时针调腕角' : '按 E / 滚轮向下 顺时针调腕角';
                  host.hud.pushToast(
                    `回装楔紧卡死（偏角 ${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°）！${hint}，或按 C 开启导纳柔顺自动纠偏！`,
                    'caution',
                    '回装卡死'
                  );
                  host.unlockCodex('qb-peg-in-hole');
                }
                if (contactForceN > 74) {
                  shield = Math.max(0, shield - dt * 5);
                  shakeMag = Math.max(shakeMag, 2.2);
                }
              }
            } else {
              b.insertProgress = Math.max(0, b.insertProgress - dt * 2.2);
            }
            break;
          } else {
            b.insertProgress = Math.max(0, b.insertProgress - dt * 2.5);
          }
        }
      } else {
        for (const b of bays) {
          if (b.state === 'empty') b.insertProgress = Math.max(0, b.insertProgress - dt * 3);
        }
      }

      const clampedArm = clampToWorkspace(nextX, nextY);
      armX = clampedArm.x;
      armY = clampedArm.y;
      armWristAngle = nextWrist;

      // Solve physical IK and animate elbow smoothly
      const targetIk = solveTwoBoneIK(BASE_X, BASE_Y, armX, armY, L1, L2, execBendDir);
      const elbowLerp = 1 - Math.exp(-15 * dt);
      armElbow.x = lerp(armElbow.x, targetIk.knee.x, elbowLerp);
      armElbow.y = lerp(armElbow.y, targetIk.knee.y, elbowLerp);

      // ---- 4. Whole-Link Solid Collision against 800V HV Busbars & Sliding Blast Shutter ----
      const hits = checkArmObstacles(
        armElbow,
        { x: armX, y: armY },
        armWristAngle,
        heldCell !== null,
        obstacles
      );
      activeArcs = hits.map((h) => ({ a: h.a, b: h.b, label: h.label }));

      if (hits.length > 0) {
        const damageRate = 21 + hits.length * 7;
        shield = Math.max(0, shield - damageRate * dt);
        shakeMag = Math.max(shakeMag, 6.2);
        sparkTimer += dt;
        if (sparkTimer >= 0.06) {
          sparkTimer = 0;
          const h0 = hits[0];
          particles.burst(h0.a.x, h0.a.y, 6, '#fb923c', 135, 3, 0.36, 90);
          particles.burst(h0.a.x, h0.a.y, 4, '#38bdf8', 110, 2.5, 0.28, 60);
        }
        if (arcAudioCooldown <= 0) {
          arcHits++;
          arcAudioCooldown = 0.42;
          host.audio.playCritical();
        }
        if (arcToastCooldown <= 0) {
          arcToastCooldown = 2.0;
          const first = hits[0];
          const advice = first.label.includes('闸')
            ? '等待防爆排烟闸门错开通道再穿行！'
            : '立即按 F（或右键）翻转上/下肘构型绕开 800V 汇流排！';
          host.hud.pushToast(
            `⚡ ${first.linkName}触碰【${first.label}】引发 800V 短路电弧！${advice}`,
            'critical',
            '800V 碰弧警报'
          );
          host.unlockCodex('qb-ik-elbow');
        }
      }

      if (shield <= 0) {
        finishLevel(
          false,
          '机械臂绝缘护盾被 800V 汇流排短路电弧击穿！请提前按 F 翻转上/下肘构型绕过橘红高压母排。'
        );
        return;
      }

      particles.update(dt);

      // ---- 5. Live HUD Telemetry Updates ----
      const wristDeg = Math.round((armWristAngle * 180) / Math.PI);
      const shieldStatus: MetricStatus = shield >= 75 ? 'nominal' : shield >= 40 ? 'caution' : 'critical';
      const thermalStatus: MetricStatus =
        maxTemp >= 145 ? 'critical' : maxTemp >= 110 ? 'caution' : 'nominal';
      const totalStepsDone = quenchedCount + installedCount;

      host.hud.updateMetric('progress', {
        value: `急冷${quenchedCount} · 换新${installedCount}/${totalFaultyBays}`,
        ratio: totalStepsDone / (totalFaultyBays * 2),
        status: totalStepsDone > 0 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('thermal', {
        value: maxTemp <= 42 ? `${Math.round(maxTemp)}°C 安全` : `${Math.round(maxTemp)}°C / 180°C`,
        ratio: clamp((maxTemp - 24) / (CRITICAL_TEMP - 24), 0, 1),
        status: thermalStatus,
      });
      host.hud.updateMetric('shield', {
        value: `${Math.round(shield)}%`,
        ratio: shield / 100,
        status: shieldStatus,
      });

      if (cfg.latencySec > 0) {
        const lagPx = Math.round(dist(opTargetX, opTargetY, armX, armY));
        host.hud.updateMetric('link', {
          label: '200ms 滞后距',
          value: `${lagPx} mm`,
          ratio: clamp(lagPx / 150, 0, 1),
          status: lagPx > 85 ? 'critical' : lagPx > 36 ? 'caution' : 'nominal',
        });
      } else {
        host.hud.updateMetric('link', {
          label: isJammed ? '剪切卡死力' : '腕角 / 力控',
          value: isJammed
            ? `${Math.round(contactForceN)} N 卡死!`
            : `${wristDeg > 0 ? '+' : ''}${wristDeg}° · ${execCompliance ? '柔顺RCC' : '刚性'}`,
          ratio: isJammed ? clamp(contactForceN / 96, 0, 1) : clamp((wristDeg + 62) / 124, 0, 1),
          status: isJammed ? 'critical' : execCompliance ? 'nominal' : 'info',
        });
      }
    };

    const drawArmSkeleton = (
      ctx: CanvasRenderingContext2D,
      elbow: Vec2,
      wrist: Vec2,
      wristAng: number,
      payload: HeldCell | null,
      isGhost: boolean,
      ghostColliding: boolean,
      complianceOn: boolean
    ) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (isGhost) {
        ctx.setLineDash([7, 5]);
        const ghostColor = ghostColliding ? 'rgba(251, 113, 133, 0.88)' : 'rgba(56, 217, 255, 0.74)';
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

        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(wrist.x, wrist.y);
        ctx.lineTo(
          wrist.x + Math.cos(wristAng) * (payload ? CORE_LEN : 28),
          wrist.y + Math.sin(wristAng) * (payload ? CORE_LEN : 28)
        );
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = ghostColliding ? '#fda4af' : '#7dd3fc';
        ctx.fillText(ghostColliding ? '预测路径撞 800V!' : '0ms 预测幽灵臂', wrist.x - 42, wrist.y - 18);
        ctx.restore();
        return;
      }

      // ---- PHYSICAL 6-DOF INDUSTRIAL DISASSEMBLY ROBOTIC ARM ----
      ctx.strokeStyle = 'rgba(2, 6, 15, 0.55)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y + 5);
      ctx.lineTo(elbow.x, elbow.y + 5);
      ctx.stroke();

      // Upper Arm heavy carbon-titanium beam
      ctx.strokeStyle = '#1e2c40';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      ctx.strokeStyle = '#475f7e';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      ctx.strokeStyle = activeArcs.length > 0 ? '#fb7185' : '#f97316';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(BASE_X, BASE_Y);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.stroke();

      // Forearm precision servo beam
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
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(BASE_X, BASE_Y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(BASE_X, BASE_Y, 7, 0, Math.PI * 2);
      ctx.fill();

      // Elbow actuator drum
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

      // ---- 6-Axis F/T Sensor Collar + Gripper + Held Battery Cell ----
      ctx.save();
      ctx.translate(wrist.x, wrist.y);
      ctx.rotate(wristAng);

      if (complianceOn) {
        drawAdditiveGlow(ctx, 8, 0, 32, '52, 211, 153', 0.46);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (const side of [-1, 1]) {
          ctx.moveTo(-4, side * 13);
          ctx.lineTo(1, side * 17);
          ctx.lineTo(6, side * 12);
          ctx.lineTo(11, side * 17);
          ctx.lineTo(15, side * 13);
        }
        ctx.stroke();
      }

      ctx.fillStyle = '#0f1c2e';
      ctx.strokeStyle = isJammed ? '#fb7185' : complianceOn ? '#34d399' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-10, -11, 20, 22, 6);
      ctx.fill();
      ctx.stroke();

      const clampedClosed = payload !== null || extractingBayIdx >= 0;
      const jawSpread = clampedClosed ? CORE_HALF_W + 2.4 : 15;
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

      if (payload) {
        const isHot = payload.kind === 'hot';
        const grad = ctx.createLinearGradient(6, -CORE_HALF_W, 6, CORE_HALF_W);
        if (isHot) {
          grad.addColorStop(0, '#fecaca');
          grad.addColorStop(0.5, '#ef4444');
          grad.addColorStop(1, '#7f1d1d');
          drawAdditiveGlow(ctx, CORE_LEN * 0.5, 0, 32, '239, 68, 68', 0.55);
        } else {
          grad.addColorStop(0, '#bbf7d0');
          grad.addColorStop(0.5, '#10b981');
          grad.addColorStop(1, '#064e3b');
        }
        ctx.fillStyle = grad;
        ctx.strokeStyle = isJammed ? '#fb7185' : isHot ? '#fbbf24' : complianceGuided ? '#6ee7b7' : '#34d399';
        ctx.lineWidth = isJammed ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.moveTo(8, -CORE_HALF_W);
        ctx.lineTo(CORE_LEN - 8, -CORE_HALF_W);
        ctx.lineTo(CORE_LEN, -CORE_HALF_W + 4);
        ctx.lineTo(CORE_LEN, CORE_HALF_W - 4);
        ctx.lineTo(CORE_LEN - 8, CORE_HALF_W);
        ctx.lineTo(8, CORE_HALF_W);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Battery cell metallic contact bands
        ctx.fillStyle = isHot ? '#fde047' : '#e2e8f0';
        ctx.fillRect(18, -CORE_HALF_W + 1.5, 6, CORE_HALF_W * 2 - 3);
        ctx.fillRect(34, -CORE_HALF_W + 1.5, 6, CORE_HALF_W * 2 - 3);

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
      } else if (isJammed && jamMode === 'extract') {
        // Extraction shear arrows right on the clamped jaws!
        drawAdditiveGlow(ctx, 20, 0, 26, '251, 113, 133', 0.74);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.6;
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(18, sy * 14);
          ctx.lineTo(36, sy * 22);
          ctx.stroke();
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
      drawSceneBackdrop(ctx, 'qiantang-factory', w, h, 0.24, 0.36);

      ctx.save();
      const sx = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;
      const sy = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;
      ctx.translate(viewOffX + sx, viewOffY + sy);
      ctx.scale(viewScale, viewScale);

      // ---- 1. Armored 800V Battery Disassembly Blast Bay Frame ----
      ctx.fillStyle = 'rgba(7, 13, 24, 0.80)';
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(6, 6, WORLD_W - 12, WORLD_H - 12, 16);
      ctx.fill();
      ctx.stroke();

      // Factory calibration floor grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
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

      // Left heavy robotic gantry pedestal
      ctx.fillStyle = '#141e30';
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(16, BASE_Y - 58, 100, 116, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText('钱塘电驱·6-DOF', 22, BASE_Y - 36);
      ctx.fillStyle = '#fb923c';
      ctx.fillText('800V 拆解臂', 22, BASE_Y - 21);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(execBendDir === -1 ? '构型: 上肘 ▲' : '构型: 下肘 ▼', 22, BASE_Y + 46);

      // Right 800V EV Battery Pack Chassis Housing
      ctx.fillStyle = 'rgba(15, 23, 38, 0.92)';
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(WORLD_W - 188, 20, 170, WORLD_H - 40, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fdba74';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText('800V 动力电池模组包', WORLD_W - 174, 42);

      // ---- 2. Physics X-Ray Overlay (Reachable Arc + Alternate IK Branch Preview) ----
      if (physicsOverlay) {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(BASE_X, BASE_Y, R_MAX, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();

        const altDir: 1 | -1 = execBendDir === -1 ? 1 : -1;
        const altIk = solveTwoBoneIK(BASE_X, BASE_Y, armX, armY, L1, L2, altDir);
        const curObs = computeObstacles(simTime, cfg);
        const altHits = checkArmObstacles(
          altIk.knee,
          { x: armX, y: armY },
          armWristAngle,
          heldCell !== null,
          curObs
        );
        const altSafe = altHits.length === 0;

        ctx.strokeStyle = altSafe ? 'rgba(52, 211, 153, 0.34)' : 'rgba(251, 113, 133, 0.25)';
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
          altSafe ? `按 F 切${altDir === -1 ? '上肘' : '下肘'}(安全)` : `${altDir === -1 ? '上肘' : '下肘'}(碰母排)`,
          clamp(altIk.knee.x - 44, 26, WORLD_W - 155),
          clamp(altIk.knee.y + (altDir === -1 ? -10 : 18), 24, WORLD_H - 16)
        );
        ctx.restore();
      }

      // ---- 3. Top Fresh Battery Cell Feeder (🔋 24°C 绿色新电芯补料台) ----
      const anyHotLeft = bays.some((b) => b.state === 'hot');
      const anyEmptyBay = bays.some((b) => b.state === 'empty');
      const feederWant = !heldCell && extractingBayIdx < 0 && anyEmptyBay;
      const feederNear = feederWant && dist(armX, armY, FEEDER_X, FEEDER_Y) <= 70;
      const pulse = 0.5 + 0.5 * Math.sin(simTime * 5.6);

      ctx.save();
      ctx.fillStyle = feederNear ? 'rgba(6, 64, 48, 0.92)' : 'rgba(13, 28, 42, 0.9)';
      ctx.strokeStyle = feederWant
        ? feederNear
          ? '#6ee7b7'
          : `rgba(52, 211, 153, ${0.48 + pulse * 0.45})`
        : 'rgba(100, 116, 139, 0.4)';
      ctx.lineWidth = feederNear ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.roundRect(FEEDER_X - 52, FEEDER_Y - 24, 104, 48, 10);
      ctx.fill();
      ctx.stroke();

      if (feederWant) {
        drawAdditiveGlow(ctx, FEEDER_X, FEEDER_Y, feederNear ? 42 : 26, '52, 211, 153', 0.44);
      }
      // Fresh green cell icon inside feeder
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(FEEDER_X - 22, FEEDER_Y - 9, 44, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(FEEDER_X - 9, FEEDER_Y - 8, 5, 16);
      ctx.fillRect(FEEDER_X + 6, FEEDER_Y - 8, 5, 16);

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = feederNear ? '#6ee7b7' : feederWant ? '#86efac' : '#94a3b8';
      ctx.fillText(
        feederNear ? '点击抓取绿芯!' : anyEmptyBay && !anyHotLeft ? '2. 抓绿芯回装' : '🔋 新电芯补料台',
        FEEDER_X,
        FEEDER_Y + 36
      );
      ctx.textAlign = 'left';
      ctx.restore();

      // ---- 4. Bottom LN2 Explosion-Proof Quench Tank (❄️ 液氮防爆淬火槽) ----
      const wantQuench = heldCell?.kind === 'hot';
      const quenchNear = wantQuench && dist(armX, armY, QUENCH_X, QUENCH_Y) <= 74;

      ctx.save();
      ctx.fillStyle = quenchNear ? 'rgba(8, 62, 92, 0.94)' : 'rgba(9, 28, 48, 0.92)';
      ctx.strokeStyle = wantQuench
        ? quenchNear
          ? '#7dd3fc'
          : `rgba(56, 217, 255, ${0.55 + pulse * 0.45})`
        : 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = quenchNear ? 2.8 : 2.0;
      ctx.beginPath();
      ctx.roundRect(QUENCH_X - 54, QUENCH_Y - 26, 108, 52, 10);
      ctx.fill();
      ctx.stroke();

      // Liquid nitrogen animated shimmer waves inside tank
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(QUENCH_X - 46, QUENCH_Y - 14, 92, 28);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let wx = -42; wx <= 42; wx += 14) {
        const wy = Math.sin(simTime * 5 + wx * 0.15) * 3;
        if (wx === -42) ctx.moveTo(QUENCH_X + wx, QUENCH_Y + wy);
        else ctx.lineTo(QUENCH_X + wx, QUENCH_Y + wy);
      }
      ctx.stroke();

      if (wantQuench) {
        drawAdditiveGlow(ctx, QUENCH_X, QUENCH_Y, quenchNear ? 48 : 34, '56, 217, 255', 0.58);
      }

      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = quenchNear ? '#e0f2fe' : wantQuench ? '#7dd3fc' : '#38bdf8';
      ctx.fillText(
        quenchNear ? '点击投入液氮急冷!' : wantQuench ? '▼ 速投液氮淬火槽!' : '❄️ 液氮防爆淬火槽',
        QUENCH_X,
        QUENCH_Y + 38
      );
      ctx.textAlign = 'left';
      ctx.restore();

      // ---- 5. 800V Orange High-Voltage Busbars & L2/L3 Sliding Blast Shutter ----
      const hazardPat = getHazardPattern(ctx);
      const drawBusbar = (b: BusbarRect, isShutter = false) => {
        ctx.save();
        ctx.fillStyle = isShutter ? 'rgba(251, 191, 36, 0.11)' : 'rgba(249, 115, 22, 0.14)';
        ctx.beginPath();
        ctx.roundRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12, 8);
        ctx.fill();

        ctx.fillStyle = hazardPat ?? '#2d1a10';
        ctx.strokeStyle = isShutter ? '#fbbf24' : '#f97316';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(12, 16, 26, 0.80)';
        ctx.fillRect(b.x + 5, b.y + b.h * 0.5 - 9, b.w - 10, 18);
        ctx.fillStyle = isShutter ? '#fde68a' : '#fdba74';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        if (b.w >= 54) {
          ctx.fillText(`⚡ ${b.label}`, b.x + b.w * 0.5, b.y + b.h * 0.5 + 3.5);
        } else {
          ctx.fillText('闸', b.x + b.w * 0.5, b.y + b.h * 0.5 + 3.5);
        }
        ctx.textAlign = 'left';

        if (!isShutter && Math.sin(simTime * 10 + b.y) > 0.78) {
          drawElectricArc(
            ctx,
            b.x + 12,
            b.y + b.h * 0.5,
            b.x + b.w - 12,
            b.y + b.h * 0.5,
            'rgba(251, 146, 60, 0.6)',
            5,
            4
          );
        }
        ctx.restore();
      };

      for (const b of cfg.busbars) drawBusbar(b, false);

      if (cfg.shutter && shutterRect) {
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

      // ---- 6. 800V Battery Bays with Live Infrared Thermal Heatmap & Conduction Arrows ----
      // Find hottest active bay to badge priority!
      let hottestIdx = -1;
      let hottestT = 0;
      for (let i = 0; i < bays.length; i++) {
        if (bays[i].state === 'hot' && bays[i].temp > hottestT) {
          hottestT = bays[i].temp;
          hottestIdx = i;
        }
      }

      // Draw animated thermal conduction arrows between adjacent roasting bays
      for (let i = 0; i < bays.length; i++) {
        const b = bays[i];
        if (b.state !== 'hot' || b.temp <= CONDUCTION_THRESHOLD) continue;
        for (const ni of [i - 1, i + 1]) {
          if (ni < 0 || ni >= bays.length) continue;
          const nb = bays[ni];
          if (nb.state === 'empty') continue;
          ctx.save();
          ctx.strokeStyle = `rgba(249, 115, 22, ${0.4 + pulse * 0.4})`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(b.mouthX + 26, b.mouthY);
          ctx.lineTo(nb.mouthX + 26, nb.mouthY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      for (let i = 0; i < bays.length; i++) {
        const b = bays[i];
        const ux = Math.cos(b.angleRad);
        const uy = Math.sin(b.angleRad);
        const isHot = b.state === 'hot';
        const isEmpty = b.state === 'empty';
        const isHealthy = b.state === 'healthy' || b.state === 'bystander';
        const isExtractingThis = i === extractingBayIdx;
        const isInsertingThis = i === activeInsertBayIdx;

        // Live Infrared Thermal Glow around overheating bays!
        if (isHot || (isHealthy && b.temp > 60)) {
          const heatAlpha = clamp((b.temp - 55) / 115, 0.14, 0.78);
          const rgb = b.temp >= 140 ? '239, 68, 68' : '249, 115, 22';
          drawAdditiveGlow(
            ctx,
            b.mouthX + ux * 24,
            b.mouthY + uy * 24,
            52 + (b.temp >= 140 ? pulse * 14 : 0),
            rgb,
            heatAlpha
          );
        }

        ctx.save();
        ctx.translate(b.mouthX, b.mouthY);
        ctx.rotate(b.angleRad);

        // Live Alignment Cone for Extracting Hot Cell OR Inserting Fresh Cell!
        if (isHot || isEmpty) {
          const tolRad = ((execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG) * Math.PI) / 180;
          const liveAngErr = Math.abs(angleDiff(b.angleRad, armWristAngle));
          const alignedNow = liveAngErr <= tolRad;
          const showCone =
            physicsOverlay || isExtractingThis || isInsertingThis || (isHot && i === hottestIdx);
          if (showCone) {
            const coneLen = 74;
            ctx.fillStyle =
              (isExtractingThis || isInsertingThis) && alignedNow
                ? 'rgba(52, 211, 153, 0.20)'
                : isHot
                ? 'rgba(249, 115, 22, 0.10)'
                : 'rgba(56, 217, 255, 0.10)';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-Math.cos(tolRad) * coneLen, -Math.sin(tolRad) * coneLen);
            ctx.lineTo(-Math.cos(tolRad) * coneLen, Math.sin(tolRad) * coneLen);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle =
              activeJamBay === b
                ? '#fb7185'
                : (isExtractingThis || isInsertingThis) && alignedNow
                ? '#34d399'
                : isHot
                ? 'rgba(251, 146, 60, 0.65)'
                : 'rgba(56, 217, 255, 0.55)';
            ctx.lineWidth = alignedNow && (isExtractingThis || isInsertingThis) ? 2.2 : 1.4;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(-coneLen, 0);
            ctx.lineTo(b.depth, 0);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // Aluminum Battery Bay Housing with Chamfered Mouth
        ctx.fillStyle = isHealthy
          ? 'rgba(12, 54, 46, 0.92)'
          : isHot
          ? 'rgba(58, 16, 16, 0.92)'
          : '#112036';
        ctx.strokeStyle =
          activeJamBay === b
            ? '#fb7185'
            : isHot
            ? tempToColor(b.temp)
            : isHealthy
            ? '#34d399'
            : isInsertingThis
            ? '#fbbf24'
            : '#38bdf8';
        ctx.lineWidth = isExtractingThis || isInsertingThis || i === hottestIdx ? 2.5 : 1.8;

        ctx.beginPath();
        ctx.moveTo(-8, -21);
        ctx.lineTo(0, -14);
        ctx.lineTo(b.depth + 14, -14);
        ctx.lineTo(b.depth + 14, 14);
        ctx.lineTo(0, 14);
        ctx.lineTo(-8, 21);
        ctx.lineTo(-8, 25);
        ctx.lineTo(b.depth + 22, 25);
        ctx.lineTo(b.depth + 22, -25);
        ctx.lineTo(-8, -25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark bore interior
        ctx.fillStyle = isHealthy ? '#064e3b' : '#050b14';
        ctx.fillRect(0, -12, b.depth + 12, 24);

        // Render cell seated inside bay!
        if (isHot) {
          const slideX = -b.extractProgress * b.depth;
          const cellGrad = ctx.createLinearGradient(slideX, -CORE_HALF_W, slideX, CORE_HALF_W);
          cellGrad.addColorStop(0, '#fed7aa');
          cellGrad.addColorStop(0.5, tempToColor(b.temp));
          cellGrad.addColorStop(1, '#7f1d1d');
          ctx.fillStyle = cellGrad;
          ctx.strokeStyle = isExtractingThis ? '#fde047' : '#fb923c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(slideX - 10, -CORE_HALF_W, CORE_LEN + 10, CORE_HALF_W * 2, 4);
          ctx.fill();
          ctx.stroke();

          // Protruding grab handle tab at mouth (-14px)
          ctx.fillStyle = '#fde047';
          ctx.fillRect(slideX - 15, -6, 6, 12);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(slideX + 12, -CORE_HALF_W + 2, 5, CORE_HALF_W * 2 - 4);
          ctx.fillRect(slideX + 28, -CORE_HALF_W + 2, 5, CORE_HALF_W * 2 - 4);
        } else if (isHealthy) {
          ctx.fillStyle = b.state === 'bystander' && b.temp > 65 ? '#f59e0b' : '#10b981';
          ctx.fillRect(4, -CORE_HALF_W, CORE_LEN, CORE_HALF_W * 2);
          ctx.fillStyle = '#a7f3d0';
          ctx.fillRect(14, -CORE_HALF_W + 2, 6, CORE_HALF_W * 2 - 4);
          ctx.fillRect(32, -CORE_HALF_W + 2, 6, CORE_HALF_W * 2 - 4);
          if (b.flashTimer > 0) {
            drawAdditiveGlow(ctx, b.depth * 0.5, 0, 38, '52, 211, 153', 0.55);
          }
        } else if (isEmpty && b.insertProgress > 0.02) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.36)';
          ctx.fillRect(0, -11, b.depth * b.insertProgress, 22);
        }

        ctx.restore();

        // Upright thermal readout & action badge beside each bay
        const lx = clamp(b.mouthX + ux * (b.depth + 28), 634, WORLD_W - 114);
        const ly = clamp(b.mouthY + uy * (b.depth + 28), 58, WORLD_H - 26);
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", monospace';
        if (isHot) {
          ctx.fillStyle = tempToColor(b.temp);
          ctx.fillText(`🔥 ${Math.round(b.temp)}°C`, lx, ly);
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = i === hottestIdx ? '#fde047' : '#cbd5e1';
          ctx.fillText(
            i === hottestIdx ? `优先拔出 ${b.angleDeg > 0 ? '+' : ''}${b.angleDeg}°` : `${b.label}`,
            lx,
            ly + 14
          );
        } else if (isEmpty) {
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(`空槽 待装绿芯`, lx, ly);
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`目标角 ${b.angleDeg > 0 ? '+' : ''}${b.angleDeg}°`, lx, ly + 14);
        } else if (b.state === 'bystander') {
          ctx.fillStyle = b.receivingConduction ? '#fbbf24' : '#34d399';
          ctx.fillText(`${Math.round(b.temp)}°C 邻芯`, lx, ly);
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = b.receivingConduction ? '#fdba74' : '#6ee7b7';
          ctx.fillText(b.receivingConduction ? '正受热蔓延!' : '正常待机', lx, ly + 14);
        } else {
          ctx.fillStyle = '#34d399';
          ctx.fillText(`✓ ${b.id}槽通电`, lx, ly);
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#6ee7b7';
          ctx.fillText('24°C 健康', lx, ly + 14);
        }
        ctx.restore();

        // Hover prompt right at grab handle when empty-handed and close to a hot bay!
        if (isHot && !heldCell && extractingBayIdx < 0) {
          const gp = getBayGrabPoint(b);
          const near = dist(armX, armY, gp.x, gp.y) <= 52;
          if (near) {
            ctx.save();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(gp.x, gp.y, 16 + pulse * 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.beginPath();
            ctx.roundRect(gp.x - 62, gp.y - 36, 124, 21, 5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.font = '700 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText('左键/Space 夹紧拔出', gp.x, gp.y - 22);
            ctx.textAlign = 'left';
            ctx.restore();
          }
        }
      }

      // ---- 7. L3 Cyan 0ms Predictive Ghost Arm ----
      if (cfg.latencySec > 0) {
        const ghostIk = solveTwoBoneIK(BASE_X, BASE_Y, opTargetX, opTargetY, L1, L2, opBendDir);
        const curObs = computeObstacles(simTime, cfg);
        const ghostHits = checkArmObstacles(
          ghostIk.knee,
          { x: opTargetX, y: opTargetY },
          opWristAngle,
          heldCell !== null,
          curObs
        );
        drawArmSkeleton(
          ctx,
          ghostIk.knee,
          { x: opTargetX, y: opTargetY },
          opWristAngle,
          heldCell,
          true,
          ghostHits.length > 0,
          opCompliance
        );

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

      // ---- 8. Physical 6-DOF Carbon Manipulator ----
      drawArmSkeleton(
        ctx,
        armElbow,
        { x: armX, y: armY },
        armWristAngle,
        heldCell,
        false,
        false,
        execCompliance
      );

      // ---- 9. Active 800V Collision Arcs ----
      for (const arc of activeArcs) {
        drawAdditiveGlow(ctx, arc.a.x, arc.a.y, 34, '249, 115, 22', 0.85);
        drawElectricArc(ctx, arc.a.x, arc.a.y, arc.b.x, arc.b.y, '#fef08a', 7, 9);
        drawElectricArc(ctx, arc.a.x, arc.a.y, arc.b.x, arc.b.y, '#fb923c', 6, 6);
      }

      // ---- 10. Live Wrist Protractor / Temperature / Alignment Pill ----
      if (heldCell || extractingBayIdx >= 0 || isJammed || pointerInVault) {
        const wDeg = Math.round((armWristAngle * 180) / Math.PI);
        const curBay =
          extractingBayIdx >= 0
            ? bays[extractingBayIdx]
            : activeInsertBayIdx >= 0
            ? bays[activeInsertBayIdx]
            : null;
        const curTol = execCompliance ? COMPLIANT_TOL_DEG : RIGID_TOL_DEG;
        const alignedReady =
          Boolean(curBay && !isJammed) &&
          Math.abs((angleDiff(curBay!.angleRad, armWristAngle) * 180) / Math.PI) <= curTol;

        let pillLabel = `腕角 ${wDeg > 0 ? '+' : ''}${wDeg}°`;
        let pillBg = 'rgba(9, 18, 34, 0.86)';
        let pillBorder = 'rgba(56, 217, 255, 0.52)';
        let pillText = '#bae6fd';

        if (isJammed) {
          pillLabel =
            jamMode === 'extract'
              ? `卡死升温! 偏${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°`
              : `卡死! 偏角 ${jamAngleErrDeg > 0 ? '+' : ''}${Math.round(jamAngleErrDeg)}°`;
          pillBg = 'rgba(69, 10, 26, 0.94)';
          pillBorder = '#fb7185';
          pillText = '#fda4af';
        } else if (heldCell?.kind === 'hot') {
          pillLabel = `🔥 ${Math.round(heldCell.temp)}°C → 投液氮槽!`;
          pillBg = 'rgba(67, 20, 7, 0.92)';
          pillBorder = '#f97316';
          pillText = '#fed7aa';
        } else if (extractingBayIdx >= 0 && curBay) {
          const pct = Math.round(curBay.extractProgress * 100);
          pillLabel = alignedReady
            ? `已对准! 向外拉 ${pct}%`
            : `请对准 ${curBay.angleDeg > 0 ? '+' : ''}${curBay.angleDeg}°(现${wDeg}°)`;
          pillBg = alignedReady ? 'rgba(6, 56, 44, 0.92)' : 'rgba(58, 30, 8, 0.92)';
          pillBorder = alignedReady ? '#34d399' : '#fbbf24';
          pillText = alignedReady ? '#6ee7b7' : '#fde68a';
        } else if (complianceGuided) {
          pillLabel = `柔顺纠偏 ${wDeg > 0 ? '+' : ''}${wDeg}°`;
          pillBg = 'rgba(6, 56, 44, 0.92)';
          pillBorder = '#34d399';
          pillText = '#6ee7b7';
        } else if (alignedReady && heldCell?.kind === 'fresh') {
          pillLabel = `已对准 ${wDeg > 0 ? '+' : ''}${wDeg}° 推进!`;
          pillBg = 'rgba(6, 56, 44, 0.92)';
          pillBorder = '#34d399';
          pillText = '#6ee7b7';
        }

        const pillW = Math.max(96, pillLabel.length * 8.4 + 20);
        const pillX = clamp(armX - pillW * 0.5, 22, WORLD_W - pillW - 12);
        const pillY = clamp(armY - 40, 20, WORLD_H - 30);
        ctx.save();
        ctx.fillStyle = pillBg;
        ctx.strokeStyle = pillBorder;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = pillText;
        ctx.fillText(pillLabel, pillX + 8, pillY + 14.5);
        ctx.restore();
      }

      // ---- 11. Particles ----
      particles.draw(ctx);

      // ---- 12. Center Top Vault Status Banner ----
      if (bannerTimer > 0) {
        const fade = clamp(bannerTimer / 0.35, 0, 1);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = 'rgba(7, 15, 29, 0.92)';
        ctx.strokeStyle = bannerColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(WORLD_W * 0.5 - 236, 14, 472, 46, 10);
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

      // L3 Teleop status chip
      if (cfg.latencySec > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(12, 32, 54, 0.9)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(20, 18, 212, 26, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.fillText('📡 防爆隔室: 200ms 幽灵臂', 28, 35);
        ctx.restore();
      }

      // L2/L3 Shutter phase chip
      if (cfg.shutter) {
        ctx.save();
        ctx.fillStyle = 'rgba(30, 22, 12, 0.86)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(20, WORLD_H - 42, 212, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const phaseTxt =
          shutterOpenRatio < 0.4
            ? '防爆闸上移 · 下通道畅通'
            : shutterOpenRatio > 0.6
            ? '防爆闸下移 · 上通道畅通'
            : '防爆闸居中切换中';
        ctx.fillText(`⚡ ${phaseTxt}`, 28, WORLD_H - 26);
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
        triggerPrimaryAction();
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
        triggerPrimaryAction();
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
