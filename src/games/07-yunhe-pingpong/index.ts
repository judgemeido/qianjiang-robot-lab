import {
  clamp,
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
import {
  drawActuatorDrum,
  drawHumanoidTorsoSprite,
  drawMechaLink,
} from '../../core/mecha-sprites';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { solveTwoBoneIK } from '../../core/robot-models';

type SpinKind = 'topspin' | 'flat' | 'backspin';
type PitchPreset = 'press' | 'flat' | 'lift'; // 1 = -20° (vs topspin), 2 = 0° (vs flat), 3 = +24° (vs backspin)

interface PongLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  winPoints: number;
  aiSpeed: number;
  aiSpinPool: SpinKind[];
  aiSideSpinAmp: number;
  baseBallSpeed: number;
}

const LEVELS: PongLevel[] = [
  {
    name: '拱墅初试 · 自旋倾角与 EKF 对照',
    subtitle: '教学 · 红上旋压拍(1) / 蓝下旋亮拍(3)',
    objective: '看清来球旋转环，用 1(压拍-20°)/2(平拍0°)/3(亮拍+24°) 或滚轮调腕角抵消自旋，先夺 5 分获胜！',
    codexId: 'yh-spin-pitch',
    winPoints: 5,
    aiSpeed: 1.55,
    aiSpinPool: ['flat', 'topspin', 'backspin'],
    aiSideSpinAmp: 0.45,
    baseBallSpeed: 2.25,
  },
  {
    name: '运河公开赛 · 双目 EKF 拐弯破解',
    subtitle: '标准 · 强侧旋弧圈与中路奇异区调动',
    objective: '盯紧 EKF 青色实线落点环破解强侧旋，故意瞄准对手金色【胸前中路奇异区】逼出高球并按 Space/左键暴扣，先夺 7 分！',
    codexId: 'yh-ekf-observability',
    winPoints: 7,
    aiSpeed: 1.95,
    aiSpinPool: ['topspin', 'backspin', 'topspin', 'backspin', 'flat'],
    aiSideSpinAmp: 0.95,
    baseBallSpeed: 2.52,
  },
  {
    name: '亚运玉琮决赛 · 7-DOF 巅峰对抗',
    subtitle: '硬核 · 全旋变速 + 构型奇异点绝杀',
    objective: '迎战全旋转变速冠军级人形 AI！纯手动精控拍面倾角、连续压迫对手肘部翻转奇异点，先夺 9 分登顶！',
    codexId: 'yh-singularity-tactic',
    winPoints: 9,
    aiSpeed: 2.35,
    aiSpinPool: ['topspin', 'backspin', 'topspin', 'backspin'],
    aiSideSpinAmp: 1.25,
    baseBallSpeed: 2.8,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'yh-spin-pitch': {
    title: '自旋接触力学与机械手腕“拍面倾角补偿”',
    gameAction: '你通过 1(压拍-20°)/2(平拍)/3(亮拍+24°) 精准抵消了来球上旋与下旋切向摩擦，避免高飞出界与咬合下网。',
    realRobotFact: '真实乒乓机器人若用平拍硬接 90 r/s 强上旋球会直接飞界、接强下旋会直坠下网，腕关节必须实时前馈倾角补偿。',
    realData: '上旋压拍 -20° ｜ 平击 0° ｜ 下旋亮拍 +24° ｜ 转速 80–130 r/s',
    codexId: 'yh-spin-pitch',
  },
  'yh-ekf-observability': {
    title: 'EKF 扩展卡尔曼滤波破解“旋转不可见性”',
    gameAction: '你亲眼对比了无视自旋的灰色虚线环（明显跑偏）与 EKF 估计自旋后的青色实线环，理解了高速状态估计的价值。',
    realRobotFact: '500 Hz 双目视觉先捕捉球体轨迹曲率，由扩展卡尔曼滤波器(EKF)反推不可见的角速度 ω，将落点误差从 30 cm 压到 1.8 cm。',
    realData: '500 Hz 双目追踪 ｜ EKF 自旋收敛 < 80 ms ｜ 落点精度 < 1.8 cm',
    codexId: 'yh-ekf-observability',
  },
  'yh-singularity-tactic': {
    title: '7-DOF 机械臂构型奇异点与“追身中路”战术',
    gameAction: '你把球打向对手胸前中路“正反手构型翻转奇异区”，成功拖慢对手机械臂 130 ms 并抓高球暴扣得分！',
    realRobotFact: '单主手 7 自由度人形机械臂在胸前正反手切换瞬间必须翻转肘关节构型，触发局部雅可比奇异点减速，是真实机器人对战的核心战术突破口。',
    realData: '肘部翻转额外耗时 +130 ms ｜ 7-DOF 链式暴扣球速 140 km/h',
    codexId: 'yh-singularity-tactic',
  },
};

export const yunhePingpongMeta: GameMeta = {
  id: 'yunhe-pingpong',
  number: '07',
  shortTitle: '运河乒神',
  title: '运河乒神 · AI 自旋与运动学对抗',
  enTitle: 'GRAND CANAL AI PONG LAB',
  landmark: '杭州拱墅运河 · 亚运玉琮国球馆',
  robotType: '7-DOF 双目视觉人形乒乓机',
  genre: '3D 自旋拍面控旋 / EKF 预测 / 奇异点战术',
  tagline: '驾驭 7-DOF 碳纤维机械臂在亚运玉琮馆与人形 AI 对战！读懂 EKF 自旋矢量实时调腕角防飞界/下网，专攻对手胸前中路奇异区暴扣制胜！',
  accent: '#fb923c',
  controlsHint: '鼠标控位与瞄准 ｜ 1 压拍(-20°防上旋) · 2 平拍(0°) · 3 亮拍(+24°防下旋) 或滚轮调拍面 ｜ 左键/Space 暴扣 ｜ T 开关 EKF 自动补偿对照',
  briefingSteps: [
    {
      title: '看清来球旋转，调腕角防飞界/下网！',
      desc: '红环=强上旋（不按 1 压拍会直接飞出界！）；蓝环=强下旋（不按 3 亮拍会直接下网！）；青环=平球（按 2 快攻）！也可用鼠标滚轮秒切！',
    },
    {
      title: '对比“灰虚线(无旋) vs 青实线(EKF)”',
      desc: '注意桌面双预测环：灰色虚线忽略旋转必跑偏，青色实线由 EKF 实时估算自旋锁死落点！按 T 可开关 EKF 自动拍面补偿亲身实验对比！',
    },
    {
      title: '专攻对手金色【胸前中路奇异区】暴扣！',
      desc: '把球瞄准对方胸前金色带，迫使其 7-DOF 机械臂翻转肘关节陷入 +130 ms 奇异点卡顿并回出高球，趁机按 Space/左键轰出 140 km/h 绝杀！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['yh-spin-pitch', 'yh-ekf-observability', 'yh-singularity-tactic'],
};

const PITCH_INFO: Record<PitchPreset, { key: string; deg: number; label: string; short: string; color: string; counters: SpinKind }> = {
  press: { key: '1', deg: -20, label: '1 压拍 -20° (防上旋)', short: '压拍 -20°', color: '#fb7185', counters: 'topspin' },
  flat: { key: '2', deg: 0, label: '2 平拍 0° (快攻)', short: '平拍 0°', color: '#2dd4bf', counters: 'flat' },
  lift: { key: '3', deg: 24, label: '3 亮拍 +24° (破下旋)', short: '亮拍 +24°', color: '#38bdf8', counters: 'backspin' },
};

const SPIN_META: Record<SpinKind, { label: string; color: string; rgb: string; rpm: string; tip: string }> = {
  topspin: { label: '强上旋 TOPSPIN', color: '#fb7185', rgb: '251,113,133', rpm: '+96 r/s', tip: '按 1 压拍(-20°)防飞界!' },
  flat: { label: '平击快球 FLAT', color: '#2dd4bf', rgb: '45,212,191', rpm: '12 r/s', tip: '按 2 平拍(0°)快带!' },
  backspin: { label: '强下旋 BACKSPIN', color: '#38bdf8', rgb: '56,189,248', rpm: '-88 r/s', tip: '按 3 亮拍(+24°)防下网!' },
};

interface Ball3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number; // sidespin
  spinY: number; // +topspin dives down, -backspin floats up
  spinKind: SpinKind;
  isSmash: boolean;
  isPopupHigh: boolean;
  bouncedOnNear: boolean;
  bouncedOnFar: boolean;
  lastHitter: 'player' | 'ai';
  flightAge: number;
  ekfConfidence: number; // 0..1 grows during flight!
  trail: { x: number; y: number; z: number }[];
}

export const yunhePingpongGame: GameModule = {
  meta: yunhePingpongMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    const TABLE_HALF_W = 1.0;
    const TABLE_LEN = 2.6;
    const NET_Z = 1.3;
    const GRAVITY = 4.85;

    let playerScore = 0;
    let aiScore = 0;
    let rallyCount = 0;
    let maxRally = 0;
    let perfectCompensations = 0;
    let singularityExploits = 0;
    let smashCount = 0;
    let smashEnergy = 40;
    let hitStopTimer = 0;
    let shakeMag = 0;
    let pointBanner = '';
    let pointBannerSub = '';
    let pointBannerColor = '#2dd4bf';
    let pointBannerTimer = 0;
    let serveDelayTimer = 0.9;
    let serving = true;

    // Player 7-DOF Robotic Arm & Wrist Pitch Control
    let pX = 0;
    let pY = 0.32;
    let pTargetX = 0;
    let pTargetY = 0.32;
    let pVx = 0;
    let pSwingTimer = 0;
    let pSwingCooldown = 0;
    let wristPreset: PitchPreset = 'flat';
    let ekfAutoComp = false; // Toggle with T to scientifically compare Manual vs EKF Auto-Compensation!

    // Opponent 7-DOF Humanoid Robot State (with real Crossover Singularity Stall!)
    let aiX = 0;
    let aiY = 0.34;
    let aiSwingTimer = 0;
    let aiStallTimer = 0; // >0 when hit in chest crossover singularity!
    let aiAimMissOffset = 0;

    let ball: Ball3D = {
      x: 0,
      y: 0.42,
      z: 0.18,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      spinKind: 'flat',
      isSmash: false,
      isPopupHigh: false,
      bouncedOnNear: false,
      bouncedOnFar: false,
      lastHitter: 'player',
      flightAge: 0,
      ekfConfidence: 1,
      trail: [],
    };

    const keys = { left: false, right: false, up: false, down: false };
    const presetBtns = new Map<PitchPreset, HTMLButtonElement>();
    let ekfToggleBtn: HTMLButtonElement | null = null;

    const project3D = (x: number, y: number, z: number, w: number, h: number) => {
      const centerX = Math.round((w - 304) * 0.50);
      const horizonY = Math.round(h * 0.28);
      const camY = 1.34;
      const camZ = -1.72;
      const fov = Math.min(w - 310, h * 1.15) * 0.62;
      const dz = Math.max(0.22, z - camZ);
      const scale = fov / dz;
      const sx = centerX + x * scale;
      const sy = horizonY + (camY - y) * scale * 0.78;
      return { sx, sy, scale };
    };

    const setWristPreset = (next: PitchPreset, silent = false) => {
      wristPreset = next;
      presetBtns.forEach((b, id) => b.classList.toggle('is-active', id === next));
      if (!silent) host.audio.playHover();
    };

    const toggleEkfAuto = () => {
      ekfAutoComp = !ekfAutoComp;
      host.audio.playSwitch();
      if (ekfToggleBtn) {
        ekfToggleBtn.classList.toggle('is-active', ekfAutoComp);
        ekfToggleBtn.textContent = ekfAutoComp ? 'EKF自动控腕: 开 (T)' : 'EKF自动控腕: 关 (T)';
      }
      host.hud.pushToast(
        ekfAutoComp
          ? '已开启【EKF 自旋前馈自动控腕】对照实验：AI 将依据估计的自旋 ω 自动倾转手腕防飞界/下网！'
          : '已切回【手动控腕模式】：亲自用 1/2/3 或滚轮匹配红上旋/蓝下旋，精准抵消获 +35% 暴冲加速！',
        'info',
        '控制闭环对照'
      );
    };

    const resetServe = (server: 'player' | 'ai') => {
      serving = true;
      serveDelayTimer = 0.9;
      rallyCount = 0;
      aiStallTimer = 0;
      ball = {
        x: server === 'player' ? clamp(pX, -0.55, 0.55) : clamp(aiX, -0.5, 0.5),
        y: 0.42,
        z: server === 'player' ? 0.16 : TABLE_LEN - 0.16,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinY: 0,
        spinKind: 'flat',
        isSmash: false,
        isPopupHigh: false,
        bouncedOnNear: false,
        bouncedOnFar: false,
        lastHitter: server,
        flightAge: 0,
        ekfConfidence: 0.25,
        trail: [],
      };
    };

    const launchServe = () => {
      if (!serving || finished || paused) return;
      const cfg = LEVELS[levelIdx];
      serving = false;
      const fromPlayer = ball.lastHitter === 'player';
      if (fromPlayer) {
        const outVz = cfg.baseBallSpeed * 0.94;
        const targetFarX = clamp(pX * 0.82, -0.82, 0.82);
        const flightT = (TABLE_LEN * 0.78) / outVz;
        ball.vz = outVz;
        ball.vy = 1.42;
        ball.vx = clamp((targetFarX - ball.x) / flightT, -1.6, 1.6);
        ball.spinX = clamp(pVx * 0.55, -1.4, 1.4);
        ball.spinY = wristPreset === 'press' ? 1.15 : wristPreset === 'lift' ? -0.55 : 0.2;
        ball.spinKind = wristPreset === 'press' ? 'topspin' : wristPreset === 'lift' ? 'backspin' : 'flat';
        ball.bouncedOnNear = true;
        ball.bouncedOnFar = false;
        ball.flightAge = 0;
        pSwingTimer = 0.2;
        host.audio.playPluck(true);
      } else {
        const spKind = cfg.aiSpinPool[Math.floor(Math.random() * cfg.aiSpinPool.length)];
        const outVz = -cfg.baseBallSpeed * 0.92;
        const targetNearX = (Math.random() - 0.5) * 1.25;
        const sX = (Math.random() - 0.5) * 2 * cfg.aiSideSpinAmp;
        const sY = spKind === 'topspin' ? 1.55 : spKind === 'backspin' ? -1.15 : 0.12;
        const flightT = (TABLE_LEN * 0.78) / Math.abs(outVz);
        const curveComp = sX * Math.abs(outVz) * 0.4 * flightT * 0.46;
        ball.vz = outVz;
        ball.vy = spKind === 'topspin' ? 1.72 : spKind === 'backspin' ? 1.12 : 1.44;
        ball.vx = clamp((targetNearX - ball.x) / flightT - curveComp, -1.9, 1.9);
        ball.spinX = sX;
        ball.spinY = sY;
        ball.spinKind = spKind;
        ball.bouncedOnFar = true;
        ball.bouncedOnNear = false;
        ball.flightAge = 0;
        ball.ekfConfidence = 0.2;
        aiSwingTimer = 0.22;
        host.audio.playPluck(false);
        host.hud.pushToast(`AI 发来【${SPIN_META[spKind].label}】！${SPIN_META[spKind].tip}`, 'info', '自旋解码');
      }
    };

    const triggerPlayerSmashSwing = () => {
      if (finished || paused) return;
      if (serving && ball.lastHitter === 'player') {
        launchServe();
        return;
      }
      if (pSwingCooldown > 0) return;
      pSwingTimer = 0.25;
      pSwingCooldown = 0.3;
      host.audio.playServo(1.55);
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      presetBtns.clear();
      const deck = host.hud.getTactileDeck();

      (['press', 'flat', 'lift'] as PitchPreset[]).forEach((pid) => {
        const info = PITCH_INFO[pid];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn${pid === wristPreset ? ' is-active' : ''}`;
        b.style.borderColor = info.color;
        b.textContent = info.label;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          setWristPreset(pid);
        });
        deck.appendChild(b);
        presetBtns.set(pid, b);
      });

      const ekfBtn = document.createElement('button');
      ekfBtn.type = 'button';
      ekfBtn.className = `deck-ctrl-btn${ekfAutoComp ? ' is-active' : ''}`;
      ekfBtn.textContent = ekfAutoComp ? 'EKF自动控腕: 开 (T)' : 'EKF自动控腕: 关 (T)';
      ekfBtn.addEventListener('click', () => toggleEkfAuto());
      ekfToggleBtn = ekfBtn;
      deck.appendChild(ekfBtn);

      const smashBtn = document.createElement('button');
      smashBtn.type = 'button';
      smashBtn.className = 'deck-ctrl-btn is-gold';
      smashBtn.textContent = '链式暴扣 / 发球 (Space)';
      smashBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerPlayerSmashSwing();
      });
      deck.appendChild(smashBtn);
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;
      playerScore = 0;
      aiScore = 0;
      rallyCount = 0;
      maxRally = 0;
      perfectCompensations = 0;
      singularityExploits = 0;
      smashCount = 0;
      smashEnergy = 40;
      hitStopTimer = 0;
      shakeMag = 0;
      pointBanner = '';
      pointBannerSub = '';
      pointBannerTimer = 0;
      pX = 0;
      pY = 0.32;
      pTargetX = 0;
      pTargetY = 0.32;
      aiX = 0;
      aiY = 0.34;
      wristPreset = 'flat';
      ekfAutoComp = false;
      resetServe('player');

      host.hud.setMetrics([
        { id: 'score', label: `国球比分 (先${cfg.winPoints}胜)`, value: '我 0 : 0 AI', ratio: 0.5, status: 'info' },
        { id: 'spin', label: '来球 3D 自旋估计', value: '等待发球', status: 'info' },
        { id: 'wrist', label: '7-DOF 腕部拍面角', value: '平拍 0° (手动)', status: 'nominal' },
        { id: 'smash', label: 'EKF置信 / 暴扣能', value: '40%', ratio: 0.4, status: 'info' },
      ]);
      mountDeck();
      host.hud.pushToast(`已进入 ${cfg.name}：看红/蓝旋转环用 1/2/3 调拍面防飞界/下网，瞄准对手金色中路奇异区！`, 'info', '玉琮开拍');
    };

    const awardPoint = (winner: 'player' | 'ai', title: string, diagnosis: string) => {
      const cfg = LEVELS[levelIdx];
      if (winner === 'player') {
        playerScore++;
        pointBanner = `得分! ${title}`;
        pointBannerSub = diagnosis;
        pointBannerColor = '#34d399';
        host.audio.playSuccess();
      } else {
        aiScore++;
        pointBanner = `失分 · ${title}`;
        pointBannerSub = diagnosis;
        pointBannerColor = '#fb7185';
        host.audio.playWarning();
      }
      pointBannerTimer = 1.45;
      host.hud.pushToast(`${title}：${diagnosis}`, winner === 'player' ? 'nominal' : 'critical', '接触力学诊断');

      if (playerScore >= cfg.winPoints || aiScore >= cfg.winPoints) {
        finished = true;
        const won = playerScore >= cfg.winPoints;
        const margin = playerScore - aiScore;
        const score = Math.max(
          150,
          (won ? 700 : 200) +
            playerScore * 105 +
            perfectCompensations * 45 +
            singularityExploits * 70 +
            smashCount * 65 +
            margin * 50
        );
        let stars: 0 | 1 | 2 | 3 = 0;
        if (won) {
          stars = 1;
          if (perfectCompensations >= 2 || margin >= 2) stars = 2;
          if (perfectCompensations >= 4 && (singularityExploits >= 1 || margin >= 3)) stars = 3;
        }
        host.completeLevel({
          levelIndex: levelIdx,
          won,
          stars,
          score,
          summary: won
            ? `以 ${playerScore}:${aiScore} 赢下拱墅玉琮馆 AI 人形乒乓对抗！精准拍面消旋 ${perfectCompensations} 次、击穿中路奇异区 ${singularityExploits} 次！`
            : `以 ${playerScore}:${aiScore} 惜败！记住红上旋按 1 压拍、蓝下旋按 3 亮拍，可按 T 开启 EKF 自动控腕体会原理！`,
          metrics: [
            { label: '终场比分', value: `我方 ${playerScore} : ${aiScore} AI` },
            { label: '精准拍面抵消自旋', value: `${perfectCompensations} 次` },
            { label: '攻破中路奇异区 / 暴扣', value: `${singularityExploits} 次 · ${smashCount} 暴扣` },
            { label: '最长多拍相持', value: `${maxRally} 板` },
          ],
          scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['yh-spin-pitch'],
        });
        return;
      }
      resetServe(winner === 'player' ? 'ai' : 'player');
    };

    // Predict landing point on near table: BOTH Naive Gravity-Only AND Full EKF Spin-Augmented!
    const predictDualLanding = (): {
      naive: { x: number; z: number } | null;
      ekf: { x: number; z: number } | null;
    } => {
      if (ball.vz >= -0.1 || serving) return { naive: null, ekf: null };
      const sim = (useSpin: boolean) => {
        let sx = ball.x;
        let sy = ball.y;
        let sz = ball.z;
        let svx = ball.vx;
        let svy = ball.vy;
        let svz = ball.vz;
        for (let i = 0; i < 48; i++) {
          const step = 0.024;
          if (useSpin) {
            svx += ball.spinX * Math.abs(svz) * 0.4 * step;
            svy -= (GRAVITY + ball.spinY * 1.45) * step;
          } else {
            svy -= GRAVITY * step;
          }
          sx += svx * step;
          sy += svy * step;
          sz += svz * step;
          if (sy <= 0.02 && sz <= NET_Z && sz >= -0.15) return { x: sx, z: sz };
          if (sz < -0.3) break;
        }
        return null;
      };
      return { naive: sim(false), ekf: sim(true) };
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 24);
      pointBannerTimer = Math.max(0, pointBannerTimer - dt);
      pSwingTimer = Math.max(0, pSwingTimer - dt);
      pSwingCooldown = Math.max(0, pSwingCooldown - dt);
      aiSwingTimer = Math.max(0, aiSwingTimer - dt);
      aiStallTimer = Math.max(0, aiStallTimer - dt);
      particles.update(dt);

      if (hitStopTimer > 0) {
        hitStopTimer = Math.max(0, hitStopTimer - dt);
        return;
      }

      if (keys.left) pTargetX -= 2.3 * dt;
      if (keys.right) pTargetX += 2.3 * dt;
      if (keys.up) pTargetY += 1.4 * dt;
      if (keys.down) pTargetY -= 1.4 * dt;
      pTargetX = clamp(pTargetX, -1.18, 1.18);
      pTargetY = clamp(pTargetY, 0.14, 0.72);

      const prevPX = pX;
      pX = lerp(pX, pTargetX, clamp(dt * 20, 0, 1));
      pY = lerp(pY, pTargetY, clamp(dt * 18, 0, 1));
      pVx = lerp(pVx, (pX - prevPX) / Math.max(0.008, dt), clamp(dt * 14, 0, 1));

      if (serving) {
        serveDelayTimer -= dt;
        if (ball.lastHitter === 'player') {
          ball.x = clamp(pX, -0.68, 0.68);
          ball.y = 0.38 + Math.sin(simTime * 7) * 0.04;
        }
        if (serveDelayTimer <= 0) launchServe();
        return;
      }

      // EKF Spin Confidence converges over the first ~180 ms of flight!
      ball.flightAge += dt;
      ball.ekfConfidence = clamp(0.25 + ball.flightAge * 4.5, 0.25, 1.0);

      // If EKF Auto-Compensation toggle (T) is ON, automatically match wrist pitch once EKF converges!
      if (ekfAutoComp && ball.vz < 0 && ball.ekfConfidence > 0.65) {
        const ideal: PitchPreset =
          ball.spinKind === 'topspin' ? 'press' : ball.spinKind === 'backspin' ? 'lift' : 'flat';
        if (wristPreset !== ideal) setWristPreset(ideal, true);
      }

      // True 3D Aerodynamics (Gravity + Magnus Sidespin + Topspin/Backspin vertical Magnus!)
      ball.vx += ball.spinX * Math.abs(ball.vz) * 0.4 * dt;
      ball.vy -= (GRAVITY + ball.spinY * 1.45) * dt;
      const prevZ = ball.z;
      const prevY = ball.y;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;

      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
      if (ball.trail.length > (ball.isSmash ? 18 : 12)) ball.trail.shift();

      // Net Collision Check (happens visibly when Backspin is NOT lifted!)
      if (
        ((prevZ < NET_Z && ball.z >= NET_Z) || (prevZ > NET_Z && ball.z <= NET_Z)) &&
        ball.y < 0.145 &&
        Math.abs(ball.x) <= TABLE_HALF_W + 0.08
      ) {
        const { width: w, height: h } = canvasHandle.getSize();
        const pr = project3D(ball.x, ball.y, NET_Z, w, h);
        particles.burst(pr.sx, pr.sy, 10, '#38bdf8', 110, 3.5, 0.4, 150);
        if (ball.lastHitter === 'player') {
          awardPoint(
            'ai',
            '回球直接下网!',
            '下旋球(蓝环)切向摩擦向下咬合！下次必须按 3 亮拍(+24°)提拉过网！'
          );
        } else {
          awardPoint('player', 'AI 回球下网!', '你的下旋削球骗过对方手腕倾角，迫使对手直接下网！');
        }
        return;
      }

      // Table Bounce Check
      if (prevY >= 0 && ball.y <= 0.025 && ball.vy < 0) {
        const onTable =
          Math.abs(ball.x) <= TABLE_HALF_W + 0.05 && ball.z >= -0.02 && ball.z <= TABLE_LEN + 0.02;
        if (onTable) {
          ball.y = 0.03;
          // Topspin kicks faster forward; backspin pops shorter & slower!
          const bounceVy = ball.isPopupHigh ? 1.95 : Math.max(1.22, Math.abs(ball.vy) * 0.85);
          ball.vy = bounceVy;
          ball.vx += ball.spinX * 0.22;
          if (ball.z < NET_Z) {
            if (ball.bouncedOnNear) {
              awardPoint('ai', '本方二次弹跳', '未及时移动 7-DOF 机械臂抵达 EKF 青色预测落点！');
              return;
            }
            ball.bouncedOnNear = true;
          } else {
            if (ball.bouncedOnFar) {
              awardPoint('player', 'AI 扑救不及得分!', '你精准调动击穿了对手机械臂的覆盖范围！');
              return;
            }
            ball.bouncedOnFar = true;
          }
          host.audio.playFootstep(0.35);
          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, 0, ball.z, w, h);
          particles.spawn({ x: pr.sx, y: pr.sy, vx: 0, vy: 0, life: 0.22, size: 14, color: '#38bdf8', kind: 'ring' });
        } else {
          if (ball.lastHitter === 'player') {
            if (ball.bouncedOnFar) {
              awardPoint('player', '极速斜线得分!', '球擦远台后高速弹飞，对手无法触及！');
            } else {
              awardPoint(
                'ai',
                '回球高飞出界!',
                '上旋球(红环)摩擦向上借力！下次务必按 1 压拍(-20°)压住出球弧线！'
              );
            }
          } else {
            awardPoint(ball.bouncedOnNear ? 'ai' : 'player', ball.bouncedOnNear ? '对手死角制胜' : 'AI 回球出界!', '对手未能抵消你的强旋回球！');
          }
          return;
        }
      }

      // Player 7-DOF Arm Intercept Zone!
      if (ball.vz < 0 && prevZ >= -0.18 && ball.z <= 0.18 && ball.z >= -0.24) {
        const hitDistX = Math.abs(ball.x - pX);
        const hitDistY = Math.abs(ball.y - pY);
        const reachX = pSwingTimer > 0 ? 0.35 : 0.29;
        const reachY = 0.45;

        if (hitDistX <= reachX && hitDistY <= reachY) {
          // ---- REAL SPIN CONTACT PHYSICS EVALUATION! ----
          const incomingSpin = ball.spinKind;
          const idealPreset: PitchPreset =
            incomingSpin === 'topspin' ? 'press' : incomingSpin === 'backspin' ? 'lift' : 'flat';
          const spinMatched = wristPreset === idealPreset;

          // Popup high opportunity ball can ALWAYS be smashed!
          const isPopupSmash = ball.isPopupHigh && pSwingTimer > 0;
          const isPowerSmash = pSwingTimer > 0 && (isPopupSmash || smashEnergy >= 75);
          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, ball.y, ball.z, w, h);

          // Check realistic spin contact mismatch consequences!
          if (!isPopupSmash && incomingSpin === 'topspin' && wristPreset === 'lift') {
            // Severe mismatch: Lifting a heavy topspin launches it WAY OVER the far baseline!
            ball.vz = cfg.baseBallSpeed * 1.15;
            ball.vy = 2.65;
            ball.vx = clamp(pX * 0.4, -0.7, 0.7);
            ball.spinY = 0.2;
            ball.lastHitter = 'player';
            ball.bouncedOnFar = false;
            host.audio.playWarning();
            particles.popText(pr.sx, pr.sy - 28, '上旋亮拍 → 冲天飞界!', '#fb7185', 15);
            return;
          }
          if (!isPopupSmash && incomingSpin === 'backspin' && wristPreset === 'press') {
            // Severe mismatch: Pressing a heavy backspin drives it STRAIGHT INTO THE NET!
            ball.vz = cfg.baseBallSpeed * 0.95;
            ball.vy = 0.28;
            ball.vx = 0;
            ball.spinY = 0.8;
            ball.lastHitter = 'player';
            ball.bouncedOnFar = false;
            host.audio.playWarning();
            particles.popText(pr.sx, pr.sy - 28, '下旋压拍 → 咬合下网!', '#38bdf8', 15);
            return;
          }

          // Mild mismatch (Flat paddle vs Heavy Topspin or Heavy Backspin)
          const mildTopspinOver = !isPopupSmash && incomingSpin === 'topspin' && wristPreset === 'flat';
          const mildBackspinNet = !isPopupSmash && incomingSpin === 'backspin' && wristPreset === 'flat';

          rallyCount++;
          maxRally = Math.max(maxRally, rallyCount);
          if (spinMatched && !ekfAutoComp) {
            perfectCompensations++;
            smashEnergy = clamp(smashEnergy + 28, 0, 100);
          } else {
            smashEnergy = clamp(smashEnergy + 14, 0, 100);
          }

          // Aim toward far table placement steered by player's horizontal position + lateral flick!
          const manualBonus = spinMatched && !ekfAutoComp ? 1.14 : 1.0;
          const spdMul =
            (1 + Math.min(0.36, rallyCount * 0.045) + (isPowerSmash ? 0.36 : 0)) * manualBonus;
          const outVz = cfg.baseBallSpeed * spdMul;
          const targetFarX = clamp(pX * 0.92 + pVx * 0.16, -0.92, 0.92);
          const flickSpinX = clamp(pVx * 0.48, -2.0, 2.0);
          const flightT = (TABLE_LEN * 0.78) / outVz;
          const curveComp = flickSpinX * outVz * 0.4 * flightT * 0.45;

          ball.vx = clamp((targetFarX - ball.x) / flightT - curveComp, -2.4, 2.4);
          ball.vz = outVz;
          if (mildTopspinOver) {
            // Rockets slightly too long (flies past far end!)
            ball.vy = 2.48;
            particles.popText(pr.sx, pr.sy - 28, '未压拍! 上旋偏高出界!', '#fbbf24', 14);
          } else if (mildBackspinNet) {
            // Drops sharply into the net!
            ball.vy = 0.42;
            particles.popText(pr.sx, pr.sy - 28, '未亮拍! 下旋压低触网!', '#fbbf24', 14);
          } else {
            ball.vy = isPowerSmash ? 0.96 : 1.44;
          }

          ball.spinX = flickSpinX;
          ball.spinY = wristPreset === 'press' ? 1.4 : wristPreset === 'lift' ? -1.05 : 0.25;
          ball.spinKind = wristPreset === 'press' ? 'topspin' : wristPreset === 'lift' ? 'backspin' : 'flat';
          ball.isSmash = isPowerSmash;
          ball.isPopupHigh = false;
          ball.lastHitter = 'player';
          ball.bouncedOnNear = true;
          ball.bouncedOnFar = false;
          ball.flightAge = 0;

          // Check if player aimed directly into Opponent Humanoid's Chest CROSSOVER SINGULARITY!
          const hitsCrossover = Math.abs(targetFarX - aiX) < 0.22 && outVz > cfg.baseBallSpeed * 0.98;
          if (hitsCrossover && !mildTopspinOver && !mildBackspinNet) {
            aiStallTimer = 0.45;
            singularityExploits++;
            aiAimMissOffset = isPowerSmash ? 0.42 : 0; // On smash, AI misses outright; on regular shot, AI stalls & pops high ball!
            host.hud.pushToast(
              '命中对手【胸前中路构型奇异区】！其 7-DOF 肘部翻转卡顿 +130 ms，准备抓高球暴扣！',
              'nominal',
              '奇异区破防'
            );
          } else {
            // Far corner exploitation if ball travels faster than AI can traverse
            aiAimMissOffset = isPowerSmash && Math.abs(targetFarX - aiX) > 0.85 ? 0.36 : 0;
          }

          if (isPowerSmash) {
            smashCount++;
            smashEnergy = 12;
            hitStopTimer = 0.065;
            shakeMag = 9;
            host.audio.playParry(true);
            particles.burst(pr.sx, pr.sy, 18, '#fde047', 220, 4.5, 0.48, 80);
            particles.popText(pr.sx, pr.sy - 34, '140km/h 链式暴扣!!', '#fde047', 17);
          } else if (spinMatched) {
            host.audio.playPluck(true);
            particles.burst(pr.sx, pr.sy, 10, '#34d399', 140, 3.5, 0.36, 60);
            particles.popText(
              pr.sx,
              pr.sy - 28,
              ekfAutoComp ? 'EKF自动消旋 ✓' : '✓ 精准拍面消旋! +加速',
              '#34d399',
              14
            );
          } else {
            host.audio.playPluck(false);
          }
        }
      }

      // Opponent 7-DOF Humanoid AI Tracking (slowed down during Crossover Singularity Stall!)
      const stallMul = aiStallTimer > 0 ? 0.35 : 1.0;
      const desiredAiX = clamp(ball.x + aiAimMissOffset, -1.04, 1.04);
      aiX = lerp(aiX, desiredAiX, clamp(dt * cfg.aiSpeed * 2.1 * stallMul, 0, 1));
      aiY = lerp(aiY, clamp(ball.y, 0.2, 0.65), clamp(dt * 6, 0, 1));

      if (ball.vz > 0 && ball.z >= TABLE_LEN - 0.14 && ball.z <= TABLE_LEN + 0.22) {
        if (Math.abs(ball.x - aiX) <= 0.25) {
          rallyCount++;
          maxRally = Math.max(maxRally, rallyCount);
          aiSwingTimer = 0.22;

          // If opponent was stalled in Crossover Singularity -> it pops up a juicy HIGH OPPORTUNITY BALL!
          const poppedHigh = aiStallTimer > 0;
          const spKind: SpinKind = poppedHigh
            ? 'flat'
            : cfg.aiSpinPool[Math.floor(Math.random() * cfg.aiSpinPool.length)];
          const outVz = poppedHigh
            ? -cfg.baseBallSpeed * 0.72
            : -(cfg.baseBallSpeed * (1 + Math.min(0.32, rallyCount * 0.04)));

          const targetNearX = poppedHigh ? (Math.random() - 0.5) * 0.8 : (Math.random() - 0.5) * 1.48;
          const aiSide = poppedHigh ? 0 : (Math.random() - 0.5) * 2 * cfg.aiSideSpinAmp;
          const aiVertSpin = spKind === 'topspin' ? 1.55 : spKind === 'backspin' ? -1.15 : 0.12;
          const flightT = (TABLE_LEN * 0.78) / Math.abs(outVz);
          const curveComp = aiSide * Math.abs(outVz) * 0.4 * flightT * 0.45;

          ball.vx = clamp((targetNearX - ball.x) / flightT - curveComp, -2.1, 2.1);
          ball.vz = outVz;
          ball.vy = poppedHigh ? 2.15 : spKind === 'topspin' ? 1.72 : spKind === 'backspin' ? 1.1 : 1.44;
          ball.spinX = aiSide;
          ball.spinY = aiVertSpin;
          ball.spinKind = spKind;
          ball.isSmash = false;
          ball.isPopupHigh = poppedHigh;
          ball.lastHitter = 'ai';
          ball.bouncedOnFar = true;
          ball.bouncedOnNear = false;
          ball.flightAge = 0;
          ball.ekfConfidence = 0.22;
          host.audio.playPluck(false);

          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, ball.y, ball.z, w, h);
          if (poppedHigh) {
            particles.popText(pr.sx, pr.sy - 28, '奇异点冒高球! 快暴扣!', '#fde047', 15);
            host.hud.pushToast('对手肘部翻转不及回出冒高机会球！立刻按 Space/左键轰出链式暴扣！', 'nominal', '绝杀机会');
          } else {
            host.hud.pushToast(`AI 回出【${SPIN_META[spKind].label}】！${SPIN_META[spKind].tip}`, 'info', '自旋解码');
          }
        }
      }

      // Past baselines -> score point
      if (ball.z < -0.34) {
        awardPoint('ai', '未能截击来球', '提前跟随 EKF 青色预测落点移动 7-DOF 机械臂！');
        return;
      } else if (ball.z > TABLE_LEN + 0.34) {
        if (ball.bouncedOnFar) {
          awardPoint('player', '极速穿透得分!', '成功利用大角调动或奇异点暴扣打穿对手防线！');
        } else {
          awardPoint('ai', '回球飞出远台!', '面对红色强上旋球必须按 1 压拍(-20°)压低弧线！');
        }
        return;
      }

      // Update Scientific Robotics HUD Telemetry
      const sm = SPIN_META[ball.spinKind];
      const pi = PITCH_INFO[wristPreset];
      const scoreSt: MetricStatus = playerScore > aiScore ? 'nominal' : playerScore < aiScore ? 'caution' : 'info';
      const spinMatchesNow = ball.vz < 0 && pi.counters === ball.spinKind;

      host.hud.updateMetric('score', {
        value: `我 ${playerScore} : ${aiScore} AI`,
        ratio: clamp((playerScore + 1) / (playerScore + aiScore + 2), 0.15, 0.85),
        status: scoreSt,
      });
      host.hud.updateMetric('spin', {
        value: ball.vz < 0 ? `${sm.label.slice(0, 3)} ${sm.rpm}` : '我方出球中',
        status: ball.vz < 0 ? (ball.spinKind === 'topspin' ? 'critical' : ball.spinKind === 'backspin' ? 'info' : 'nominal') : 'info',
      });
      host.hud.updateMetric('wrist', {
        value: `${pi.short}${ekfAutoComp ? ' (EKF)' : ''}`,
        status: ball.vz < 0 ? (spinMatchesNow ? 'nominal' : 'caution') : 'info',
      });
      host.hud.updateMetric('smash', {
        value: `EKF ${Math.round(ball.ekfConfidence * 100)}% · 能${Math.round(smashEnergy)}%`,
        ratio: smashEnergy / 100,
        status: smashEnergy >= 75 || ball.isPopupHigh ? 'nominal' : 'info',
      });
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;

      drawSceneBackdrop(ctx, 'yunhe-pong', w, h, 0.20, 0.32);

      const sxOff = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const syOff = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(sxOff, syOff);

      // 1. Far Opponent 7-DOF Humanoid Robot (with visible articulated Forehand/Backhand Elbow!)
      const aiBase = project3D(aiX, 0.0, TABLE_LEN + 0.24, w, h);
      const aiScale = aiBase.scale / 210;
      ctx.save();
      ctx.translate(aiBase.sx, aiBase.sy);
      ctx.scale(aiScale, aiScale);
      // Sculpted 2.5D Pearl-Titanium Opponent Humanoid Chassis & Obsidian Visor!
      ctx.save();
      ctx.translate(0, -40);
      ctx.scale(1.45, 1.45);
      drawHumanoidTorsoSprite(ctx, aiStallTimer > 0 ? '#fde047' : '#fb7185', '#dbeafe', '#1e293b');
      ctx.restore();

      // Articulated Right 7-DOF Volumetric Robotic Arm reaching toward ball
      const armReachX = clamp((ball.x - aiX) * 65, -44, 46);
      const aiIk = solveTwoBoneIK(22, -92, armReachX, -76, 32, 32, aiStallTimer > 0 ? -1 : 1);
      drawMechaLink(
        ctx,
        22,
        -92,
        aiIk.knee.x,
        aiIk.knee.y,
        5.8,
        aiStallTimer > 0 ? 'heavy-orange' : 'titanium-front',
        aiStallTimer > 0 ? '#fde047' : '#fb7185'
      );
      drawMechaLink(
        ctx,
        aiIk.knee.x,
        aiIk.knee.y,
        aiIk.foot.x,
        aiIk.foot.y,
        4.8,
        'heavy-rose',
        aiStallTimer > 0 ? '#fde047' : '#fb7185'
      );
      drawActuatorDrum(ctx, 22, -92, 6.2, '#fb7185', false);
      drawActuatorDrum(ctx, aiIk.knee.x, aiIk.knee.y, 5.4, aiStallTimer > 0 ? '#fde047' : '#fb7185', false);
      ctx.fillStyle = aiStallTimer > 0 ? '#fde047' : '#fb7185';
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(aiIk.foot.x, aiIk.foot.y - 6, 13, 16, aiSwingTimer > 0 ? 0.5 : 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (aiStallTimer > 0) {
        ctx.fillStyle = '#fde047';
        ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ 肘部构型奇异卡顿!', 0, -154);
      }
      ctx.restore();

      // 2. 3D Perspective Asian Games Table
      const pFL = project3D(-TABLE_HALF_W, 0, 0, w, h);
      const pFR = project3D(TABLE_HALF_W, 0, 0, w, h);
      const pBL = project3D(-TABLE_HALF_W, 0, TABLE_LEN, w, h);
      const pBR = project3D(TABLE_HALF_W, 0, TABLE_LEN, w, h);

      const legFL = project3D(-TABLE_HALF_W * 0.85, -0.55, 0.1, w, h);
      const legFR = project3D(TABLE_HALF_W * 0.85, -0.55, 0.1, w, h);
      ctx.fillStyle = '#071224';
      ctx.beginPath();
      ctx.moveTo(pFL.sx, pFL.sy);
      ctx.lineTo(pFR.sx, pFR.sy);
      ctx.lineTo(legFR.sx, legFR.sy);
      ctx.lineTo(legFL.sx, legFL.sy);
      ctx.closePath();
      ctx.fill();

      const tblGrad = ctx.createLinearGradient(0, pBL.sy, 0, pFL.sy);
      tblGrad.addColorStop(0, '#0c2c54');
      tblGrad.addColorStop(0.5, '#103b6d');
      tblGrad.addColorStop(1, '#144c8a');
      ctx.fillStyle = tblGrad;
      ctx.beginPath();
      ctx.moveTo(pBL.sx, pBL.sy);
      ctx.lineTo(pBR.sx, pBR.sy);
      ctx.lineTo(pFR.sx, pFR.sy);
      ctx.lineTo(pFL.sx, pFL.sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Center line
      const cNear = project3D(0, 0, 0, w, h);
      const cFar = project3D(0, 0, TABLE_LEN, w, h);
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cFar.sx, cFar.sy);
      ctx.lineTo(cNear.sx, cNear.sy);
      ctx.stroke();

      // 3. Opponent Kinematic Crossover Singularity Band on Far Half! (Educational Tactic Overlay)
      const singL = clamp(aiX - 0.21, -TABLE_HALF_W, TABLE_HALF_W);
      const singR = clamp(aiX + 0.21, -TABLE_HALF_W, TABLE_HALF_W);
      const sNL = project3D(singL, 0.004, NET_Z + 0.08, w, h);
      const sNR = project3D(singR, 0.004, NET_Z + 0.08, w, h);
      const sFL = project3D(singL, 0.004, TABLE_LEN - 0.04, w, h);
      const sFR = project3D(singR, 0.004, TABLE_LEN - 0.04, w, h);

      ctx.fillStyle = physicsOverlay ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 191, 36, 0.11)';
      ctx.beginPath();
      ctx.moveTo(sNL.sx, sNL.sy);
      ctx.lineTo(sNR.sx, sNR.sy);
      ctx.lineTo(sFR.sx, sFR.sy);
      ctx.lineTo(sFL.sx, sFL.sy);
      ctx.closePath();
      ctx.fill();
      if (physicsOverlay) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        const labelP = project3D(aiX, 0.01, TABLE_LEN - 0.26, w, h);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 10.5px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('中路奇异区', labelP.sx, labelP.sy);
      }

      // Player Aim Target Crosshair projected onto Opponent's Half!
      const aimFarX = clamp(pX * 0.92, -0.92, 0.92);
      const aimP = project3D(aimFarX, 0.01, TABLE_LEN - 0.42, w, h);
      ctx.strokeStyle = Math.abs(aimFarX - aiX) < 0.22 ? '#fde047' : 'rgba(45, 212, 191, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(aimP.sx, aimP.sy, 11, 0, Math.PI * 2);
      ctx.moveTo(aimP.sx - 15, aimP.sy);
      ctx.lineTo(aimP.sx + 15, aimP.sy);
      ctx.stroke();

      // 4. Center Net
      const netBL = project3D(-TABLE_HALF_W - 0.08, 0, NET_Z, w, h);
      const netBR = project3D(TABLE_HALF_W + 0.08, 0, NET_Z, w, h);
      const netTL = project3D(-TABLE_HALF_W - 0.08, 0.16, NET_Z, w, h);
      const netTR = project3D(TABLE_HALF_W + 0.08, 0.16, NET_Z, w, h);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
      ctx.beginPath();
      ctx.moveTo(netBL.sx, netBL.sy);
      ctx.lineTo(netBR.sx, netBR.sy);
      ctx.lineTo(netTR.sx, netTR.sy);
      ctx.lineTo(netTL.sx, netTL.sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(netTL.sx, netTL.sy);
      ctx.lineTo(netTR.sx, netTR.sy);
      ctx.stroke();

      // 5. DUAL PREDICTION RINGS: Gray Dashed (Naive Parabola) vs Cyan Solid (EKF Spin-Augmented)!
      const dual = predictDualLanding();
      if (physicsOverlay && dual.naive) {
        const np = project3D(dual.naive.x, 0.008, dual.naive.z, w, h);
        const nr = 0.12 * np.scale;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.ellipse(np.sx, np.sy, nr, nr * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 9.5px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('无旋预测(偏差)', np.sx, np.sy + nr * 0.45 + 11);
      }
      if (dual.ekf) {
        const ep = project3D(dual.ekf.x, 0.01, dual.ekf.z, w, h);
        const er = (0.19 - ball.ekfConfidence * 0.08) * ep.scale;
        ctx.strokeStyle = ball.isPopupHigh ? '#fde047' : '#2dd4bf';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(ep.sx, ep.sy, er, er * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ball.isPopupHigh ? 'rgba(253, 224, 71, 0.20)' : 'rgba(45, 212, 191, 0.18)';
        ctx.fill();
        if (physicsOverlay) {
          ctx.fillStyle = '#99f6e4';
          ctx.font = '800 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`EKF锁定 ${Math.round(ball.ekfConfidence * 100)}%`, ep.sx, ep.sy - er * 0.45 - 6);
        }
      }

      // 6. Dual 500 Hz Stereo Optical Tracking Pods & Soft Cyan Scan Beams!
      const bp = project3D(ball.x, ball.y, ball.z, w, h);
      const podL = project3D(-TABLE_HALF_W - 0.16, 0.18, 0.1, w, h);
      const podR = project3D(TABLE_HALF_W + 0.16, 0.18, 0.1, w, h);
      for (const pod of [podL, podR]) {
        ctx.fillStyle = '#0f1c30';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(pod.sx - 10, pod.sy - 8, 20, 16, 5);
        ctx.fill();
        ctx.stroke();
        if (physicsOverlay && !serving) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pod.sx, pod.sy);
          ctx.lineTo(bp.sx, bp.sy);
          ctx.stroke();
        }
      }

      // 7. Ball Shadow + Trail + 3D Spin Ring Badge!
      if (Math.abs(ball.x) <= TABLE_HALF_W + 0.3 && ball.z >= -0.1 && ball.z <= TABLE_LEN + 0.1) {
        const sh = project3D(ball.x, 0.005, ball.z, w, h);
        const sr = clamp(0.055 * sh.scale, 3, 18);
        ctx.fillStyle = 'rgba(3, 8, 20, 0.52)';
        ctx.beginPath();
        ctx.ellipse(sh.sx, sh.sy, sr, sr * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const sm = SPIN_META[ball.spinKind];
      if (ball.trail.length > 1) {
        ctx.strokeStyle = ball.isSmash ? 'rgba(253, 224, 71, 0.78)' : `rgba(${sm.rgb}, 0.62)`;
        ctx.lineCap = 'round';
        for (let i = 1; i < ball.trail.length; i++) {
          const a = project3D(ball.trail[i - 1].x, ball.trail[i - 1].y, ball.trail[i - 1].z, w, h);
          const b = project3D(ball.trail[i].x, ball.trail[i].y, ball.trail[i].z, w, h);
          ctx.lineWidth = Math.max(1.5, (i / ball.trail.length) * (ball.isSmash ? 11 : 7));
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }

      const br = clamp(0.046 * bp.scale, 6, 22);
      drawAdditiveGlow(ctx, bp.sx, bp.sy, br * 2.4, ball.isSmash ? '253,224,71' : sm.rgb, 0.58);
      ctx.fillStyle = ball.isSmash ? '#fef08a' : '#fff7ed';
      ctx.strokeStyle = ball.isSmash ? '#f97316' : sm.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(bp.sx, bp.sy, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clear Incoming Spin Prompt right above approaching ball!
      if (!serving && ball.vz < 0 && ball.z > 0.25 && ball.z < 2.25) {
        ctx.fillStyle = 'rgba(5, 13, 24, 0.88)';
        ctx.strokeStyle = ball.isPopupHigh ? '#fde047' : sm.color;
        ctx.lineWidth = 1.6;
        const txt = ball.isPopupHigh ? '⚡ 奇异点高球 · Space 暴扣!' : `${sm.label.slice(0, 3)} → ${sm.tip}`;
        ctx.font = '800 11.5px "Microsoft YaHei UI", sans-serif';
        const tw = Math.ceil(ctx.measureText(txt).width) + 18;
        ctx.beginPath();
        ctx.roundRect(bp.sx - tw * 0.5, bp.sy - br - 28, tw, 22, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ball.isPopupHigh ? '#fde047' : sm.color;
        ctx.textAlign = 'center';
        ctx.fillText(txt, bp.sx, bp.sy - br - 13);
      }

      // 8. NEAR-SIDE 7-DOF ARTICULATED IK ROBOTIC ARM + WRIST-TILTED CARBON PADDLE!
      const padPos = project3D(pX, pY, 0.02, w, h);
      const shoulderPos = project3D(0.85, -0.35, -0.35, w, h);
      const armIk = solveTwoBoneIK(shoulderPos.sx, shoulderPos.sy, padPos.sx, padPos.sy + 26, 170, 155, 1);

      // Volumetric 2.5D Carbon-Titanium 7-DOF Robotic Arm Links & Harmonic Actuators
      drawMechaLink(
        ctx,
        shoulderPos.sx,
        shoulderPos.sy,
        armIk.knee.x,
        armIk.knee.y,
        11.5,
        'heavy-cyan',
        PITCH_INFO[wristPreset].color
      );
      drawMechaLink(
        ctx,
        armIk.knee.x,
        armIk.knee.y,
        padPos.sx,
        padPos.sy + 26,
        9.0,
        'titanium-front',
        PITCH_INFO[wristPreset].color
      );
      drawActuatorDrum(ctx, armIk.knee.x, armIk.knee.y, 12.5, PITCH_INFO[wristPreset].color, false);
      drawActuatorDrum(ctx, padPos.sx, padPos.sy + 26, 10.5, PITCH_INFO[wristPreset].color, false);

      // Translucent Carbon Paddle visibly angled by Wrist Pitch Preset (-20° / 0° / +24°)!
      const padR = clamp(0.165 * padPos.scale, 28, 50);
      const pi = PITCH_INFO[wristPreset];
      const pitchScaleY = wristPreset === 'press' ? 0.68 : wristPreset === 'lift' ? 0.82 : 1.0;
      const tilt = clamp(pVx * 0.18, -0.42, 0.42);
      const isSwinging = pSwingTimer > 0;

      ctx.save();
      ctx.translate(padPos.sx, padPos.sy);
      ctx.rotate(tilt + (isSwinging ? -0.35 : 0));

      ctx.fillStyle = isSwinging ? 'rgba(253, 224, 71, 0.48)' : `rgba(${pi.counters === 'topspin' ? '251,113,133' : pi.counters === 'backspin' ? '56,189,248' : '45,212,191'}, 0.28)`;
      ctx.strokeStyle = isSwinging ? '#fde047' : pi.color;
      ctx.lineWidth = isSwinging ? 3.5 : 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, padR * 0.94, padR * pitchScaleY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Wrist Pitch Angle Callout right on the paddle face!
      ctx.rotate(-(tilt + (isSwinging ? -0.35 : 0)));
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11px "Cascadia Mono", "Microsoft YaHei UI", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(pi.short, 0, 4);
      ctx.restore();

      // Diagnosis / Score Banner
      if (pointBannerTimer > 0) {
        const cx = Math.round((w - 304) * 0.50);
        const cy = Math.round(h * 0.21);
        ctx.fillStyle = 'rgba(5, 13, 24, 0.92)';
        ctx.strokeStyle = pointBannerColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(cx - 220, cy - 30, 440, 62, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pointBannerColor;
        ctx.font = '800 17px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pointBanner, cx, cy - 4);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 12px "Microsoft YaHei UI", sans-serif';
        ctx.fillText(pointBannerSub, cx, cy + 18);
      } else if (serving && ball.lastHitter === 'player') {
        const cx = Math.round((w - 304) * 0.50);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 14.5px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('我方发球 · 瞄准对手金色中路奇异区，点左键/Space 发球!', cx, Math.round(h * 0.21));
      }

      particles.draw(ctx);
      ctx.restore();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      const centerX = (w - 304) * 0.50;
      const halfSpan = Math.max(180, (w - 340) * 0.38);
      pTargetX = clamp((mx - centerX) / halfSpan, -1.18, 1.18);
      pTargetY = clamp(0.66 - ((my - h * 0.38) / (h * 0.48)) * 0.54, 0.14, 0.7);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished || e.button !== 0) return;
      triggerPlayerSmashSwing();
    };

    const onWheel = (e: WheelEvent) => {
      if (paused || finished) return;
      e.preventDefault();
      const order: PitchPreset[] = ['press', 'flat', 'lift'];
      const cur = order.indexOf(wristPreset);
      const next = order[clamp(cur + (e.deltaY > 0 ? 1 : -1), 0, 2)];
      if (next !== wristPreset) setWristPreset(next);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (e.key === '1' || k === 'q') setWristPreset('press');
      else if (e.key === '2') setWristPreset('flat');
      else if (e.key === '3' || k === 'e') setWristPreset('lift');
      else if (k === 't' && !e.repeat) toggleEkfAuto();
      else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        triggerPlayerSmashSwing();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
    };

    canvasHandle.canvas.addEventListener('pointermove', onPointerMove);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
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
