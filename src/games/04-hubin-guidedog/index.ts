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

interface Crosswalk {
  y: number; // world Y (increases forward up the street: 0 -> goalY)
  cycleOffset: number;
  redDur: number;
  greenDur: number;
  waitedCleanly: boolean;
  violated: boolean;
  passed: boolean;
}

interface StreetFeature {
  id: number;
  y: number;
  x: number; // -180 .. +180 relative to street center
  w: number;
  h: number;
  kind: 'steps' | 'puddle' | 'cone';
  alerted: boolean;
  triggered: boolean;
}

interface MovingAgent {
  id: number;
  kind: 'tourist' | 'ebike';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  yielded: boolean;
  hitCooldown: number;
}

interface GuideLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  goalM: number;
  crosswalkCount: number;
  ebikeDensity: number;
  touristDensity: number;
  rainNight: boolean;
  seed: number;
}

const LEVELS: GuideLevel[] = [
  {
    name: '湖滨步行街 · 盲道柔顺初航',
    subtitle: '教学 · 硬质牵引杆力控与红灯坐停',
    objective: '安全引导视障市民沿湖滨步行街前行 420 m：平滑绕障控拉力 < 18N，红灯按 Space 坐停，石阶前按 E 播报！',
    codexId: 'hb-admittance-leash',
    goalM: 420,
    crosswalkCount: 2,
    ebikeDensity: 0.45,
    touristDensity: 0.75,
    rainNight: false,
    seed: 701,
  },
  {
    name: '龙翔桥路口 · 高峰电瓶车穿行',
    subtitle: '标准 · 社会力碰撞锥与护主急刹',
    objective: '穿越 560 m 龙翔桥繁华路口！读懂 V 透视中的电瓶车预测碰撞锥，遇加塞按 Shift 撑地护主拦截！',
    codexId: 'hb-social-force',
    goalM: 560,
    crosswalkCount: 3,
    ebikeDensity: 0.95,
    touristDensity: 1.0,
    rainNight: false,
    seed: 809,
  },
  {
    name: '西湖音乐喷泉 · 雨夜全能护航',
    subtitle: '硬核 · 复杂雨夜语义识别与满星安心',
    objective: '在 700 m 雨夜密集人流与连续石阶积水中零惊吓、零闯红灯护送市民抵达西湖码头，冲击 3 星！',
    codexId: 'hb-vln-semantics',
    goalM: 700,
    crosswalkCount: 4,
    ebikeDensity: 1.25,
    touristDensity: 1.25,
    rainNight: true,
    seed: 919,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'hb-admittance-leash': {
    title: '导盲硬质牵引杆“导纳柔顺力控”',
    gameAction: '你通过平滑弧线变道与提前减速，把导盲杆拉力稳稳控制在 4–12 N 舒适区，让市民零惊吓前行。',
    realRobotFact: '杭州/浙大研发的智能四足导盲犬通过硬质六维力传感杆与人耦合并运行导纳算法 M·a + B·v = F，兼顾清晰方向指引与防急拽安全。',
    realData: '舒适牵引力 4–12 N ｜ 冲击安全阈值 < 18 N ｜ 采样 500 Hz',
    codexId: 'hb-admittance-leash',
  },
  'hb-vln-semantics': {
    title: 'VLN 视觉语言街景语义导航（盲道/红绿灯/台阶）',
    gameAction: '你依循黄色盲道居中前行，红灯斑马线前果断坐停护主，并在台阶积水前提前发送语音与触觉提示。',
    realRobotFact: '城市无障碍导盲机器人结合视觉语言模型(VLN)与语义分割，实时解析红绿灯倒计时、盲道走向及台阶高差并多模态提示用户。',
    realData: '盲道居中精度 ±8 cm ｜ 交通信号/台阶识别率 > 98%',
    codexId: 'hb-vln-semantics',
  },
  'hb-social-force': {
    title: '社会力动态人流与杭州电瓶车轨迹预测',
    gameAction: '你借助 1.5 秒速度碰撞预测锥提前绕开来往游客与电瓶车，并在突发横穿时启动四足撑地拦截。',
    realRobotFact: '复杂商圈导航运用社会力模型(SFM)与速度障碍锥预测动态交通参与者未来 1.5 秒轨迹，实时生成无碰且高舒适度的平滑轨迹。',
    realData: '轨迹前瞻 1.5 s ｜ 动态人群避障重规划 < 20 ms',
    codexId: 'hb-social-force',
  },
};

export const hubinGuidedogMeta: GameMeta = {
  id: 'hubin-guidedog',
  number: '04',
  shortTitle: '湖滨领航',
  title: '湖滨领航 · AI 四足导盲犬',
  enTitle: 'HUBIN AI GUIDE DOG',
  landmark: '杭州湖滨步行街 · 龙翔桥 · 西湖畔',
  robotType: '力反馈 AI 电子导盲四足犬',
  genre: '力顺应护航 / VLN 街景导航',
  tagline: '化身杭州亚残运级 AI 四足电子导盲犬！用柔顺导纳力控牵引视障市民穿行湖滨繁华街区、红灯坐停、提前语音播报台阶与避让电瓶车！',
  accent: '#a78bfa',
  controlsHint: 'A/D 平滑变道（忌急甩！）｜ W/S 调步速 ｜ Space 红灯坐停护主 ｜ E 台阶/积水语音播报 ｜ Shift 四足撑地拦截电瓶车',
  briefingSteps: [
    {
      title: '平滑绕障，守住 4–12 N 柔顺拉力',
      desc: '导盲犬通过硬质力学杆牵引身后市民：平滑弧线变道最安心；急甩方向会让牵引力突破 18 N 泛红惊扰市民！',
    },
    {
      title: '红灯坐停(Space) · 台阶播报(E)',
      desc: '遇到斑马线亮红灯时务必在黄线前按住 Space 坐停等绿灯！临近青石阶或积水前及时按 E 发送语音+震动提醒！',
    },
    {
      title: '读懂电瓶车碰撞锥，关键时刻护主(Shift)',
      desc: '开启力学透视(V)可预判行人与外卖电瓶车未来 1.5 秒轨迹！遇突发横穿加塞立刻按 Shift 四足撑地礼让拦截！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['hb-admittance-leash', 'hb-social-force', 'hb-vln-semantics'],
};

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export const hubinGuidedogGame: GameModule = {
  meta: hubinGuidedogMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    const PX_PER_M = 12;
    const STREET_W = 440;
    const HALF_W = STREET_W * 0.5;
    const LEASH_LEN = 66;

    let goalY = 420 * PX_PER_M;
    let crosswalks: Crosswalk[] = [];
    let features: StreetFeature[] = [];
    let agents: MovingAgent[] = [];
    let nextId = 1;

    // Guide Dog & Visually Impaired Citizen coupled 2-body state
    let dogX = 0;
    let dogY = 0; // increases forward (0 -> goalY)
    let dogVx = 0;
    let dogVy = 115;
    let dogGait = 0;
    let sitting = false;
    let braceTimer = 0;
    let braceCd = 0;
    let voiceRing = 0;

    let humanX = 0;
    let humanY = -LEASH_LEN;
    let humanVx = 0;
    let humanVy = 115;
    let leashForceN = 7.5; // real admittance sensor N
    let jerkAlertCooldown = 0;

    let comfort = 100; // citizen comfort/trust 0..100%
    let blindTrackSec = 0;
    let totalWalkSec = 0;
    let cleanAlerts = 0;
    let cleanLights = 0;
    let shieldsSaved = 0;
    let violations = 0;
    let score = 0;
    let shakeMag = 0;

    const keys = { left: false, right: false, up: false, down: false, sit: false };

    // Gentle sinusoidal tactile paving path along street
    const tactilePathX = (wy: number): number => Math.sin(wy * 0.0014) * 58;

    const isCrosswalkRed = (cw: Crosswalk): { red: boolean; rem: number } => {
      const period = cw.redDur + cw.greenDur;
      const t = (simTime + cw.cycleOffset) % period;
      if (t < cw.redDur) return { red: true, rem: cw.redDur - t };
      return { red: false, rem: period - t };
    };

    const buildStreet = (idx: number) => {
      const cfg = LEVELS[idx] ?? LEVELS[0];
      const rand = makeRng(cfg.seed);
      goalY = cfg.goalM * PX_PER_M;
      crosswalks = [];
      features = [];
      agents = [];

      // Place spaced Hangzhou crosswalks (Longxiangqiao / Yan'an Rd style)
      for (let i = 1; i <= cfg.crosswalkCount; i++) {
        const cy = Math.round((goalY / (cfg.crosswalkCount + 0.85)) * i);
        crosswalks.push({
          y: cy,
          cycleOffset: rand() * 8,
          redDur: 4.4,
          greenDur: 6.2,
          waitedCleanly: false,
          violated: false,
          passed: false,
        });
      }

      // Place Steps (full width stone steps requiring E alert), Puddles, and Roadwork Cones
      for (let y = 340; y < goalY - 260; y += 290) {
        if (crosswalks.some((cw) => Math.abs(cw.y - y) < 170)) continue;
        const r = rand();
        if (r < 0.36) {
          features.push({
            id: nextId++,
            y,
            x: 0,
            w: STREET_W - 24,
            h: 44,
            kind: 'steps',
            alerted: false,
            triggered: false,
          });
        } else if (r < 0.68) {
          const px = (rand() - 0.5) * 230;
          features.push({
            id: nextId++,
            y,
            x: px,
            w: 118,
            h: 58,
            kind: 'puddle',
            alerted: false,
            triggered: false,
          });
        } else {
          const cx = tactilePathX(y) + (rand() < 0.5 ? -36 : 36);
          features.push({
            id: nextId++,
            y,
            x: clamp(cx, -155, 155),
            w: 78,
            h: 42,
            kind: 'cone',
            alerted: false,
            triggered: false,
          });
        }
      }

      // Populate dynamic Tourists & Hangzhou Delivery E-Bikes along the route
      const tCount = Math.round(14 * cfg.touristDensity);
      for (let i = 0; i < tCount; i++) {
        const ay = 320 + rand() * (goalY - 480);
        const ax = (rand() - 0.5) * (STREET_W - 84);
        const dir = rand() < 0.5 ? -1 : 1;
        agents.push({
          id: nextId++,
          kind: 'tourist',
          x: ax,
          y: ay,
          vx: (rand() - 0.5) * 26,
          vy: dir * (28 + rand() * 32),
          r: 16,
          color: rand() < 0.5 ? '#38bdf8' : '#94a3b8',
          yielded: false,
          hitCooldown: 0,
        });
      }

      const ebCount = Math.round(9 * cfg.ebikeDensity);
      for (let i = 0; i < ebCount; i++) {
        const cw = crosswalks[i % crosswalks.length];
        const nearCw = i < crosswalks.length * 2 && cw;
        const ay = nearCw ? cw.y + (rand() - 0.5) * 44 : 460 + rand() * (goalY - 650);
        const crossMode = nearCw || rand() < 0.55;
        const fromLeft = rand() < 0.5;
        agents.push({
          id: nextId++,
          kind: 'ebike',
          x: crossMode ? (fromLeft ? -HALF_W + 20 : HALF_W - 20) : (fromLeft ? -145 : 145),
          y: ay,
          vx: crossMode ? (fromLeft ? 1 : -1) * (105 + rand() * 48) : 0,
          vy: crossMode ? 0 : -(125 + rand() * 55),
          r: 18,
          color: rand() < 0.5 ? '#fbbf24' : '#38bdf8', // classic yellow/blue Hangzhou delivery e-bike!
          yielded: false,
          hitCooldown: 0,
        });
      }
    };

    const triggerVoiceAlert = () => {
      if (finished || paused) return;
      voiceRing = 1.0;
      host.audio.playPluck(true);

      // Alert any upcoming steps / puddle within 240 px ahead!
      let hitAny = false;
      for (const f of features) {
        if (f.alerted || (f.kind !== 'steps' && f.kind !== 'puddle')) continue;
        const dy = f.y - dogY;
        if (dy > -25 && dy < 245) {
          f.alerted = true;
          hitAny = true;
          cleanAlerts++;
          score += 95;
          comfort = Math.min(100, comfort + 3);
          particles.popText(0, 0, f.kind === 'steps' ? '语音播报: 前方石阶 ✓' : '语音播报: 积水绕行 ✓', '#34d399', 15);
          host.hud.pushToast(
            f.kind === 'steps'
              ? '已通过语音+握柄震动提前预告石阶，视障市民稳步迈下！'
              : '已预告前方积水带，市民放心跟随绕行！',
            'nominal',
            'VLN 语音预警'
          );
        }
      }
      if (!hitAny) {
        host.hud.pushToast('已发送“前方道路通畅”语音安抚播报。', 'info', '语音交互');
      }
    };

    const triggerBraceShield = () => {
      if (finished || paused || braceCd > 0) return;
      braceTimer = 0.72;
      braceCd = 2.6;
      dogVx *= 0.2;
      dogVy = Math.min(dogVy, 18);
      host.audio.playParry(true);

      let saved = 0;
      for (const ag of agents) {
        if (ag.kind === 'ebike' && dist(ag.x, ag.y, dogX, dogY) < 145) {
          ag.yielded = true;
          ag.vx *= 0.12;
          ag.vy *= 0.12;
          saved++;
        }
      }
      if (saved > 0) {
        shieldsSaved += saved;
        score += saved * 110;
        host.hud.pushToast('四足高扭矩撑地护主拦截成功！外卖电瓶车及时刹停礼让！', 'nominal', '应急护主');
      } else {
        host.hud.pushToast('四足撑地护主姿态已开启，防范周边车辆加塞！', 'info', '撑地护主');
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const sitBtn = document.createElement('button');
      sitBtn.type = 'button';
      sitBtn.className = 'deck-ctrl-btn';
      sitBtn.textContent = '按住红灯坐停 (Space)';
      sitBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        keys.sit = true;
      });
      sitBtn.addEventListener('pointerup', () => (keys.sit = false));
      sitBtn.addEventListener('pointerleave', () => (keys.sit = false));
      deck.appendChild(sitBtn);

      const voiceBtn = document.createElement('button');
      voiceBtn.type = 'button';
      voiceBtn.className = 'deck-ctrl-btn is-gold';
      voiceBtn.textContent = '台阶/积水播报 (E)';
      voiceBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerVoiceAlert();
      });
      deck.appendChild(voiceBtn);

      const braceBtn = document.createElement('button');
      braceBtn.type = 'button';
      braceBtn.className = 'deck-ctrl-btn is-danger';
      braceBtn.textContent = '护主撑地急刹 (Shift)';
      braceBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerBraceShield();
      });
      deck.appendChild(braceBtn);
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;

      dogX = 0;
      dogY = 0;
      dogVx = 0;
      dogVy = 110;
      dogGait = 0;
      sitting = false;
      braceTimer = 0;
      braceCd = 0;
      voiceRing = 0;

      humanX = 0;
      humanY = -LEASH_LEN;
      humanVx = 0;
      humanVy = 110;
      leashForceN = 7.5;
      jerkAlertCooldown = 0;

      comfort = 100;
      blindTrackSec = 0;
      totalWalkSec = 0;
      cleanAlerts = 0;
      cleanLights = 0;
      shieldsSaved = 0;
      violations = 0;
      score = 0;
      shakeMag = 0;

      buildStreet(levelIdx);

      host.hud.setMetrics([
        { id: 'dist', label: '西湖护航进度', value: `0 / ${cfg.goalM} m`, ratio: 0, status: 'info' },
        { id: 'comfort', label: '市民安心舒适度', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'leash', label: '导盲杆传感拉力', value: '7.5 N 柔和', ratio: 0.35, status: 'nominal' },
        { id: 'vln', label: '盲道居中 / 预警', value: '0 预警 · 0 违章', status: 'info' },
      ]);
      mountDeck();
      host.hud.pushToast(`已从 ${cfg.name} 出发！平滑绕障控拉力 < 18N，红灯务必按 Space 坐停！`, 'info', '导盲启程');
    };

    const finishEscort = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const trackPct = totalWalkSec > 0.5 ? Math.round((blindTrackSec / totalWalkSec) * 100) : 100;
      const totalScore = Math.max(
        100,
        Math.round((won ? 620 : 120) + score + comfort * 5 + cleanLights * 90 + trackPct * 2 - violations * 120)
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (comfort >= 70 && violations === 0) stars = 2;
        if (comfort >= 85 && violations === 0 && cleanAlerts >= 1) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: totalScore,
        summary,
        metrics: [
          { label: '市民安心舒适度', value: `${Math.round(comfort)}%` },
          { label: '红灯礼停 / 台阶预警', value: `${cleanLights} 次 / ${cleanAlerts} 次` },
          { label: '盲道保持率 / 护主拦截', value: `${trackPct}% · ${shieldsSaved} 次` },
          { label: '闯红灯 / 碰撞违章', value: `${violations} 次` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['hb-admittance-leash'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 20);
      braceTimer = Math.max(0, braceTimer - dt);
      braceCd = Math.max(0, braceCd - dt);
      voiceRing = Math.max(0, voiceRing - dt * 2.2);
      jerkAlertCooldown = Math.max(0, jerkAlertCooldown - dt);
      particles.update(dt);

      sitting = keys.sit && braceTimer <= 0;

      // 1. Dog locomotion (smooth admittance-friendly velocity control)
      const targetLat = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * (sitting ? 0 : 195);
      const targetFwd = sitting || braceTimer > 0 ? 0 : keys.up ? 175 : keys.down ? 52 : 122;

      const prevDogVx = dogVx;
      const prevDogVy = dogVy;
      dogVx = lerp(dogVx, targetLat, clamp(dt * 7.5, 0, 1));
      dogVy = lerp(dogVy, targetFwd, clamp(dt * 6.5, 0, 1));
      dogX = clamp(dogX + dogVx * dt, -HALF_W + 26, HALF_W - 26);
      dogY += dogVy * dt;
      dogGait += dt * (Math.hypot(dogVx, dogVy) * 0.08);

      // 2. Real 2-Body Coupled Admittance Force-Leash Physics!
      const dx = dogX - humanX;
      const dy = dogY - humanY;
      const curLen = Math.max(12, Math.hypot(dx, dy));
      const nx = dx / curLen;
      const ny = dy / curLen;

      // Spring-damper force along the rigid sensorized guide harness rod
      const stretch = curLen - LEASH_LEN;
      const relVx = dogVx - humanVx;
      const relVy = dogVy - humanVy;
      const springForce = stretch * 0.65 + (relVx * nx + relVy * ny) * 0.14;
      const latAccel = Math.hypot((dogVx - prevDogVx) / Math.max(0.01, dt), (dogVy - prevDogVy) / Math.max(0.01, dt));
      const rawN = Math.abs(springForce) * 0.72 + Math.abs(dogVx - humanVx) * 0.055 + latAccel * 0.008;
      leashForceN = lerp(leashForceN, clamp(rawN + (dogVy > 20 ? 5.2 : 1.5), 1.0, 26), clamp(dt * 10, 0, 1));

      // Citizen smoothly follows the guide rod
      humanVx = lerp(humanVx, nx * Math.max(0, stretch * 5.2) + dogVx * 0.52, clamp(dt * 6.2, 0, 1));
      humanVy = lerp(humanVy, ny * Math.max(0, stretch * 5.2) + dogVy * 0.52, clamp(dt * 6.2, 0, 1));
      humanX = clamp(humanX + humanVx * dt, -HALF_W + 24, HALF_W - 24);
      humanY += humanVy * dt;
      // Keep rod physically bounded so citizen never teleports or detaches
      const newD = dist(dogX, dogY, humanX, humanY);
      if (newD > LEASH_LEN + 24) {
        const pull = (newD - (LEASH_LEN + 24)) / newD;
        humanX += (dogX - humanX) * pull;
        humanY += (dogY - humanY) * pull;
      }

      // Evaluate Admittance Leash Comfort (Jerky steering > 18 N penalizes comfort!)
      if (leashForceN > 18.2 && braceTimer <= 0) {
        comfort = Math.max(0, comfort - 9.5 * dt);
        if (jerkAlertCooldown <= 0) {
          jerkAlertCooldown = 1.4;
          host.audio.playWarning();
          host.hud.pushToast(
            `牵引杆瞬时冲击 ${leashForceN.toFixed(1)} N (>18N)！请平滑弧线变道，避免急拽惊扰视障市民！`,
            'caution',
            '导纳力控告警'
          );
        }
      } else if (leashForceN <= 12.5 && dogVy > 40) {
        comfort = Math.min(100, comfort + 1.2 * dt);
      }

      // Check Golden Tactile Paving Alignment
      if (dogVy > 35) {
        totalWalkSec += dt;
        if (Math.abs(dogX - tactilePathX(dogY)) < 36) {
          blindTrackSec += dt;
          score += 6 * dt;
        }
      }

      // 3. Evaluate Crosswalk Traffic Lights!
      for (const cw of crosswalks) {
        const st = isCrosswalkRed(cw);
        // Waiting zone cleanly before zebra stripe: [cw.y - 105 .. cw.y - 36]
        const inWaitZone = dogY >= cw.y - 115 && dogY <= cw.y - 26;
        if (inWaitZone && st.red && sitting && !cw.waitedCleanly) {
          cw.waitedCleanly = true;
          cleanLights++;
          score += 120;
          comfort = Math.min(100, comfort + 5);
          host.audio.playPluck(true);
          host.hud.pushToast('红灯在黄线前稳稳坐停护主！等待绿灯亮起安全过街！', 'nominal', '完美遵守交规');
        }
        // Entering zebra crossing during RED!
        if (!cw.violated && st.red && dogY > cw.y - 18 && dogY < cw.y + 34) {
          cw.violated = true;
          violations++;
          comfort = Math.max(0, comfort - 26);
          shakeMag = 9;
          host.audio.playCritical();
          host.hud.pushToast('危险闯红灯！市民极度受惊 (-26% 安心度)！遇红灯务必按 Space 坐停！', 'critical', '交规违章');
        }
        if (!cw.passed && dogY > cw.y + 52) {
          cw.passed = true;
        }
      }

      // 4. Evaluate Street Features (Steps, Puddles, Cones)
      for (const f of features) {
        if (f.triggered) continue;
        const hitX = Math.abs(dogX - f.x) < f.w * 0.5 + 14;
        const hitY = Math.abs(dogY - f.y) < f.h * 0.5 + 12;
        if (hitX && hitY) {
          if (f.kind === 'steps') {
            f.triggered = true;
            if (!f.alerted) {
              comfort = Math.max(0, comfort - 14);
              shakeMag = 6;
              host.audio.playWarning();
              host.hud.pushToast('未提前语音预告石阶！市民踩空踉跄 (-14%)，请提前按 E 播报！', 'caution', '漏报台阶');
            }
          } else if (f.kind === 'puddle') {
            f.triggered = true;
            if (!f.alerted) {
              comfort = Math.max(0, comfort - 12);
              host.audio.playWarning();
              host.hud.pushToast('直接踩入雨后积水带且未预告！请绕开或按 E 提前提醒！', 'caution', '涉水告警');
            }
          } else if (f.kind === 'cone') {
            f.triggered = true;
            violations++;
            comfort = Math.max(0, comfort - 18);
            shakeMag = 8;
            dogVy *= 0.25;
            host.audio.playHit(1.0);
            host.hud.pushToast('擦碰市政施工围挡 (-18%)！请提前平滑绕行！', 'critical', '障碍碰撞');
          }
        }
      }

      // 5. Update Dynamic Tourists & Hangzhou Delivery E-Bikes!
      for (const ag of agents) {
        ag.hitCooldown = Math.max(0, ag.hitCooldown - dt);
        // Only simulate agents near the active camera window for lively crossings!
        if (Math.abs(ag.y - dogY) > 540) continue;

        if (ag.yielded) {
          ag.vx = lerp(ag.vx, 0, dt * 4);
          ag.vy = lerp(ag.vy, 0, dt * 4);
        } else {
          ag.x += ag.vx * dt;
          ag.y += ag.vy * dt;
          // Wrap horizontal cross-traffic cleanly across street
          if (ag.x < -HALF_W - 24) ag.x = HALF_W + 20;
          if (ag.x > HALF_W + 24) ag.x = -HALF_W - 20;
        }

        // Collision check with Dog or Citizen
        const hitDog = dist(ag.x, ag.y, dogX, dogY) < ag.r + 16;
        const hitHuman = dist(ag.x, ag.y, humanX, humanY) < ag.r + 15;
        if ((hitDog || hitHuman) && ag.hitCooldown <= 0) {
          ag.hitCooldown = 1.6;
          if (braceTimer > 0) {
            ag.yielded = true;
            shieldsSaved++;
            score += 90;
            host.audio.playParry(true);
            host.hud.pushToast('四足护主姿态成功挡停横穿车辆，市民安然无恙！', 'nominal', '护主成功');
          } else {
            const dmg = ag.kind === 'ebike' ? 22 : 12;
            comfort = Math.max(0, comfort - dmg);
            if (ag.kind === 'ebike') violations++;
            shakeMag = ag.kind === 'ebike' ? 10 : 5;
            host.audio.playHit(ag.kind === 'ebike' ? 1.1 : 0.65);
            host.hud.pushToast(
              ag.kind === 'ebike'
                ? '被外卖电瓶车惊险擦碰 (-22%)！遇横穿请提前减速或按 Shift 护主拦截！'
                : '与湖滨游客肩部擦碰 (-12%)！请留足社会力安全间距！',
              'critical',
              '人流碰撞'
            );
          }
        }
      }

      // Telemetry updates
      const curM = Math.min(cfg.goalM, Math.max(0, Math.round(dogY / PX_PER_M)));
      const leashSt: MetricStatus = leashForceN > 18 ? 'critical' : leashForceN > 13 ? 'caution' : 'nominal';
      const comfSt: MetricStatus = comfort < 40 ? 'critical' : comfort < 70 ? 'caution' : 'nominal';

      host.hud.updateMetric('dist', {
        value: `${curM} / ${cfg.goalM} m`,
        ratio: clamp(dogY / goalY, 0, 1),
        status: 'info',
      });
      host.hud.updateMetric('comfort', {
        value: `${Math.round(comfort)}%`,
        ratio: comfort / 100,
        status: comfSt,
      });
      host.hud.updateMetric('leash', {
        value: `${leashForceN.toFixed(1)} N ${leashForceN > 18 ? '过猛!' : leashForceN <= 12.5 ? '柔和' : '偏紧'}`,
        ratio: clamp(leashForceN / 24, 0, 1),
        status: leashSt,
      });
      host.hud.updateMetric('vln', {
        value: `${cleanAlerts + cleanLights} 护航 · ${violations} 违章`,
        status: violations > 0 ? 'caution' : 'nominal',
      });

      if (dogY >= goalY) {
        finishEscort(
          true,
          `平安将视障市民护送抵达西湖音乐喷泉终点！安心度 ${Math.round(comfort)}%，红灯礼停 ${cleanLights} 次、台阶预警 ${cleanAlerts} 次！`
        );
      } else if (comfort <= 0) {
        finishEscort(false, '市民多次受惊导致信任中断！请放缓车速、平滑变道控拉力 < 18 N，并在红灯前按 Space 坐停！');
      }
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      drawSceneBackdrop(ctx, 'hubin', w, h, cfg.rainNight ? 0.36 : 0.22, 0.34);

      const streetCx = Math.round((w - 304) * 0.50);
      const dogScreenY = Math.round(h * 0.54);
      const toScreen = (wx: number, wy: number) => ({
        sx: streetCx + wx,
        sy: dogScreenY - (wy - dogY),
      });

      const sxShake = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const syShake = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(sxShake, syShake);

      // 1. Hangzhou Hubin Pedestrian Street Granite Boulevard
      const leftEdge = streetCx - HALF_W;
      ctx.fillStyle = cfg.rainNight ? '#111e2d' : '#182838';
      ctx.fillRect(leftEdge, 0, STREET_W, h);

      // Left Jiangnan arcade lantern curb & Right West Lake willow bank
      ctx.fillStyle = '#243548';
      ctx.fillRect(leftEdge - 14, 0, 14, h);
      ctx.fillRect(leftEdge + STREET_W, 0, 14, h);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftEdge, 0);
      ctx.lineTo(leftEdge, h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
      ctx.beginPath();
      ctx.moveTo(leftEdge + STREET_W, 0);
      ctx.lineTo(leftEdge + STREET_W, h);
      ctx.stroke();

      // Scrolling granite block seams
      const seamOffset = dogY % 72;
      ctx.strokeStyle = 'rgba(148, 214, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let sy = (seamOffset % 72) - 72; sy < h + 72; sy += 72) {
        ctx.beginPath();
        ctx.moveTo(leftEdge, sy);
        ctx.lineTo(leftEdge + STREET_W, sy);
        ctx.stroke();
      }

      // 2. Iconic Golden Tactile Paving (盲道) running smoothly up Hubin Street!
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.46)';
      ctx.lineWidth = 20;
      ctx.beginPath();
      for (let sy = h + 20; sy >= -20; sy -= 16) {
        const wy = dogY + (dogScreenY - sy);
        const px = streetCx + tactilePathX(wy);
        if (sy === h + 20) ctx.moveTo(px, sy);
        else ctx.lineTo(px, sy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3. Draw Crosswalks & Countdown Traffic Lights!
      for (const cw of crosswalks) {
        const p = toScreen(0, cw.y);
        if (p.sy < -120 || p.sy > h + 120) continue;
        const st = isCrosswalkRed(cw);

        // Asphalt cross-road + white zebra stripes
        ctx.fillStyle = '#0e1726';
        ctx.fillRect(leftEdge, p.sy - 36, STREET_W, 72);
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        for (let bx = leftEdge + 18; bx < leftEdge + STREET_W - 22; bx += 38) {
          ctx.fillRect(bx, p.sy - 26, 20, 52);
        }

        // Yellow tactile stop line before crosswalk
        ctx.fillStyle = st.red ? '#fb7185' : '#34d399';
        ctx.fillRect(leftEdge + 8, p.sy + 42, STREET_W - 16, 5);

        // Glowing Traffic Light Signal Pole on right curb
        const lx = leftEdge + STREET_W + 24;
        ctx.fillStyle = '#0a1424';
        ctx.strokeStyle = st.red ? '#fb7185' : '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(lx, p.sy - 32, 42, 64, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.red ? '#fb7185' : 'rgba(251,113,133,0.18)';
        ctx.beginPath();
        ctx.arc(lx + 21, p.sy - 14, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = !st.red ? '#34d399' : 'rgba(52,211,153,0.18)';
        ctx.beginPath();
        ctx.arc(lx + 21, p.sy + 12, 9, 0, Math.PI * 2);
        ctx.fill();

        // Countdown label & VLM semantic prompt
        ctx.fillStyle = st.red ? '#fecdd3' : '#a7f3d0';
        ctx.font = '800 12px "Cascadia Mono", "Microsoft YaHei UI", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(st.red ? `红灯 ${Math.ceil(st.rem)}s · 按Space坐停` : `绿灯通行 ${Math.ceil(st.rem)}s`, streetCx, p.sy - 44);
      }

      // 4. Draw Street Features (Steps, Puddles, Cones)
      for (const f of features) {
        const p = toScreen(f.x, f.y);
        if (p.sy < -80 || p.sy > h + 80) continue;

        if (f.kind === 'steps') {
          ctx.fillStyle = f.alerted ? 'rgba(52, 211, 153, 0.24)' : 'rgba(251, 191, 36, 0.24)';
          ctx.fillRect(p.sx - f.w * 0.5, p.sy - f.h * 0.5, f.w, f.h);
          ctx.strokeStyle = f.alerted ? '#34d399' : '#fbbf24';
          ctx.lineWidth = 2;
          for (let dy = -14; dy <= 14; dy += 14) {
            ctx.beginPath();
            ctx.moveTo(p.sx - f.w * 0.5, p.sy + dy);
            ctx.lineTo(p.sx + f.w * 0.5, p.sy + dy);
            ctx.stroke();
          }
          ctx.fillStyle = f.alerted ? '#86efac' : '#fde68a';
          ctx.font = '800 12px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(f.alerted ? '✓ 已语音播报西湖石阶' : '⚠ 前方青石阶 · 按 E 语音提示', p.sx, p.sy - 26);
        } else if (f.kind === 'puddle') {
          ctx.fillStyle = f.alerted ? 'rgba(45, 212, 191, 0.28)' : 'rgba(56, 189, 248, 0.34)';
          ctx.strokeStyle = f.alerted ? '#34d399' : '#7dd3fc';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(p.sx, p.sy, f.w * 0.5, f.h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#bae6fd';
          ctx.font = '700 11px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(f.alerted ? '✓ 已提示积水' : '积水 (绕/按E)', p.sx, p.sy + 4);
        } else {
          ctx.fillStyle = '#7c2d12';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.roundRect(p.sx - f.w * 0.5, p.sy - f.h * 0.5, f.w, f.h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fed7aa';
          ctx.font = '800 11px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('施工围挡', p.sx, p.sy + 4);
        }
      }

      // Goal Arch ("西湖音乐喷泉无障碍码头")
      const finP = toScreen(0, goalY);
      if (finP.sy > -60 && finP.sy < h + 60) {
        ctx.fillStyle = 'rgba(45, 212, 191, 0.25)';
        ctx.fillRect(leftEdge, finP.sy - 20, STREET_W, 40);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3;
        ctx.strokeRect(leftEdge, finP.sy - 20, STREET_W, 40);
        ctx.fillStyle = '#a7f3d0';
        ctx.font = '800 15px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★ 西湖音乐喷泉终点 · 安全抵达 ★', streetCx, finP.sy + 6);
      }

      // 5. Draw Dynamic Tourists & Hangzhou Delivery E-Bikes + 1.5s Social-Force Prediction Cones!
      for (const ag of agents) {
        const p = toScreen(ag.x, ag.y);
        if (p.sy < -90 || p.sy > h + 90) continue;

        // Social Force Velocity Prediction Cone (1.5s lookahead!) in Physics X-Ray mode
        if (physicsOverlay && !ag.yielded) {
          const predX = p.sx + ag.vx * 1.15;
          const predY = p.sy - ag.vy * 1.15;
          const ang = Math.atan2(predY - p.sy, predX - p.sx);
          const coneLen = Math.hypot(predX - p.sx, predY - p.sy);
          if (coneLen > 12) {
            ctx.fillStyle = ag.kind === 'ebike' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(56, 189, 248, 0.12)';
            ctx.strokeStyle = ag.kind === 'ebike' ? 'rgba(251, 113, 133, 0.45)' : 'rgba(56, 189, 248, 0.35)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(p.sx, p.sy);
            ctx.lineTo(p.sx + Math.cos(ang - 0.22) * coneLen, p.sy + Math.sin(ang - 0.22) * coneLen);
            ctx.lineTo(p.sx + Math.cos(ang + 0.22) * coneLen, p.sy + Math.sin(ang + 0.22) * coneLen);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }

        if (ag.kind === 'ebike') {
          ctx.save();
          ctx.translate(p.sx, p.sy);
          const ang = Math.atan2(-ag.vy, ag.vx);
          ctx.rotate(ang);
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = ag.yielded ? '#34d399' : ag.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(-20, -10, 40, 20, 7);
          ctx.fill();
          ctx.stroke();
          // Delivery box on back
          ctx.fillStyle = ag.color;
          ctx.fillRect(-16, -7, 13, 14);
          // Headlight cone
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(16, -4, 4, 8);
          ctx.restore();
          ctx.fillStyle = ag.yielded ? '#86efac' : '#fde68a';
          ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ag.yielded ? '礼让刹停' : '外卖电瓶车', p.sx, p.sy - 16);
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = ag.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, ag.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Draw Sensorized Rigid Guide Harness Rod + Visually Impaired Citizen + AI Guide Dog!
      const dp = toScreen(dogX, dogY);
      const hp = toScreen(humanX, humanY);
      const rodCol = leashForceN > 18 ? '#fb7185' : leashForceN > 13 ? '#fbbf24' : '#34d399';

      // Voice acoustic ping ring
      if (voiceRing > 0) {
        const rr = lerp(128, 22, voiceRing);
        ctx.strokeStyle = '#fbbf24';
        ctx.globalAlpha = voiceRing;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(dp.sx, dp.sy, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Brace protective shield arc
      if (braceTimer > 0) {
        drawAdditiveGlow(ctx, dp.sx, dp.sy - 16, 48, '45, 212, 191', 0.45);
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(dp.sx, dp.sy, 46, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();
      }

      // Rigid force-sensing harness rod connecting dog torso to citizen hand
      ctx.strokeStyle = rodCol;
      ctx.lineWidth = leashForceN > 18 ? 4.5 : 3.2;
      ctx.beginPath();
      ctx.moveTo(dp.sx, dp.sy + 10);
      ctx.lineTo(hp.sx - 10, hp.sy - 6);
      ctx.stroke();

      // Visually Impaired Citizen (with warm cyan jacket & white guide cane icon)
      ctx.fillStyle = '#1e3a5f';
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(hp.sx, hp.sy, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(hp.sx, hp.sy - 2, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 10.5px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('视障市民', hp.sx, hp.sy + 26);

      // AI Quadruped Electronic Guide Dog (Top-Down articulated 4-leg stride!)
      ctx.save();
      ctx.translate(dp.sx, dp.sy);
      const stride = sitting ? 0 : Math.sin(dogGait) * 6;
      ctx.fillStyle = '#cbd5e1';
      for (const [lx, ly] of [
        [-13, -10 + stride],
        [13, -10 - stride],
        [-13, 10 - stride],
        [13, 10 + stride],
      ]) {
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#132638';
      ctx.strokeStyle = sitting ? '#34d399' : '#a78bfa';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-12, -18, 24, 36, 9);
      ctx.fill();
      ctx.stroke();
      // Top stereo-vision + LiDAR dome
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, -10, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Physics X-Ray Overlay (V): Live Admittance Force Vector + Sensor Readout Pill!
      if (physicsOverlay) {
        const midX = (dp.sx + hp.sx) * 0.5;
        const midY = (dp.sy + hp.sy) * 0.5;
        drawVectorArrow(ctx, hp.sx, hp.sy, dp.sx, dp.sy, rodCol, `F=${leashForceN.toFixed(1)}N`, 2);
        void midX;
        void midY;
      }

      // Rain streaks overlay for Level 3 West Lake Rainy Night
      if (cfg.rainNight) {
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 24; i++) {
          const rx = ((i * 193 + simTime * 120) % (w - 280));
          const ry = ((i * 137 + simTime * 520) % h);
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 6, ry + 18);
        }
        ctx.stroke();
      }

      particles.draw(ctx);
      ctx.restore();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (e.code === 'Space') {
        e.preventDefault();
        keys.sit = true;
      } else if (k === 'e' && !e.repeat) {
        e.preventDefault();
        triggerVoiceAlert();
      } else if (e.key === 'Shift' && !e.repeat) {
        e.preventDefault();
        triggerBraceShield();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
      if (e.code === 'Space') keys.sit = false;
    };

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
