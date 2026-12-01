import {
  clamp,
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
import { drawAdditiveGlow, getHazardPattern } from '../../core/materials';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { drawQuadrupedSide } from '../../core/robot-models';

interface Platform {
  x: number;
  w: number;
  y: number; // height offset from base seawall (negative = higher)
  kind: 'seawall' | 'pier' | 'ramp';
}

interface Obstacle {
  x: number;
  y: number; // relative to local platform top
  w: number;
  h: number;
  kind: 'gantry' | 'barrier';
  broken: boolean;
}

interface Beacon {
  x: number;
  y: number;
  collected: boolean;
}

interface LevelDef {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  goalDistance: number;
  baseSpeed: number;
  tideBaseSpeed: number;
  gapScale: number;
  seed: number;
}

const LEVELS: LevelDef[] = [
  {
    name: '城市阳台防波堤',
    subtitle: '教学 · QDD 蓄力起跳与 SLIP 弹性吸能',
    objective: '沿钱江新城江堤奔跑 750 m 抵达大莲花信号站，落地时按 S 触发弹性回弹加速甩开潮头！',
    codexId: 'qt-qdd-actuator',
    goalDistance: 750,
    baseSpeed: 295,
    tideBaseSpeed: 248,
    gapScale: 0.85,
    seed: 101,
  },
  {
    name: '奥体莲花江岸夜跑',
    subtitle: '标准 · 俯身钻杆与冲刺破障',
    objective: '冲刺 1050 m 穿过霓虹限高架与潮汐水幕，按住 S 俯身钻过低杆、按 D 爆冲撞碎水幕！',
    codexId: 'qt-slip-model',
    goalDistance: 1050,
    baseSpeed: 335,
    tideBaseSpeed: 292,
    gapScale: 1.0,
    seed: 207,
  },
  {
    name: '钱江一桥一线潮狂飙',
    subtitle: '硬核 · 极限防浪墩盲踩冲刺',
    objective: '在狂暴一线潮紧追下疾驰 1350 m，连续完成 SLIP 弹性回弹与极限越障冲击 3 星！',
    codexId: 'qt-rl-foothold',
    goalDistance: 1350,
    baseSpeed: 375,
    tideBaseSpeed: 336,
    gapScale: 1.15,
    seed: 319,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'qt-qdd-actuator': {
    title: '准直驱 QDD 关节电机与高反驱透明度',
    gameAction: '你通过蓄力跳跃爆发瞬间推力跃过江堤断口，并在落地瞬间靠关节柔性反驱吸收了冲击。',
    realRobotFact: '杭州新一代工业四足（如 B2/绝影 X30 级）采用低减速比行星 QDD 模组，兼具高达 300+ N·m 瞬间爆发扭矩与抗冲击反驱能力。',
    realData: '减速比 6:1–9:1 ｜ 峰值扭矩 120–360 N·m ｜ 抗跌落冲击 > 1.5 m',
    codexId: 'qt-qdd-actuator',
  },
  'qt-slip-model': {
    title: 'SLIP 弹簧倒立摆弹性储能与回弹加速',
    gameAction: '你在触地瞬间按下 S 屈膝缓冲，将下坠势能转化为弹簧储能并反弹为水平冲刺加速度。',
    realRobotFact: '仿生高速奔跑控制将机械腿建模为虚拟弹簧倒立摆(SLIP)，通过调节虚拟刚度 k 与阻尼回收 45%–62% 的触地冲击能量。',
    realData: '弹性储能回收率 45%–62% ｜ 最高奔跑速度 > 5.0 m/s',
    codexId: 'qt-slip-model',
  },
  'qt-rl-foothold': {
    title: '端到端强化学习盲踩与抗湿滑恢复',
    gameAction: '面对钱塘潮湿错落防浪墩，你高频衔接跳跃、俯冲与爆冲，像 RL 策略一样保持高速不失稳。',
    realRobotFact: '通过在 GPU 中并行训练数千只虚拟机器狗应对随机摩擦与高低台阶，真机部署时仅凭关节编码器与 IMU 即可在 5 ms 内盲踩自救。',
    realData: '200 Hz 神经策略推理 ｜ 4096 并行域随机化训练',
    codexId: 'qt-rl-foothold',
  },
};

export const qiantangParkourMeta: GameMeta = {
  id: 'qiantang-parkour',
  number: '01',
  shortTitle: '钱江潮跃',
  title: '钱江潮跃 · 四足极限跑酷',
  enTitle: 'QIANTANG TIDEBOUND',
  landmark: '钱塘江城市阳台 · 奥体大莲花',
  robotType: '工业四足机器狗',
  genre: '横版跑酷 / 弹性踩点',
  tagline: '迎着奔涌的钱塘江一线大潮，操控 QDD 四足机器狗在江堤防浪墩间蓄力飞跃、屈膝弹性回弹、爆冲破障！',
  accent: '#2dd4bf',
  controlsHint: 'Space / W 跳跃（空中再按可二段收腿跃）｜ S 俯身钻杆 & 落地前按触发 SLIP 弹性加速 ｜ D / Shift 爆冲破水幕',
  briefingSteps: [
    {
      title: 'QDD 爆发跃江墩',
      desc: '按 Space / W 控制工业四足机器狗跃过江堤断口与高台，在空中可触发一次二段收腿微跃调整落点。',
    },
    {
      title: 'SLIP 弹性吸能加速',
      desc: '在下落触地瞬间按下 S（或点击“弹性吸能”），可触发翠绿弹性回弹脉冲并积攒爆冲能量！',
    },
    {
      title: '爆冲破水幕甩开大潮',
      desc: '遇蓝色低矮限高架按住 S 俯身滑过；遇红色潮汐水幕闸按 D/Shift 消耗能量瞬间撞碎，领先潮头冲线！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['qt-qdd-actuator', 'qt-slip-model', 'qt-rl-foothold'],
};

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export const qiantangParkourGame: GameModule = {
  meta: qiantangParkourMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    // World units: 10 px = 1 meter
    const PX_PER_M = 11;
    let platforms: Platform[] = [];
    let obstacles: Obstacle[] = [];
    let beacons: Beacon[] = [];
    let goalX = 8000;

    // Dog physical state (world coordinates; ground baseline y=0, up is negative)
    let dogX = 160;
    let dogY = 0;
    let dogVx = 300;
    let dogVy = 0;
    let dogPitch = 0;
    let onGround = true;
    let airJumpsLeft = 1;
    let crouchTimer = 0;
    let stompArmTimer = 0; // pressed S right before landing!
    let dashTimer = 0;
    let boostTimer = 0;
    let hurtTimer = 0;
    let gaitPhase = 0;
    let springEnergy = 55; // 0..100
    let integrity = 100;
    let perfectLandings = 0;
    let combo = 0;
    let maxCombo = 0;
    let collectedBeacons = 0;
    let totalBeacons = 0;
    let tideX = -260;
    let shakeMag = 0;

    const keys = {
      jump: false,
      down: false,
      dash: false,
    };

    const buildCourse = (idx: number) => {
      const cfg = LEVELS[idx] ?? LEVELS[0];
      const rand = makeRng(cfg.seed);
      platforms = [];
      obstacles = [];
      beacons = [];

      goalX = cfg.goalDistance * PX_PER_M;
      let curX = -320;
      let curY = 0;

      // Safe starting boulevard
      platforms.push({ x: curX, w: 920, y: 0, kind: 'seawall' });
      curX += 920;

      while (curX < goalX + 600) {
        const gap = Math.round((85 + rand() * 88) * cfg.gapScale);
        curX += gap;
        const w = Math.round(270 + rand() * 340);
        const stepChoice = rand();
        if (stepChoice < 0.34) {
          curY = clamp(curY - (40 + Math.round(rand() * 38)), -128, 0);
        } else if (stepChoice < 0.68) {
          curY = clamp(curY + (36 + Math.round(rand() * 44)), -128, 0);
        }
        const kind: Platform['kind'] = curY < -35 ? 'pier' : 'seawall';
        platforms.push({ x: curX, w, y: curY, kind });

        // Spawn collectible beacon arc over gap or platform
        if (curX < goalX - 240 && rand() < 0.72) {
          beacons.push({
            x: curX - gap * 0.5,
            y: Math.min(curY, -25) - 68,
            collected: false,
          });
        }

        // Spawn obstacle on wider platforms
        if (w > 340 && curX < goalX - 320 && rand() < 0.66) {
          const ox = curX + 120 + rand() * (w - 220);
          if (rand() < 0.5) {
            // Overhead low neon gantry (crouch under!)
            obstacles.push({ x: ox, y: curY - 76, w: 66, h: 36, kind: 'gantry', broken: false });
            beacons.push({ x: ox + 33, y: curY - 22, collected: false });
          } else {
            // Breakable water-spray barrier (dash through or jump over!)
            obstacles.push({ x: ox, y: curY - 62, w: 30, h: 62, kind: 'barrier', broken: false });
          }
        }

        curX += w;
      }
      totalBeacons = beacons.length;
    };

    const triggerJump = () => {
      if (finished || paused) return;
      if (onGround) {
        dogVy = -590;
        onGround = false;
        airJumpsLeft = 1;
        crouchTimer = 0;
        host.audio.playServo(1.25);
        particles.burst(dogX, dogY, 8, '#2dd4bf', 110, 3.5, 0.4, 240);
      } else if (airJumpsLeft > 0) {
        airJumpsLeft--;
        dogVy = -490;
        host.audio.playServo(1.55);
        particles.spawn({
          x: dogX,
          y: dogY + 12,
          vx: 0,
          vy: 0,
          life: 0.32,
          size: 18,
          color: '#38bdf8',
          kind: 'ring',
        });
      }
    };

    const triggerStompOrCrouch = () => {
      if (finished || paused) return;
      if (!onGround) {
        stompArmTimer = 0.34;
        if (dogVy < 420) dogVy = Math.max(dogVy + 240, 380);
        host.audio.playServo(0.78);
      } else {
        crouchTimer = 0.32;
      }
    };

    const triggerDash = () => {
      if (finished || paused) return;
      if (springEnergy < 22 || dashTimer > 0) {
        host.audio.playWarning();
        return;
      }
      springEnergy = Math.max(0, springEnergy - 24);
      dashTimer = 0.42;
      dogVx = Math.max(dogVx, LEVELS[levelIdx].baseSpeed + 220);
      dogVy = Math.min(dogVy, 0) * 0.4;
      shakeMag = 6;
      host.audio.playParry(false);
      particles.burst(dogX - 18, dogY - 24, 14, '#fbbf24', 180, 4, 0.45, 60);
      host.hud.pushToast('QDD 峰值扭矩爆冲激活！可撞碎前方潮汐水幕闸！', 'nominal', '峰值扭矩输出');
    };

    const mountTactileDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();

      const mkBtn = (label: string, cls: string, onDown: () => void, onUp?: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn ${cls}`;
        b.textContent = label;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          onDown();
        });
        if (onUp) {
          b.addEventListener('pointerup', onUp);
          b.addEventListener('pointerleave', onUp);
        }
        deck.appendChild(b);
      };

      mkBtn('蓄力跃障 (Space)', '', () => triggerJump());
      mkBtn(
        '弹性下压 / 钻杆 (S)',
        '',
        () => {
          keys.down = true;
          triggerStompOrCrouch();
        },
        () => {
          keys.down = false;
        }
      );
      mkBtn('QDD 爆冲破障 (D)', 'is-gold', () => triggerDash());
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      buildCourse(levelIdx);
      particles.clear();

      finished = false;
      simTime = 0;
      dogX = 160;
      dogY = 0;
      dogVx = cfg.baseSpeed;
      dogVy = 0;
      dogPitch = 0;
      onGround = true;
      airJumpsLeft = 1;
      crouchTimer = 0;
      stompArmTimer = 0;
      dashTimer = 0;
      boostTimer = 0;
      hurtTimer = 0;
      gaitPhase = 0;
      springEnergy = 60;
      integrity = 100;
      perfectLandings = 0;
      combo = 0;
      maxCombo = 0;
      collectedBeacons = 0;
      tideX = -240;
      shakeMag = 0;

      host.hud.setMetrics([
        { id: 'dist', label: '堤岸里程', value: `0 / ${cfg.goalDistance} m`, ratio: 0, status: 'info' },
        { id: 'tide', label: '距一线潮头', value: '+36 m', ratio: 0.72, status: 'nominal' },
        { id: 'energy', label: 'SLIP 弹性储能', value: '60%', ratio: 0.6, status: 'nominal' },
        { id: 'combo', label: '弹性连击 / 完整度', value: '0x · 100%', ratio: 1, status: 'nominal' },
      ]);
      mountTactileDeck();
      host.hud.pushToast(`已切入 ${cfg.name}：善用落地前 S 弹性回弹把钱塘大潮甩在身后！`, 'info', '任务启动');
    };

    const finishRun = (won: boolean, reason: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const distM = Math.min(cfg.goalDistance, Math.round(dogX / PX_PER_M));
      const beaconRatio = totalBeacons > 0 ? collectedBeacons / totalBeacons : 1;
      const score = Math.round(
        (won ? 600 : 120) +
          distM * 0.4 +
          perfectLandings * 65 +
          maxCombo * 30 +
          collectedBeacons * 45 +
          integrity * 3
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (integrity >= 70 && (perfectLandings >= 3 || beaconRatio >= 0.45)) stars = 2;
        if (integrity >= 85 && perfectLandings >= 5 && maxCombo >= 4) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score,
        summary: reason,
        metrics: [
          { label: '冲刺里程', value: `${distM} / ${cfg.goalDistance} m` },
          { label: 'SLIP 完美弹性回弹', value: `${perfectLandings} 次 (最高 ${maxCombo} 连击)` },
          { label: '采集信标 / 机体完整', value: `${collectedBeacons}/${totalBeacons} · ${Math.round(integrity)}%` },
          { label: '耗时', value: `${simTime.toFixed(1)} s` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['qt-qdd-actuator'],
      });
    };

    const findSupportingPlatform = (x: number): Platform | null => {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (x >= p.x - 16 && x <= p.x + p.w + 16) return p;
      }
      return null;
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 18);
      hurtTimer = Math.max(0, hurtTimer - dt);
      stompArmTimer = Math.max(0, stompArmTimer - dt);
      dashTimer = Math.max(0, dashTimer - dt);
      boostTimer = Math.max(0, boostTimer - dt);
      if (keys.down && onGround) crouchTimer = 0.12;
      else crouchTimer = Math.max(0, crouchTimer - dt);

      const targetSpeed =
        cfg.baseSpeed +
        (dashTimer > 0 ? 225 : 0) +
        (boostTimer > 0 ? 115 : 0) +
        Math.min(70, combo * 10) -
        (hurtTimer > 0 ? 115 : 0);
      dogVx = lerp(dogVx, targetSpeed, dt * (dashTimer > 0 ? 10 : 4.2));
      springEnergy = clamp(springEnergy + dt * 7.5, 0, 100);

      const prevY = dogY;
      dogX += dogVx * dt;
      if (!onGround) {
        dogVy += 1460 * dt;
        dogY += dogVy * dt;
      }

      const plat = findSupportingPlatform(dogX);
      if (plat) {
        if (onGround) {
          if (dogY < plat.y - 6) {
            onGround = false;
          } else if (dogY > plat.y + 24) {
            // Side edge bump -> vault assist onto lip with minor speed drop
            dogY = plat.y;
            dogVx *= 0.84;
          } else {
            dogY = plat.y;
          }
        } else if (dogVy >= 0 && prevY <= plat.y + 22 && dogY >= plat.y) {
          // Landed!
          dogY = plat.y;
          const impactVy = dogVy;
          dogVy = 0;
          onGround = true;
          airJumpsLeft = 1;

          if (stompArmTimer > 0 && impactVy > 180) {
            // PERFECT SLIP ELASTIC ENERGY RECOVERY!
            perfectLandings++;
            combo++;
            maxCombo = Math.max(maxCombo, combo);
            boostTimer = 0.95;
            springEnergy = clamp(springEnergy + 28, 0, 100);
            stompArmTimer = 0;
            shakeMag = 5;
            host.audio.playParry(true);
            particles.burst(dogX, dogY, 12, '#34d399', 150, 4, 0.5, 180);
            particles.popText(dogX, dogY - 56, `SLIP 弹性回弹 +${combo}x!`, '#34d399', 15);
            host.hud.pushToast(
              `完美 SLIP 弹簧回弹 (${combo}连击)！冲击势能转化为前冲速度 + 28% 储能！`,
              'nominal',
              'SLIP 弹性储能'
            );
          } else {
            host.audio.playFootstep(0.65);
            particles.burst(dogX, dogY, 5, '#94a3b8', 65, 2.5, 0.3, 200);
          }
        }
      } else {
        onGround = false;
      }

      // Fell into surging Qiantang River below seawall!
      if (dogY > 145) {
        integrity = Math.max(0, integrity - 22);
        combo = 0;
        hurtTimer = 0.75;
        shakeMag = 10;
        host.audio.playCritical();
        // Respawn on nearest ahead platform
        const nextPlat = platforms.find((p) => p.x + p.w > dogX + 40) ?? platforms[0];
        dogX = Math.max(dogX + 35, nextPlat.x + 48);
        dogY = nextPlat.y - 36;
        dogVy = -180;
        dogVx = cfg.baseSpeed * 0.72;
        particles.burst(dogX, 120, 14, '#38bdf8', 170, 4.5, 0.55, 280);
        particles.popText(dogX, dogY - 50, '入潮抢救 -22%', '#fb7185', 14);
        host.hud.pushToast('四足掉入钱塘潮水，IP67 应急跃出江面但潮头已逼近！', 'critical', '落水告警');
      }

      // Check obstacles
      const isDucking = crouchTimer > 0 && onGround;
      const dogTop = dogY - (isDucking ? 32 : 58);
      const dogBottom = dogY - 4;
      for (const ob of obstacles) {
        if (ob.broken) continue;
        const hitX = dogX + 22 > ob.x && dogX - 20 < ob.x + ob.w;
        const hitY = dogBottom > ob.y && dogTop < ob.y + ob.h;
        if (hitX && hitY) {
          if (ob.kind === 'barrier' && dashTimer > 0) {
            ob.broken = true;
            combo++;
            maxCombo = Math.max(maxCombo, combo);
            shakeMag = 7;
            host.audio.playBolt();
            particles.burst(ob.x + 15, ob.y + 30, 16, '#38bdf8', 220, 4.5, 0.55, 220);
            particles.popText(ob.x + 15, ob.y - 10, '爆冲破障!', '#fbbf24', 15);
          } else if (hurtTimer <= 0) {
            ob.broken = true;
            integrity = Math.max(0, integrity - 18);
            combo = 0;
            hurtTimer = 0.7;
            dogVx *= 0.62;
            shakeMag = 9;
            host.audio.playHit(1.0);
            particles.burst(dogX + 12, dogY - 30, 12, '#fb7185', 140, 4, 0.45, 200);
            particles.popText(dogX, dogY - 64, ob.kind === 'gantry' ? '撞限高架!' : '撞水幕阻滞!', '#fb7185', 14);
          }
        }
      }

      // Check beacons
      for (const b of beacons) {
        if (b.collected) continue;
        if (Math.hypot(dogX - b.x, dogY - 26 - b.y) < 42) {
          b.collected = true;
          collectedBeacons++;
          springEnergy = clamp(springEnergy + 14, 0, 100);
          host.audio.playPluck(true);
          particles.burst(b.x, b.y, 8, '#fbbf24', 110, 3, 0.4, 40);
          particles.popText(b.x, b.y - 18, '+储能信标', '#fde68a', 12);
        }
      }

      // Qiantang Tidal Bore pursuit (elastic rubber-band so tension stays thrilling!)
      const gapBehind = dogX - tideX;
      const tideSpeed = cfg.tideBaseSpeed + (gapBehind > 560 ? 75 : gapBehind < 240 ? -15 : 0);
      tideX += tideSpeed * dt;

      // Animate gait & pitch
      gaitPhase += dt * (onGround ? dogVx * 0.045 : 7);
      const targetPitch = onGround
        ? crouchTimer > 0
          ? 0.08
          : Math.sin(gaitPhase * 2) * 0.04
        : clamp(dogVy * 0.00055, -0.34, 0.34);
      dogPitch = lerp(dogPitch, targetPitch, dt * 11);

      particles.update(dt);

      // Telemetry updates
      const distM = Math.max(0, Math.round(dogX / PX_PER_M));
      const tideGapM = Math.round((dogX - tideX) / PX_PER_M);
      const tideStatus: MetricStatus = tideGapM < 12 ? 'critical' : tideGapM < 24 ? 'caution' : 'nominal';

      host.hud.updateMetric('dist', {
        value: `${Math.min(cfg.goalDistance, distM)} / ${cfg.goalDistance} m`,
        ratio: clamp(dogX / goalX, 0, 1),
        status: 'info',
      });
      host.hud.updateMetric('tide', {
        value: `+${Math.max(0, tideGapM)} m`,
        ratio: clamp(tideGapM / 55, 0, 1),
        status: tideStatus,
      });
      host.hud.updateMetric('energy', {
        value: `${Math.round(springEnergy)}%`,
        ratio: springEnergy / 100,
        status: springEnergy >= 24 ? 'nominal' : 'caution',
      });
      host.hud.updateMetric('combo', {
        value: `${combo}x · ${Math.round(integrity)}%`,
        ratio: integrity / 100,
        status: integrity < 40 ? 'critical' : integrity < 70 ? 'caution' : 'nominal',
      });

      if (dogX >= goalX) {
        finishRun(true, `成功甩开钱塘大潮冲抵终点！触发 ${perfectLandings} 次 SLIP 弹性加速。`);
      } else if (tideX >= dogX - 24) {
        finishRun(false, '钱塘江一线大潮追上并吞没了江堤跑道！善用落地前 S 弹性加速提升巡航速度。');
      } else if (integrity <= 0) {
        finishRun(false, '多次撞障或落水导致机体防护耗尽，建议提前按 S 钻杆或按 D 爆冲破水幕。');
      }
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;

      drawSceneBackdrop(ctx, 'qiantang', w, h, 0.34, 0.38);

      const camX = dogX - w * 0.34;
      const baseScreenY = h * 0.68;
      const sx = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const sy = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(sx, sy);

      // Shimmering Qiantang river horizon below seawall
      const riverY = baseScreenY + 72;
      const riverGrad = ctx.createLinearGradient(0, riverY, 0, h);
      riverGrad.addColorStop(0, 'rgba(14, 74, 110, 0.72)');
      riverGrad.addColorStop(1, 'rgba(4, 18, 34, 0.96)');
      ctx.fillStyle = riverGrad;
      ctx.fillRect(0, riverY, w, h - riverY);

      // Animated wave lines
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.lineWidth = 1.5;
      for (let row = 0; row < 4; row++) {
        const wy = riverY + 14 + row * 24;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const offset = Math.sin((x + camX * 0.4) * 0.025 + simTime * 3 + row) * 4;
          if (x === 0) ctx.moveTo(x, wy + offset);
          else ctx.lineTo(x, wy + offset);
        }
        ctx.stroke();
      }

      // Draw seawall platforms
      const hazard = getHazardPattern(ctx);
      for (const p of platforms) {
        const px = p.x - camX;
        if (px + p.w < -60 || px > w + 60) continue;
        const py = baseScreenY + p.y;
        const ph = h - py + 30;

        ctx.fillStyle = p.kind === 'pier' ? '#132438' : '#18293d';
        ctx.fillRect(px, py, p.w, ph);

        // Architectural concrete & glowing jade seawall deck lip
        ctx.fillStyle = p.kind === 'pier' ? '#38bdf8' : '#2dd4bf';
        ctx.fillRect(px, py, p.w, 4);

        // Distance marker ticks every 150px
        ctx.strokeStyle = 'rgba(148, 214, 255, 0.14)';
        ctx.lineWidth = 1;
        for (let tx = 40; tx < p.w - 20; tx += 90) {
          ctx.beginPath();
          ctx.moveTo(px + tx, py + 8);
          ctx.lineTo(px + tx, py + 36);
          ctx.stroke();
        }

        // Front edge caution stripe
        if (hazard) {
          ctx.fillStyle = hazard;
          ctx.fillRect(px + p.w - 14, py + 4, 14, 18);
        }
      }

      // Finish line arch ("杭州奥体信号终点")
      const gx = goalX - camX;
      if (gx > -80 && gx < w + 120) {
        ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
        ctx.fillRect(gx - 8, baseScreenY - 170, 16, 170);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.strokeRect(gx - 28, baseScreenY - 196, 56, 30);
        ctx.fillStyle = '#0a1628';
        ctx.fillRect(gx - 27, baseScreenY - 195, 54, 28);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 12px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('奥体冲线', gx, baseScreenY - 176);
      }

      // Draw obstacles
      for (const ob of obstacles) {
        if (ob.broken) continue;
        const ox = ob.x - camX;
        if (ox + ob.w < -40 || ox > w + 40) continue;
        const oy = baseScreenY + ob.y;

        if (ob.kind === 'gantry') {
          // Low overhead neon gantry (duck under!)
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(ox, oy, ob.w, ob.h, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#7dd3fc';
          ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('低杆俯身', ox + ob.w * 0.5, oy + 22);
        } else {
          // Breakable glowing water-spray gate (dash through!)
          ctx.fillStyle = 'rgba(251, 113, 133, 0.26)';
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(ox, oy, ob.w, ob.h, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fecdd3';
          ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('破', ox + ob.w * 0.5, oy + ob.h * 0.5 + 4);
        }
      }

      // Draw collectible energy beacons
      for (const b of beacons) {
        if (b.collected) continue;
        const bx = b.x - camX;
        if (bx < -30 || bx > w + 30) continue;
        const by = baseScreenY + b.y + Math.sin(simTime * 5 + b.x * 0.02) * 5;
        drawAdditiveGlow(ctx, bx, by, 20, '251, 191, 36', 0.45);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(bx, by - 9);
        ctx.lineTo(bx + 9, by);
        ctx.lineTo(bx, by + 9);
        ctx.lineTo(bx - 9, by);
        ctx.closePath();
        ctx.fill();
      }

      // Draw Quadruped Robot Dog
      const dogSx = dogX - camX;
      const dogSy = baseScreenY + dogY - 40;
      const isDuck = crouchTimer > 0 && onGround;
      const stride = onGround ? clamp(dogVx * 0.072, 14, 29) : 18;
      const phases: [number, number, number, number] = onGround
        ? [gaitPhase, gaitPhase + Math.PI, gaitPhase + Math.PI, gaitPhase]
        : stompArmTimer > 0
        ? [0.4, 0.4, -0.4, -0.4]
        : [-0.8, -0.5, 0.8, 0.5];

      if (dashTimer > 0 || boostTimer > 0) {
        drawAdditiveGlow(
          ctx,
          dogSx - 10,
          dogSy + 6,
          44,
          dashTimer > 0 ? '251, 191, 36' : '45, 212, 191',
          0.55
        );
      }

      drawQuadrupedSide(ctx, {
        x: dogSx,
        y: dogSy + (isDuck ? 14 : 0),
        pitch: dogPitch,
        scale: 1.08,
        facing: 1,
        legPhases: phases,
        crouch: isDuck ? 0.72 : stompArmTimer > 0 ? 0.45 : 0.08,
        strideLen: stride,
        liftHeight: onGround ? 15 : 8,
        accent: dashTimer > 0 ? '#fbbf24' : hurtTimer > 0 ? '#fb7185' : '#2dd4bf',
        visorColor: stompArmTimer > 0 ? '#34d399' : '#fbbf24',
        showJointGlow: true,
        time: simTime,
      });

      // Physics X-Ray Overlay (V)
      if (physicsOverlay) {
        if (stompArmTimer > 0 && !onGround) {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(dogSx, dogSy + 42, 22, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        drawVectorArrow(
          ctx,
          dogSx,
          dogSy,
          dogSx + dogVx * 0.14,
          dogSy + dogVy * 0.08,
          '#2dd4bf',
          `v ${(dogVx / PX_PER_M).toFixed(1)} m/s`
        );
        if (onGround) {
          drawVectorArrow(
            ctx,
            dogSx,
            dogSy + 38,
            dogSx,
            dogSy - 16,
            '#fbbf24',
            `GRF ${Math.round(320 + dogVx * 0.6)}N`
          );
        }
      }

      // Roaring Qiantang Tidal Bore wall chasing from the left!
      const tsx = tideX - camX;
      if (tsx > -240) {
        const wallGrad = ctx.createLinearGradient(tsx - 190, 0, tsx + 24, 0);
        wallGrad.addColorStop(0, 'rgba(6, 48, 86, 0.96)');
        wallGrad.addColorStop(0.7, 'rgba(14, 116, 144, 0.88)');
        wallGrad.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
        ctx.fillStyle = wallGrad;
        ctx.beginPath();
        ctx.moveTo(Math.min(-10, tsx - 220), h);
        ctx.lineTo(Math.min(-10, tsx - 220), baseScreenY - 140);
        ctx.quadraticCurveTo(tsx - 40, baseScreenY - 165, tsx + 18, baseScreenY - 88);
        ctx.quadraticCurveTo(tsx - 6, baseScreenY - 22, tsx + 28, h);
        ctx.closePath();
        ctx.fill();

        // Foaming crest arcs
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3.2;
        for (let i = 0; i < 4; i++) {
          const cy = baseScreenY - 120 + i * 44 + Math.sin(simTime * 8 + i) * 7;
          ctx.beginPath();
          ctx.arc(tsx + 2, cy, 18 - i * 2, -Math.PI * 0.65, Math.PI * 0.45);
          ctx.stroke();
        }
      }

      // World-space particles
      ctx.save();
      ctx.translate(-camX, baseScreenY);
      particles.draw(ctx);
      ctx.restore();

      ctx.restore();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!keys.jump) {
          keys.jump = true;
          triggerJump();
        }
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!keys.down) {
          keys.down = true;
          triggerStompOrCrouch();
        }
      } else if (k === 'd' || e.key === 'Shift') {
        e.preventDefault();
        if (!keys.dash) {
          keys.dash = true;
          triggerDash();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'w' || e.key === 'ArrowUp') keys.jump = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
      if (k === 'd' || e.key === 'Shift') keys.dash = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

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
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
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
