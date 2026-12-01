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
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';

interface PongLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  winPoints: number;
  aiSpeed: number;
  aiSpinAmp: number;
  aiErrorChance: number;
  baseBallSpeed: number;
}

const LEVELS: PongLevel[] = [
  {
    name: '拱墅热身赛 · 先夺 5 分',
    subtitle: '教学 · 3D 接发球与横甩弧圈',
    objective: '移动鼠标（或 WASD）挥拍回球，击球瞬间横甩拉出侧旋弧圈、按左键/Space 轰出烈焰暴扣，先得 5 分获胜！',
    codexId: 'yh-stereo-track',
    winPoints: 5,
    aiSpeed: 1.65,
    aiSpinAmp: 0.45,
    aiErrorChance: 0.24,
    baseBallSpeed: 2.35,
  },
  {
    name: '运河国球公开赛 · 先夺 7 分',
    subtitle: '标准 · 高速弧圈相持与极限拐弯',
    objective: '对抗会发侧旋香蕉球的 AI 国球人形机！用反手甩拍拉出大角度弧圈并抓住高球时机暴扣，先夺 7 分！',
    codexId: 'yh-magnus-spin',
    winPoints: 7,
    aiSpeed: 2.15,
    aiSpinAmp: 0.95,
    aiErrorChance: 0.14,
    baseBallSpeed: 2.68,
  },
  {
    name: '亚运玉琮巅峰决赛 · 先夺 9 分',
    subtitle: '硬核 · 140 km/h 极速相持与暴扣对决',
    objective: '在拱墅“玉琮”国球中心迎战巅峰冠军级人形 AI！顶住极速抽球并轰出满能烈焰扣杀，先夺 9 分封神！',
    codexId: 'yh-smash-impulse',
    winPoints: 9,
    aiSpeed: 2.6,
    aiSpinAmp: 1.35,
    aiErrorChance: 0.08,
    baseBallSpeed: 3.0,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'yh-stereo-track': {
    title: '浙大级高速双目视觉 3D 弹道预测',
    gameAction: '你借助球台上的 3D 阴影与双目落点预测环提前移动球拍抢位，轻松化解高速来球。',
    realRobotFact: '杭州高校研发的高速乒乓机器人依托 240–500 FPS 双目视觉，在 15 ms 内拟合重力与旋转曲线并锁定击球点。',
    realData: '视觉追踪 240–500 FPS ｜ 落点预测误差 < 1.8 cm',
    codexId: 'yh-stereo-track',
  },
  'yh-magnus-spin': {
    title: '高旋转弧圈球马格努斯弯曲与摩擦切击',
    gameAction: '击球瞬间你高速横向甩动球拍摩擦球体，让乒乓球带着耀眼青金拖尾在 3D 空中急拐晃晕对手！',
    realRobotFact: '高速切向挥拍赋予乒乓球 80–130 转/秒自旋，马格努斯气压差使球路在不足半秒内产生高达 35 cm 的大弧线偏移。',
    realData: '弧圈转速 80–130 r/s ｜ 空中侧拐偏移可达 35 cm',
    codexId: 'yh-magnus-spin',
  },
  'yh-smash-impulse': {
    title: '人形高速挥臂扭矩爆发与暴扣制胜',
    gameAction: '你在击球甜区按下左键/Space 释放满能“玉琮烈焰暴扣”，轰出超高速致命直线制胜分！',
    realRobotFact: '专业级乒乓人形机器人通过转髋→甩肩→抖腕的多关节动量链式传递，使末端拍速突破 18 m/s。',
    realData: '末端拍速 > 18 m/s ｜ 暴扣瞬时球速可达 140 km/h',
    codexId: 'yh-smash-impulse',
  },
};

export const yunhePingpongMeta: GameMeta = {
  id: 'yunhe-pingpong',
  number: '07',
  shortTitle: '运河乒神',
  title: '运河乒神 · 3D 弧圈国球',
  enTitle: 'GRAND CANAL CYBER PONG',
  landmark: '杭州拱墅运河 · 亚运玉琮国球馆',
  robotType: '高速双目视觉人形机器人',
  genre: '3D 透视高速弧圈乒乓对决',
  tagline: '踏入杭州亚运“玉琮”国球中心！以 3D 透视视角操控人形机甲横甩拉出马格努斯香蕉弧圈球，蓄能轰出 140 km/h 烈焰暴扣！',
  accent: '#fb923c',
  controlsHint: '鼠标移动（或 WASD）控制球拍 ｜ 触球瞬间横向甩动拉出强烈香蕉弧圈！｜ 触球前按左键 / Space 触发【烈焰暴扣 Smash】！',
  briefingSteps: [
    {
      title: '3D 透视卡位接球',
      desc: '移动鼠标或 WASD 操控透明碳纤维球拍迎击来球，盯紧桌面实时阴影与青色落点预测环即可精准截击！',
    },
    {
      title: '横向甩拍拉出“香蕉弧圈”',
      desc: '击球瞬间快速向左或向右甩动球拍，会赋予乒乓球强烈侧旋，在空中划出诡异弧线把 AI 对手晃出空档！',
    },
    {
      title: '左键 / Space 轰出玉琮烈焰暴扣',
      desc: '来球逼近瞬间点击左键或按 Space 主动挥拍暴扣！连续相持蓄满能量更能触发无法阻挡的金色极速杀球！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['yh-stereo-track', 'yh-magnus-spin', 'yh-smash-impulse'],
};

interface Ball3D {
  x: number; // -1.0 .. 1.0 (table half-width = 1.0)
  y: number; // 0 = table top, > 0 = height above table
  z: number; // 0 = player baseline, 2.6 = opponent baseline, 1.3 = net
  vx: number;
  vy: number;
  vz: number;
  spinX: number; // sidespin (-3 .. +3)
  spinY: number; // topspin (>0 dives down faster)
  isSmash: boolean;
  bouncedOnNear: boolean;
  bouncedOnFar: boolean;
  lastHitter: 'player' | 'ai';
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
    const GRAVITY = 4.9;

    let playerScore = 0;
    let aiScore = 0;
    let rallyCount = 0;
    let maxRally = 0;
    let smashCount = 0;
    let smashEnergy = 35; // 0..100
    let hitStopTimer = 0;
    let shakeMag = 0;
    let pointBanner = '';
    let pointBannerColor = '#2dd4bf';
    let pointBannerTimer = 0;
    let serveDelayTimer = 0.85;
    let serving = true;

    // Player & AI paddles in 3D table coords
    let pX = 0;
    let pY = 0.32;
    let pTargetX = 0;
    let pTargetY = 0.32;
    let pVx = 0;
    let pSwingTimer = 0; // active smash swing window
    let pSwingCooldown = 0;

    let aiX = 0;
    let aiY = 0.34;
    let aiSwingTimer = 0;
    let aiAimOffset = 0;

    let ball: Ball3D = {
      x: 0,
      y: 0.45,
      z: 0.2,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      isSmash: false,
      bouncedOnNear: false,
      bouncedOnFar: false,
      lastHitter: 'player',
      trail: [],
    };

    const keys = { left: false, right: false, up: false, down: false };

    // True 3D perspective projector centered in safe unobstructed stage zone!
    const project3D = (x: number, y: number, z: number, w: number, h: number) => {
      const centerX = Math.round((w - 304) * 0.50);
      const horizonY = Math.round(h * 0.30);
      const camY = 1.32;
      const camZ = -1.68;
      const fov = Math.min(w - 310, h * 1.15) * 0.62;
      const dz = Math.max(0.22, z - camZ);
      const scale = fov / dz;
      const sx = centerX + x * scale;
      const sy = horizonY + (camY - y) * scale * 0.78;
      return { sx, sy, scale };
    };

    const resetServe = (server: 'player' | 'ai') => {
      serving = true;
      serveDelayTimer = 0.85;
      rallyCount = 0;
      ball = {
        x: server === 'player' ? clamp(pX, -0.55, 0.55) : clamp(aiX, -0.5, 0.5),
        y: 0.42,
        z: server === 'player' ? 0.16 : TABLE_LEN - 0.16,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinY: 0,
        isSmash: false,
        bouncedOnNear: false,
        bouncedOnFar: false,
        lastHitter: server,
        trail: [],
      };
    };

    const launchServe = () => {
      if (!serving || finished || paused) return;
      const cfg = LEVELS[levelIdx];
      serving = false;
      const fromPlayer = ball.lastHitter === 'player';
      if (fromPlayer) {
        ball.vz = cfg.baseBallSpeed * 0.92;
        ball.vy = 1.38;
        ball.vx = clamp(-ball.x * 0.45 + pVx * 0.32, -0.95, 0.95);
        ball.spinX = clamp(pVx * 0.7, -1.8, 1.8);
        ball.spinY = 0.4;
        ball.bouncedOnNear = true;
        ball.bouncedOnFar = false;
        pSwingTimer = 0.2;
        host.audio.playPluck(true);
      } else {
        ball.vz = -cfg.baseBallSpeed * 0.92;
        ball.vy = 1.42;
        ball.vx = (Math.random() - 0.5) * 0.85;
        ball.spinX = (Math.random() - 0.5) * cfg.aiSpinAmp;
        ball.spinY = 0.35;
        ball.bouncedOnFar = true;
        ball.bouncedOnNear = false;
        aiSwingTimer = 0.22;
        host.audio.playPluck(false);
      }
    };

    const triggerPlayerSmashSwing = () => {
      if (finished || paused) return;
      if (serving && ball.lastHitter === 'player') {
        launchServe();
        return;
      }
      if (pSwingCooldown > 0) return;
      pSwingTimer = 0.24;
      pSwingCooldown = 0.3;
      host.audio.playServo(1.55);
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const smashBtn = document.createElement('button');
      smashBtn.type = 'button';
      smashBtn.className = 'deck-ctrl-btn is-gold';
      smashBtn.textContent = '玉琮烈焰暴扣 / 发球 (Space)';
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
      smashCount = 0;
      smashEnergy = 35;
      hitStopTimer = 0;
      shakeMag = 0;
      pointBanner = '';
      pointBannerTimer = 0;
      pX = 0;
      pY = 0.32;
      pTargetX = 0;
      pTargetY = 0.32;
      aiX = 0;
      aiY = 0.34;
      resetServe('player');

      host.hud.setMetrics([
        { id: 'score', label: `国球比分 (先${cfg.winPoints}胜)`, value: '我 0 : 0 AI', ratio: 0.5, status: 'info' },
        { id: 'rally', label: '当前相持 / 最高', value: '0 板 · 0 最高', ratio: 0, status: 'info' },
        { id: 'speed', label: '瞬时球速 / 侧旋', value: '0 km/h', ratio: 0, status: 'info' },
        { id: 'smash', label: '玉琮暴扣蓄能', value: '35%', ratio: 0.35, status: 'nominal' },
      ]);
      mountDeck();
      host.hud.pushToast(`${cfg.name} 开赛！横向甩拍拉出弧圈球，触球按左键/Space 轰出烈焰暴扣！`, 'info', '玉琮开拍');
    };

    const awardPoint = (winner: 'player' | 'ai', reason: string) => {
      const cfg = LEVELS[levelIdx];
      if (winner === 'player') {
        playerScore++;
        pointBanner = `得分! ${reason}`;
        pointBannerColor = '#34d399';
        host.audio.playSuccess();
      } else {
        aiScore++;
        pointBanner = `失分 · ${reason}`;
        pointBannerColor = '#fb7185';
        host.audio.playWarning();
      }
      pointBannerTimer = 1.15;
      host.hud.pushToast(pointBanner, winner === 'player' ? 'nominal' : 'caution', '回合结算');

      if (playerScore >= cfg.winPoints || aiScore >= cfg.winPoints) {
        finished = true;
        const won = playerScore >= cfg.winPoints;
        const margin = playerScore - aiScore;
        const score = Math.max(
          150,
          (won ? 700 : 200) + playerScore * 110 + maxRally * 35 + smashCount * 75 + margin * 60
        );
        let stars: 0 | 1 | 2 | 3 = 0;
        if (won) {
          stars = 1;
          if (margin >= 2 || smashCount >= 2) stars = 2;
          if (margin >= 3 && (smashCount >= 3 || maxRally >= 6)) stars = 3;
        }
        host.completeLevel({
          levelIndex: levelIdx,
          won,
          stars,
          score,
          summary: won
            ? `在杭州拱墅“玉琮”国球中心以 ${playerScore}:${aiScore} 击败人形 AI！最长相持 ${maxRally} 板，烈焰暴扣 ${smashCount} 次！`
            : `以 ${playerScore}:${aiScore} 惜败 AI 冠军机！善用横向甩拍弧圈与左键暴扣调动对手再战！`,
          metrics: [
            { label: '终场比分', value: `我方 ${playerScore} : ${aiScore} AI` },
            { label: '最长多拍相持', value: `${maxRally} 板` },
            { label: '烈焰暴扣次数', value: `${smashCount} 次` },
            { label: '胜负赛制', value: `先夺 ${cfg.winPoints} 分` },
          ],
          scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['yh-stereo-track'],
        });
        return;
      }

      resetServe(winner === 'player' ? 'ai' : 'player');
    };

    const predictLandingOnNear = (): { x: number; z: number } | null => {
      if (ball.vz >= -0.1 || serving) return null;
      // Fast forward Euler integration for stereo-vision target ring!
      let sx = ball.x;
      let sy = ball.y;
      let sz = ball.z;
      let svx = ball.vx;
      let svy = ball.vy;
      let svz = ball.vz;
      for (let i = 0; i < 45; i++) {
        const step = 0.025;
        svx += ball.spinX * Math.abs(svz) * 0.42 * step;
        svy -= (GRAVITY + ball.spinY * 1.4) * step;
        sx += svx * step;
        sy += svy * step;
        sz += svz * step;
        if (sy <= 0.02 && sz <= NET_Z && sz >= -0.1) {
          return { x: sx, z: sz };
        }
        if (sz < -0.25) break;
      }
      return null;
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 24);
      pointBannerTimer = Math.max(0, pointBannerTimer - dt);
      pSwingTimer = Math.max(0, pSwingTimer - dt);
      pSwingCooldown = Math.max(0, pSwingCooldown - dt);
      aiSwingTimer = Math.max(0, aiSwingTimer - dt);
      particles.update(dt);

      if (hitStopTimer > 0) {
        hitStopTimer = Math.max(0, hitStopTimer - dt);
        return;
      }

      // Keyboard nudging in addition to silky mouse paddle control
      if (keys.left) pTargetX -= 2.3 * dt;
      if (keys.right) pTargetX += 2.3 * dt;
      if (keys.up) pTargetY += 1.4 * dt;
      if (keys.down) pTargetY -= 1.4 * dt;
      pTargetX = clamp(pTargetX, -1.22, 1.22);
      pTargetY = clamp(pTargetY, 0.14, 0.75);

      const prevPX = pX;
      pX = lerp(pX, pTargetX, clamp(dt * 20, 0, 1));
      pY = lerp(pY, pTargetY, clamp(dt * 18, 0, 1));
      pVx = lerp(pVx, (pX - prevPX) / Math.max(0.008, dt), clamp(dt * 14, 0, 1));

      if (serving) {
        serveDelayTimer -= dt;
        if (ball.lastHitter === 'player') {
          ball.x = clamp(pX, -0.7, 0.7);
          ball.y = 0.36 + Math.sin(simTime * 7) * 0.05;
        }
        if (serveDelayTimer <= 0) {
          launchServe();
        }
        return;
      }

      // Ball 3D Aerodynamics with Magnus Curve (Sidespin & Topspin!)
      ball.vx += ball.spinX * Math.abs(ball.vz) * 0.42 * dt;
      ball.vy -= (GRAVITY + ball.spinY * 1.45) * dt;
      const prevZ = ball.z;
      const prevY = ball.y;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;

      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
      if (ball.trail.length > (ball.isSmash ? 18 : 11)) ball.trail.shift();

      // Table Surface Bounce
      if (prevY >= 0 && ball.y <= 0.025 && ball.vy < 0) {
        const onTable =
          Math.abs(ball.x) <= TABLE_HALF_W + 0.05 && ball.z >= -0.02 && ball.z <= TABLE_LEN + 0.02;
        if (onTable) {
          ball.y = 0.03;
          ball.vy = Math.max(1.22, Math.abs(ball.vy) * 0.86);
          // Topspin forward kick + sidespin table bite!
          ball.vx += ball.spinX * 0.24;
          if (ball.z < NET_Z) {
            if (ball.bouncedOnNear) {
              awardPoint('ai', '本方二次弹跳未接回');
              return;
            }
            ball.bouncedOnNear = true;
          } else {
            if (ball.bouncedOnFar) {
              awardPoint('player', 'AI 未及时回球!');
              return;
            }
            ball.bouncedOnFar = true;
          }
          host.audio.playFootstep(0.35);
          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, 0, ball.z, w, h);
          particles.spawn({ x: pr.sx, y: pr.sy, vx: 0, vy: 0, life: 0.24, size: 14, color: '#38bdf8', kind: 'ring' });
        } else {
          // Out of bounds!
          if (ball.lastHitter === 'player') {
            awardPoint(ball.bouncedOnFar ? 'player' : 'ai', ball.bouncedOnFar ? '大角度弧圈界外制胜!' : '回球出界');
          } else {
            awardPoint(ball.bouncedOnNear ? 'ai' : 'player', ball.bouncedOnNear ? '对手角度刁钻得分' : 'AI 回球出界!');
          }
          return;
        }
      }

      // Player Paddle Intercept Zone (z crossing 0.14 .. -0.18 while coming toward player)
      if (ball.vz < 0 && prevZ >= -0.16 && ball.z <= 0.16 && ball.z >= -0.22) {
        const hitDistX = Math.abs(ball.x - pX);
        const hitDistY = Math.abs(ball.y - pY);
        const reachX = pSwingTimer > 0 ? 0.34 : 0.27;
        const reachY = 0.42;

        if (hitDistX <= reachX && hitDistY <= reachY) {
          // PLAYER HIT!
          const isPowerSmash = pSwingTimer > 0 && (smashEnergy >= 45 || ball.y > 0.26);
          const fullFlame = isPowerSmash && smashEnergy >= 80;
          rallyCount++;
          maxRally = Math.max(maxRally, rallyCount);
          smashEnergy = fullFlame ? 10 : clamp(smashEnergy + (isPowerSmash ? 14 : 24), 0, 100);

          const spdBoost = 1 + Math.min(0.45, rallyCount * 0.05) + (fullFlame ? 0.42 : isPowerSmash ? 0.22 : 0);
          const outVz = cfg.baseBallSpeed * spdBoost;

          // Aim based on paddle hit offset + lateral flick velocity!
          const offsetAim = (ball.x - pX) * 2.2;
          const flickSpin = clamp(pVx * 0.55, -2.4, 2.4);
          // Compute vx so ball reliably lands inside opponent's table unless extremely wild
          const targetFarX = clamp(ball.x * 0.4 + offsetAim * 0.65 + pVx * 0.18, -0.92, 0.92);
          const flightT = (TABLE_LEN * 0.78) / outVz;
          const curveComp = flickSpin * outVz * 0.42 * flightT * 0.45;
          ball.vx = clamp((targetFarX - ball.x) / flightT - curveComp, -2.6, 2.6);
          ball.vz = outVz;
          ball.vy = fullFlame ? 0.92 : isPowerSmash ? 1.15 : 1.48;
          ball.spinX = flickSpin;
          ball.spinY = isPowerSmash ? 1.1 : 0.55;
          ball.isSmash = isPowerSmash;
          ball.lastHitter = 'player';
          ball.bouncedOnNear = true;
          ball.bouncedOnFar = false;

          // Roll slight error margin for AI opponent when player pulls off a nasty curve or flame smash!
          const trickFactor = Math.abs(flickSpin) * 0.12 + (fullFlame ? 0.36 : isPowerSmash ? 0.18 : 0);
          aiAimOffset =
            Math.random() < cfg.aiErrorChance + trickFactor
              ? (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.22)
              : 0;

          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, ball.y, ball.z, w, h);
          if (isPowerSmash) {
            smashCount++;
            hitStopTimer = fullFlame ? 0.075 : 0.045;
            shakeMag = fullFlame ? 10 : 6;
            host.audio.playParry(true);
            particles.burst(pr.sx, pr.sy, fullFlame ? 20 : 12, fullFlame ? '#fde047' : '#fb923c', 220, 4.5, 0.48, 80);
            particles.popText(pr.sx, pr.sy - 32, fullFlame ? '玉琮烈焰暴扣!!' : '极速抽杀!', '#fde047', fullFlame ? 18 : 15);
            if (fullFlame) {
              host.hud.pushToast('满能【玉琮烈焰暴扣】触发！时速飙升破 135 km/h 压迫 AI 死角！', 'nominal', '满能绝杀');
            }
          } else {
            host.audio.playPluck(true);
            particles.burst(pr.sx, pr.sy, 7, Math.abs(flickSpin) > 0.9 ? '#2dd4bf' : '#38bdf8', 130, 3, 0.35, 60);
            if (Math.abs(flickSpin) > 1.05) {
              particles.popText(pr.sx, pr.sy - 26, '香蕉弧圈!', '#2dd4bf', 14);
            }
          }
        }
      }

      // AI Humanoid Tracking & Return at Far Baseline (z ≈ 2.55)
      const desiredAiX = clamp(ball.x + aiAimOffset, -1.05, 1.05);
      aiX = lerp(aiX, desiredAiX, clamp(dt * cfg.aiSpeed * 2.1, 0, 1));
      aiY = lerp(aiY, clamp(ball.y, 0.2, 0.65), clamp(dt * 6, 0, 1));

      if (ball.vz > 0 && ball.z >= TABLE_LEN - 0.14 && ball.z <= TABLE_LEN + 0.22) {
        if (Math.abs(ball.x - aiX) <= 0.26) {
          // AI RETURNS!
          rallyCount++;
          maxRally = Math.max(maxRally, rallyCount);
          aiSwingTimer = 0.22;
          const outVz = -(cfg.baseBallSpeed * (1 + Math.min(0.4, rallyCount * 0.045)));
          const targetNearX = (Math.random() - 0.5) * 1.45;
          const aiSpin = (Math.random() - 0.5) * 2 * cfg.aiSpinAmp;
          const flightT = (TABLE_LEN * 0.8) / Math.abs(outVz);
          const curveComp = aiSpin * Math.abs(outVz) * 0.42 * flightT * 0.45;
          ball.vx = clamp((targetNearX - ball.x) / flightT - curveComp, -2.2, 2.2);
          ball.vz = outVz;
          ball.vy = 1.46;
          ball.spinX = aiSpin;
          ball.spinY = 0.45;
          ball.isSmash = false;
          ball.lastHitter = 'ai';
          ball.bouncedOnFar = true;
          ball.bouncedOnNear = false;
          host.audio.playPluck(false);
          const { width: w, height: h } = canvasHandle.getSize();
          const pr = project3D(ball.x, ball.y, ball.z, w, h);
          particles.burst(pr.sx, pr.sy, 7, '#fb7185', 110, 3, 0.32, 60);
        }
      }

      // Past baselines -> score point!
      if (ball.z < -0.34) {
        awardPoint('ai', '未能截击来球');
        return;
      } else if (ball.z > TABLE_LEN + 0.34) {
        awardPoint(ball.bouncedOnFar ? 'player' : 'ai', ball.bouncedOnFar ? 'AI 扑救不及！制胜分!' : '球飞过远端出界');
        return;
      }

      // Update HUD Telemetry
      const kmh = Math.round(Math.hypot(ball.vx, ball.vy, ball.vz) * 34);
      const scoreSt: MetricStatus = playerScore > aiScore ? 'nominal' : playerScore < aiScore ? 'caution' : 'info';
      host.hud.updateMetric('score', {
        value: `我 ${playerScore} : ${aiScore} AI`,
        ratio: clamp((playerScore + 1) / (playerScore + aiScore + 2), 0.15, 0.85),
        status: scoreSt,
      });
      host.hud.updateMetric('rally', {
        value: `${rallyCount} 板 · ${maxRally} 最高`,
        ratio: clamp(rallyCount / 10, 0, 1),
        status: rallyCount >= 5 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('speed', {
        value: `${kmh} km/h`,
        ratio: clamp(kmh / 145, 0, 1),
        status: ball.isSmash ? 'caution' : 'info',
      });
      host.hud.updateMetric('smash', {
        value: smashEnergy >= 80 ? '满能烈焰暴扣!' : `${Math.round(smashEnergy)}%`,
        ratio: smashEnergy / 100,
        status: smashEnergy >= 80 ? 'nominal' : 'info',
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

      // 1. Draw Far AI Humanoid Ping-Pong Master behind the table!
      const aiBase = project3D(aiX, 0.0, TABLE_LEN + 0.22, w, h);
      const aiScale = aiBase.scale / 210;
      ctx.save();
      ctx.translate(aiBase.sx, aiBase.sy);
      ctx.scale(aiScale, aiScale);
      // Humanoid Torso & Head
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-24, -108, 48, 56, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, -128, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.stroke();
      // AI Glowing Red Racket Swinging
      const swingRot = aiSwingTimer > 0 ? Math.sin(aiSwingTimer * 24) * 0.7 : 0;
      ctx.save();
      ctx.translate(28, -82);
      ctx.rotate(swingRot);
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(10, -8, 15, 18, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // 2. Draw 3D Perspective Asian Games Ping-Pong Table!
      const pFL = project3D(-TABLE_HALF_W, 0, 0, w, h);
      const pFR = project3D(TABLE_HALF_W, 0, 0, w, h);
      const pBL = project3D(-TABLE_HALF_W, 0, TABLE_LEN, w, h);
      const pBR = project3D(TABLE_HALF_W, 0, TABLE_LEN, w, h);

      // Table Under-Apron / Legs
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

      // Luminous Sapphire-Blue Asian Games Tabletop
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

      // Crisp White Sidelines + Center Doubles Line
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const cNear = project3D(0, 0, 0, w, h);
      const cFar = project3D(0, 0, TABLE_LEN, w, h);
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cFar.sx, cFar.sy);
      ctx.lineTo(cNear.sx, cNear.sy);
      ctx.stroke();

      // 3. Draw 3D Center Net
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

      // 4. Stereo-Vision Landing Prediction Ring (Physics X-Ray V)
      if (physicsOverlay) {
        const pred = predictLandingOnNear();
        if (pred) {
          const pp = project3D(pred.x, 0.01, pred.z, w, h);
          const rx = 0.14 * pp.scale;
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy, rx, rx * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(45, 212, 191, 0.18)';
          ctx.fill();
        }
      }

      // 5. Ball Table Shadow + 3D Neon Curved Trail + Ball Sphere!
      if (Math.abs(ball.x) <= TABLE_HALF_W + 0.3 && ball.z >= -0.1 && ball.z <= TABLE_LEN + 0.1) {
        const sh = project3D(ball.x, 0.005, ball.z, w, h);
        const sr = clamp(0.055 * sh.scale, 3, 18);
        ctx.fillStyle = 'rgba(3, 8, 20, 0.52)';
        ctx.beginPath();
        ctx.ellipse(sh.sx, sh.sy, sr, sr * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (ball.trail.length > 1) {
        const trailCol = ball.isSmash
          ? 'rgba(253, 224, 71, 0.72)'
          : Math.abs(ball.spinX) > 0.85
          ? 'rgba(45, 212, 191, 0.65)'
          : 'rgba(251, 146, 60, 0.55)';
        ctx.strokeStyle = trailCol;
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

      const bp = project3D(ball.x, ball.y, ball.z, w, h);
      const br = clamp(0.045 * bp.scale, 5.5, 22);
      drawAdditiveGlow(ctx, bp.sx, bp.sy, br * 2.3, ball.isSmash ? '253, 224, 71' : '251, 146, 60', 0.55);
      ctx.fillStyle = ball.isSmash ? '#fef08a' : '#fff7ed';
      ctx.strokeStyle = ball.isSmash ? '#f97316' : '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bp.sx, bp.sy, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 6. Player Translucent Holographic Carbon Paddle + Articulated Wrist!
      const padPos = project3D(pX, pY, 0.02, w, h);
      const padR = clamp(0.165 * padPos.scale, 28, 52);
      const tilt = clamp(pVx * 0.22, -0.48, 0.48);
      const isSwinging = pSwingTimer > 0;

      ctx.save();
      ctx.translate(padPos.sx, padPos.sy);
      ctx.rotate(tilt + (isSwinging ? -0.35 : 0));

      if (isSwinging || smashEnergy >= 80) {
        drawAdditiveGlow(ctx, 0, 0, padR * 1.45, smashEnergy >= 80 ? '253, 224, 71' : '45, 212, 191', isSwinging ? 0.65 : 0.28);
      }

      // Robotic carbon paddle handle
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8, padR * 0.72, 16, padR * 0.85, 5);
      ctx.fill();
      ctx.stroke();

      // Translucent rubber face so you ALWAYS see the incoming ball clearly!
      ctx.fillStyle = isSwinging
        ? 'rgba(251, 191, 36, 0.52)'
        : smashEnergy >= 80
        ? 'rgba(251, 146, 60, 0.36)'
        : 'rgba(45, 212, 191, 0.30)';
      ctx.strokeStyle = isSwinging ? '#fde047' : smashEnergy >= 80 ? '#fb923c' : '#2dd4bf';
      ctx.lineWidth = isSwinging ? 3.5 : 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, padR * 0.92, padR, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sweet-spot crosshair
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, padR * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Point / Serve Prompt Banner
      if (pointBannerTimer > 0) {
        const cx = Math.round((w - 304) * 0.50);
        const cy = Math.round(h * 0.22);
        ctx.fillStyle = 'rgba(5, 13, 24, 0.88)';
        ctx.strokeStyle = pointBannerColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(cx - 175, cy - 24, 350, 48, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pointBannerColor;
        ctx.font = '800 18px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pointBanner, cx, cy + 6);
      } else if (serving && ball.lastHitter === 'player') {
        const cx = Math.round((w - 304) * 0.50);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 15px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('我方发球 · 点击左键 / Space 立即发球!', cx, Math.round(h * 0.22));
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
      pTargetX = clamp((mx - centerX) / halfSpan, -1.22, 1.22);
      pTargetY = clamp(0.68 - ((my - h * 0.38) / (h * 0.48)) * 0.56, 0.14, 0.72);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished || e.button !== 0) return;
      triggerPlayerSmashSwing();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (e.code === 'Space' && !e.repeat) {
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
