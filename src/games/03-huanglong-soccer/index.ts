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
import { drawMechaPaw, drawQuadrupedTopChassisSprite } from '../../core/mecha-sprites';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';

type Role = 'player' | 'keeper' | 'striker' | 'defender';

interface SoccerDog {
  id: number;
  team: 'blue' | 'red';
  role: Role;
  number: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  gaitPhase: number;
  dashTimer: number;
  dashCd: number;
  stunTimer: number;
  kickCd: number;
}

interface SoccerLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  teamSize: 1 | 2 | 3;
  matchSec: number;
  aiSpeed: number;
  aiAggro: number;
  targetGoals: number;
}

const LEVELS: SoccerLevel[] = [
  {
    name: '黄龙热身赛 · 1v1 极速单挑',
    subtitle: '教学 · 全向横移与蓄力香蕉球',
    objective: '65 秒内击败红方四足对手！靠近足球按住 Space/左键 蓄力爆射，带侧移可踢出拐弯香蕉世界波！',
    codexId: 'hl-holonomic-gait',
    teamSize: 1,
    matchSec: 65,
    aiSpeed: 215,
    aiAggro: 0.78,
    targetGoals: 3,
  },
  {
    name: '浙大杯公开赛 · 2v2 双犬传切',
    subtitle: '标准 · 门将协防与呼唤传球(E)',
    objective: '与我方智能门将四足犬联手赢下 2v2 比赛！按 E 磁吸停球或呼叫队友直塞传球，Shift 涡轮抢断！',
    codexId: 'hl-kick-magnus',
    teamSize: 2,
    matchSec: 75,
    aiSpeed: 248,
    aiAggro: 0.92,
    targetGoals: 4,
  },
  {
    name: '亚运机甲总决赛 · 3v3 巅峰对决',
    subtitle: '硬核 · 全场高压多机 RoboCup 博弈',
    objective: '在 3v3 高强度 RoboCup 巅峰赛中率领杭州蓝队取胜！善用涡轮抢断、二过一传切与满蓄力弧线绝杀！',
    codexId: 'hl-robocup-role',
    teamSize: 3,
    matchSec: 85,
    aiSpeed: 278,
    aiAggro: 1.05,
    targetGoals: 4,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'hl-holonomic-gait': {
    title: '四足全向横移步态与急停变向力控',
    gameAction: '你用 WASD 操控四足机器狗无死角横移卡位并借 Shift 涡轮瞬间抢断，完全不受汽车转弯半径约束。',
    realRobotFact: '四足通过髋外展/内收与对角迈步解耦控制，可实现任意角度全向平滑移动与 0.35 秒内高速急停变向。',
    realData: '全向解耦 (v_x, v_y, ω_z) ｜ 急停制动 < 0.35 s',
    codexId: 'hl-holonomic-gait',
  },
  'hl-kick-magnus': {
    title: '蓄力射门冲量控制与马格努斯香蕉球',
    gameAction: '你一边侧向带球一边蓄满力松手爆射，让足球带着强烈侧旋划出弧线绕过对手门将直挂死角！',
    realRobotFact: '浙江大学 ZJUNlict 等 RoboCup 世界冠军队通过高速击球机构叠加侧向摩擦自旋，利用马格努斯效应踢出绕障弧线球。',
    realData: '射门初速 8–14 m/s ｜ 马格努斯偏转力 F_M = S(ω × v)',
    codexId: 'hl-kick-magnus',
  },
  'hl-robocup-role': {
    title: 'RoboCup 多机动态角色分配与传切协同',
    gameAction: '你在 2v2/3v3 赛场通过呼唤直塞(E)与无球跑位，与自主协防队友打出流畅的机器人足球团队配合！',
    realRobotFact: 'RoboCup 冠军系统每 20 ms 基于实时球速矢量动态分配门将、盯防后卫与插上前锋角色，实现高效传切。',
    realData: '角色重分配周期 20 ms ｜ 杭州浙大多次斩获 RoboCup 世界冠军',
    codexId: 'hl-robocup-role',
  },
};

export const huanglongSoccerMeta: GameMeta = {
  id: 'huanglong-soccer',
  number: '03',
  shortTitle: '黄龙球王',
  title: '黄龙球王 · 四足机甲足球赛',
  enTitle: 'HUANGLONG ROBOCUP',
  landmark: '杭州黄龙体育场 · 浙大 RoboCup',
  robotType: '全向竞技四足机器狗',
  genre: '实时物理 2v2/3v3 机甲足球',
  tagline: '致敬浙大 RoboCup 世界冠军传奇！在杭州黄龙亚运绿茵场操控全向四足前锋犬，涡轮抢断、磁吸停球、蓄力爆射香蕉世界波！',
  accent: '#34d399',
  controlsHint: 'WASD / 方向键全向疾跑 ｜ 按住 Space 或鼠标左键蓄力爆射（侧移拉出香蕉弧线！）｜ Shift / 右键涡轮抢断 ｜ E 磁吸停球 / 呼唤队友传球',
  briefingSteps: [
    {
      title: '全向疾跑 + 涡轮冲撞抢断',
      desc: '用 WASD 灵活卡位带球，按 Shift（或鼠标右键）爆发涡轮冲刺，撞开红方防守犬瞬间断球反击！',
    },
    {
      title: '蓄力爆射 + 马格努斯香蕉世界波',
      desc: '靠近足球按住 Space（或左键）蓄力，松手瞬间朝鼠标/面朝方向爆射！横移时射门更可带出弧线香蕉球！',
    },
    {
      title: '按 E 磁吸停球 / 呼叫队友直塞',
      desc: '足球高速滚来时按 E 稳定停球；2v2/3v3 队友持球时按 E，AI 队友会立刻给你送出精准直塞助攻！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['hl-holonomic-gait', 'hl-kick-magnus', 'hl-robocup-role'],
};

export const huanglongSoccerGame: GameModule = {
  meta: huanglongSoccerMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    // Logical pitch coordinates (1000 x 560) mapped cleanly into safe viewport box!
    const PW = 1000;
    const PH = 560;
    const GOAL_H = 176;
    const GOAL_TOP = (PH - GOAL_H) * 0.5;
    const GOAL_BOT = GOAL_TOP + GOAL_H;
    const DOG_R = 20;
    const BALL_R = 13;

    let dogs: SoccerDog[] = [];
    let ball = { x: PW * 0.5, y: PH * 0.5, vx: 0, vy: 0, spin: 0, trail: [] as { x: number; y: number }[] };

    let blueScore = 0;
    let redScore = 0;
    let timeLeft = 65;
    let goalFreezeTimer = 0;
    let goalBanner = '';
    let goalBannerColor = '#34d399';
    let shakeMag = 0;
    let shotsOnGoal = 0;
    let tacklesWon = 0;

    // Player controls
    const keys = { up: false, down: false, left: false, right: false };
    let chargingKick = false;
    let kickCharge = 0; // 0..1
    let mousePitch: { x: number; y: number; active: boolean } = { x: PW * 0.8, y: PH * 0.5, active: false };
    let magnetTimer = 0;

    const getPitchTransform = (w: number, h: number) => {
      const safeLeft = 24;
      const safeRight = Math.max(safeLeft + 420, w - 314);
      const safeTop = 102;
      const safeBottom = Math.max(safeTop + 260, h - 210);
      const availW = safeRight - safeLeft;
      const availH = safeBottom - safeTop;
      const scale = Math.min(availW / (PW + 64), availH / (PH + 24));
      const drawW = PW * scale;
      const drawH = PH * scale;
      const ox = Math.round(safeLeft + (availW - drawW) * 0.5);
      const oy = Math.round(safeTop + (availH - drawH) * 0.5);
      return { scale, ox, oy, drawW, drawH };
    };

    const spawnTeams = (teamSize: 1 | 2 | 3) => {
      dogs = [];
      let id = 1;
      // Blue Team (Player + optional Keeper + Defender/Wing)
      dogs.push({
        id: id++,
        team: 'blue',
        role: 'player',
        number: '10',
        x: PW * 0.34,
        y: PH * 0.5,
        vx: 0,
        vy: 0,
        angle: 0,
        gaitPhase: 0,
        dashTimer: 0,
        dashCd: 0,
        stunTimer: 0,
        kickCd: 0,
      });
      if (teamSize >= 2) {
        dogs.push({
          id: id++,
          team: 'blue',
          role: 'keeper',
          number: '01',
          x: 74,
          y: PH * 0.5,
          vx: 0,
          vy: 0,
          angle: 0,
          gaitPhase: 1,
          dashTimer: 0,
          dashCd: 0,
          stunTimer: 0,
          kickCd: 0,
        });
      }
      if (teamSize >= 3) {
        dogs.push({
          id: id++,
          team: 'blue',
          role: 'striker',
          number: '07',
          x: PW * 0.28,
          y: PH * 0.25,
          vx: 0,
          vy: 0,
          angle: 0,
          gaitPhase: 2,
          dashTimer: 0,
          dashCd: 0,
          stunTimer: 0,
          kickCd: 0,
        });
      }

      // Red Team (Rivals)
      dogs.push({
        id: id++,
        team: 'red',
        role: teamSize === 1 ? 'striker' : 'keeper',
        number: teamSize === 1 ? '09' : '01',
        x: teamSize === 1 ? PW * 0.66 : PW - 74,
        y: PH * 0.5,
        vx: 0,
        vy: 0,
        angle: Math.PI,
        gaitPhase: 0.5,
        dashTimer: 0,
        dashCd: 0,
        stunTimer: 0,
        kickCd: 0,
      });
      if (teamSize >= 2) {
        dogs.push({
          id: id++,
          team: 'red',
          role: 'striker',
          number: '09',
          x: PW * 0.66,
          y: PH * 0.5,
          vx: 0,
          vy: 0,
          angle: Math.PI,
          gaitPhase: 1.5,
          dashTimer: 0,
          dashCd: 0,
          stunTimer: 0,
          kickCd: 0,
        });
      }
      if (teamSize >= 3) {
        dogs.push({
          id: id++,
          team: 'red',
          role: 'defender',
          number: '04',
          x: PW * 0.72,
          y: PH * 0.76,
          vx: 0,
          vy: 0,
          angle: Math.PI,
          gaitPhase: 2.5,
          dashTimer: 0,
          dashCd: 0,
          stunTimer: 0,
          kickCd: 0,
        });
      }
    };

    const resetKickoff = () => {
      const cfg = LEVELS[levelIdx];
      spawnTeams(cfg.teamSize);
      ball = { x: PW * 0.5, y: PH * 0.5, vx: 0, vy: 0, spin: 0, trail: [] };
      chargingKick = false;
      kickCharge = 0;
    };

    const getPlayer = (): SoccerDog => dogs[0];

    const triggerDash = () => {
      if (finished || paused || goalFreezeTimer > 0) return;
      const p = getPlayer();
      if (p.dashCd > 0) return;
      p.dashTimer = 0.24;
      p.dashCd = 1.35;
      const dirX = Math.cos(p.angle);
      const dirY = Math.sin(p.angle);
      p.vx = dirX * 590;
      p.vy = dirY * 590;
      shakeMag = 4;
      host.audio.playServo(1.5);
      particles.burst(p.x - dirX * 16, p.y - dirY * 16, 10, '#2dd4bf', 180, 4, 0.36, 0);
    };

    const triggerMagnetOrPass = () => {
      if (finished || paused || goalFreezeTimer > 0) return;
      const p = getPlayer();
      magnetTimer = 0.55;
      host.audio.playSwitch();

      // Check if an AI blue teammate is close to the ball -> trigger crisp lead pass to player!
      const mate = dogs.find(
        (d) => d.team === 'blue' && d.role !== 'player' && dist(d.x, d.y, ball.x, ball.y) < 76
      );
      if (mate) {
        const ang = Math.atan2(p.y + p.vy * 0.25 - ball.y, p.x + p.vx * 0.25 - ball.x);
        ball.vx = Math.cos(ang) * 540;
        ball.vy = Math.sin(ang) * 540;
        ball.spin = 0;
        host.audio.playBolt();
        particles.popText(mate.x, mate.y - 26, '精准直塞!', '#38bdf8', 13);
        host.hud.pushToast('蓝方 AI 队友收到指令，已为你送出精准直塞助攻！', 'nominal', 'RoboCup 传切');
      } else if (dist(p.x, p.y, ball.x, ball.y) < 72) {
        ball.vx *= 0.28;
        ball.vy *= 0.28;
        ball.spin *= 0.2;
        particles.popText(ball.x, ball.y - 22, '磁吸稳停', '#99f6e4', 12);
      }
    };

    const releaseKick = () => {
      if (!chargingKick || finished || paused) return;
      chargingKick = false;
      const power = clamp(0.38 + kickCharge * 0.62, 0.38, 1.0);
      kickCharge = 0;
      if (goalFreezeTimer > 0) return;

      const p = getPlayer();
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > DOG_R + BALL_R + 34) {
        host.audio.playHover();
        return;
      }

      // Aim direction toward mouse cursor if used, otherwise toward player facing / right goal
      let aimAng = p.angle;
      if (mousePitch.active) {
        aimAng = Math.atan2(mousePitch.y - ball.y, mousePitch.x - ball.x);
      }

      const speed = 440 + power * 430;
      ball.vx = Math.cos(aimAng) * speed;
      ball.vy = Math.sin(aimAng) * speed;

      // Impart realistic Magnus curve spin from player's lateral cross velocity!
      const cross = Math.cos(aimAng) * p.vy - Math.sin(aimAng) * p.vx;
      ball.spin = clamp(cross * 0.011 * power, -4.8, 4.8);

      shotsOnGoal++;
      shakeMag = power > 0.8 ? 8 : 4;
      host.audio.playParry(power > 0.78);
      particles.burst(ball.x, ball.y, power > 0.78 ? 16 : 9, power > 0.78 ? '#fbbf24' : '#34d399', 220, 4, 0.45, 0);
      if (Math.abs(ball.spin) > 1.6 && power > 0.72) {
        particles.popText(ball.x, ball.y - 26, '香蕉世界波!!', '#fde047', 16);
        host.hud.pushToast('强侧移叠加满蓄力！已触发马格努斯香蕉弧线爆射！', 'nominal', '香蕉弧线球');
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const kickBtn = document.createElement('button');
      kickBtn.type = 'button';
      kickBtn.className = 'deck-ctrl-btn is-gold';
      kickBtn.textContent = '按住蓄力爆射 (Space)';
      kickBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        chargingKick = true;
      });
      kickBtn.addEventListener('pointerup', () => releaseKick());
      kickBtn.addEventListener('pointerleave', () => {
        if (chargingKick) releaseKick();
      });
      deck.appendChild(kickBtn);

      const dashBtn = document.createElement('button');
      dashBtn.type = 'button';
      dashBtn.className = 'deck-ctrl-btn';
      dashBtn.textContent = '涡轮抢断 (Shift)';
      dashBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerDash();
      });
      deck.appendChild(dashBtn);

      const trapBtn = document.createElement('button');
      trapBtn.type = 'button';
      trapBtn.className = 'deck-ctrl-btn';
      trapBtn.textContent = '停球 / 呼唤传球 (E)';
      trapBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerMagnetOrPass();
      });
      deck.appendChild(trapBtn);
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;
      blueScore = 0;
      redScore = 0;
      timeLeft = cfg.matchSec;
      goalFreezeTimer = 0;
      goalBanner = '';
      shakeMag = 0;
      shotsOnGoal = 0;
      tacklesWon = 0;
      magnetTimer = 0;
      resetKickoff();

      host.hud.setMetrics([
        { id: 'score', label: '黄龙实时比分', value: '蓝 0 : 0 红', ratio: 0.5, status: 'info' },
        { id: 'time', label: '比赛剩余计时', value: `${cfg.matchSec} s`, ratio: 1, status: 'nominal' },
        { id: 'charge', label: '蓄力射门 / 涡轮', value: '就绪', ratio: 1, status: 'nominal' },
        { id: 'speed', label: '瞬时球速 / 自旋', value: '0 km/h', ratio: 0, status: 'info' },
      ]);
      mountDeck();
      host.hud.pushToast(`${cfg.name} 开哨！按住 Space/左键蓄力把球轰入右侧红方球门！`, 'info', '亚运开球');
    };

    const finishMatch = () => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const won = blueScore > redScore;
      const diff = blueScore - redScore;
      const pts = Math.max(100, (won ? 650 : 200) + blueScore * 160 + diff * 90 + tacklesWon * 35);
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (diff >= 2 || blueScore >= cfg.targetGoals) stars = 2;
        if (diff >= 3 || (blueScore >= cfg.targetGoals && redScore <= 1)) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: pts,
        summary: won
          ? `杭州蓝队 ${blueScore}:${redScore} 豪取黄龙机甲足球胜利！展现浙大 RoboCup 级统治力！`
          : `终场比分 ${blueScore}:${redScore} 惜败！善用 Shift 涡轮抢断与横移蓄力香蕉球再来一局！`,
        metrics: [
          { label: '终场比分', value: `杭州蓝 ${blueScore} : ${redScore} 对手红` },
          { label: '蓄力起脚次数', value: `${shotsOnGoal} 次` },
          { label: '涡轮抢断成功', value: `${tacklesWon} 次` },
          { label: '赛制', value: `${cfg.teamSize}v${cfg.teamSize}` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['hl-holonomic-gait'],
      });
    };

    const updateAiDog = (dog: SoccerDog, dt: number) => {
      const cfg = LEVELS[levelIdx];
      const isBlue = dog.team === 'blue';
      const ownGoalX = isBlue ? 56 : PW - 56;
      const oppGoalX = isBlue ? PW - 10 : 10;

      let tx = dog.x;
      let ty = dog.y;
      let wantKick = false;

      if (dog.role === 'keeper') {
        // Track ball Y smoothly along the goal mouth and clear if ball enters penalty box!
        tx = isBlue ? clamp(ball.x * 0.25, 42, 140) : clamp(PW - (PW - ball.x) * 0.25, PW - 140, PW - 42);
        ty = clamp(ball.y + ball.vy * 0.16, GOAL_TOP + 18, GOAL_BOT - 18);
        if (dist(dog.x, dog.y, ball.x, ball.y) < 115) {
          tx = ball.x;
          ty = ball.y;
          wantKick = true;
        }
      } else if (dog.role === 'defender') {
        // Stay between own goal and ball unless ball is in own half
        const inOwnHalf = isBlue ? ball.x < PW * 0.52 : ball.x > PW * 0.48;
        if (inOwnHalf) {
          tx = ball.x + (isBlue ? -24 : 24);
          ty = ball.y;
          wantKick = true;
        } else {
          tx = lerp(ownGoalX, ball.x, 0.45);
          ty = lerp(PH * 0.5, ball.y, 0.65);
        }
      } else {
        // Striker: get slightly behind ball relative to opponent goal so it drives shots toward goal!
        const angToGoal = Math.atan2(PH * 0.5 - ball.y, oppGoalX - ball.x);
        const behindX = ball.x - Math.cos(angToGoal) * 28;
        const behindY = ball.y - Math.sin(angToGoal) * 28;
        if (dist(dog.x, dog.y, ball.x, ball.y) < 48) {
          tx = ball.x;
          ty = ball.y;
          wantKick = true;
        } else {
          tx = behindX;
          ty = behindY;
        }
      }

      const dx = tx - dog.x;
      const dy = ty - dog.y;
      const d = Math.hypot(dx, dy);
      const maxSpd = cfg.aiSpeed * (dog.role === 'keeper' ? 1.05 : 1.0);
      if (d > 4) {
        dog.vx = lerp(dog.vx, (dx / d) * maxSpd, clamp(dt * 7.5, 0, 1));
        dog.vy = lerp(dog.vy, (dy / d) * maxSpd, clamp(dt * 7.5, 0, 1));
        dog.angle = Math.atan2(dog.vy, dog.vx);
      } else {
        dog.vx *= 0.85;
        dog.vy *= 0.85;
      }

      if (wantKick && dog.kickCd <= 0 && dist(dog.x, dog.y, ball.x, ball.y) < DOG_R + BALL_R + 10) {
        dog.kickCd = 0.72;
        const targetY = PH * 0.5 + (Math.random() - 0.5) * (GOAL_H * 0.7);
        const shotAng = Math.atan2(targetY - ball.y, oppGoalX - ball.x);
        const spd = (dog.role === 'keeper' ? 540 : 480) * cfg.aiAggro;
        ball.vx = Math.cos(shotAng) * spd;
        ball.vy = Math.sin(shotAng) * spd;
        ball.spin = (Math.random() - 0.5) * 1.8;
        host.audio.playFootstep(0.9);
        particles.burst(ball.x, ball.y, 6, isBlue ? '#38bdf8' : '#fb7185', 140, 3, 0.32, 0);
      }
    };

    const onGoalScored = (scorerTeam: 'blue' | 'red') => {
      if (scorerTeam === 'blue') {
        blueScore++;
        goalBanner = 'GOAL!! 杭州蓝队世界波破门!!';
        goalBannerColor = '#34d399';
        host.audio.playSuccess();
      } else {
        redScore++;
        goalBanner = '红方破门！迅速反击扳平！';
        goalBannerColor = '#fb7185';
        host.audio.playCritical();
      }
      goalFreezeTimer = 1.45;
      shakeMag = 12;
      particles.burst(ball.x, ball.y, 26, goalBannerColor, 280, 5, 0.75, 0);
      host.hud.pushToast(goalBanner, scorerTeam === 'blue' ? 'nominal' : 'critical', '进球快报');
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 22);
      particles.update(dt);

      if (goalFreezeTimer > 0) {
        goalFreezeTimer -= dt;
        if (goalFreezeTimer <= 0) {
          if (blueScore >= cfg.targetGoals + 2) {
            finishMatch();
            return;
          }
          resetKickoff();
        }
        return;
      }

      timeLeft = Math.max(0, timeLeft - dt);
      magnetTimer = Math.max(0, magnetTimer - dt);

      // Charge player kick
      if (chargingKick) {
        kickCharge = clamp(kickCharge + dt * 1.45, 0, 1);
      }

      // Player holonomic movement
      const p = getPlayer();
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.kickCd = Math.max(0, p.kickCd - dt);

      if (p.dashTimer <= 0 && p.stunTimer <= 0) {
        let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        const ilen = Math.hypot(ix, iy);
        const maxSpeed = chargingKick ? 255 : 335;
        if (ilen > 0) {
          ix /= ilen;
          iy /= ilen;
          p.vx = lerp(p.vx, ix * maxSpeed, clamp(dt * 11, 0, 1));
          p.vy = lerp(p.vy, iy * maxSpeed, clamp(dt * 11, 0, 1));
          p.angle = Math.atan2(iy, ix);
        } else {
          p.vx *= Math.pow(0.06, dt);
          p.vy *= Math.pow(0.06, dt);
        }
      }

      // Update AI dogs
      for (let i = 1; i < dogs.length; i++) {
        const d = dogs[i];
        d.dashCd = Math.max(0, d.dashCd - dt);
        d.dashTimer = Math.max(0, d.dashTimer - dt);
        d.stunTimer = Math.max(0, d.stunTimer - dt);
        d.kickCd = Math.max(0, d.kickCd - dt);
        if (d.stunTimer <= 0) updateAiDog(d, dt);
        else {
          d.vx *= Math.pow(0.08, dt);
          d.vy *= Math.pow(0.08, dt);
        }
      }

      // Integrate all dogs & clamp inside pitch
      for (const d of dogs) {
        d.x = clamp(d.x + d.vx * dt, DOG_R + 4, PW - DOG_R - 4);
        d.y = clamp(d.y + d.vy * dt, DOG_R + 4, PH - DOG_R - 4);
        d.gaitPhase += dt * (Math.hypot(d.vx, d.vy) * 0.055);
      }

      // Dog-vs-Dog elastic collisions + Turbo Tackle knockback!
      for (let i = 0; i < dogs.length; i++) {
        for (let j = i + 1; j < dogs.length; j++) {
          const a = dogs[i];
          const b = dogs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const minD = DOG_R * 2;
          if (d > 0.001 && d < minD) {
            const nx = dx / d;
            const ny = dy / d;
            const push = (minD - d) * 0.5;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;

            if (a.role === 'player' && a.dashTimer > 0 && b.team === 'red') {
              b.vx = nx * 420;
              b.vy = ny * 420;
              b.stunTimer = 0.55;
              tacklesWon++;
              shakeMag = 6;
              host.audio.playHit(0.95);
              particles.burst((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 10, '#2dd4bf', 180, 3.5, 0.35, 0);
              particles.popText(b.x, b.y - 24, '涡轮抢断!', '#2dd4bf', 13);
            }
          }
        }
      }

      // Magnetic soft dribble pull toward player bumper when E active
      if (magnetTimer > 0) {
        const dp = dist(p.x, p.y, ball.x, ball.y);
        if (dp < 88 && dp > 18) {
          const ang = Math.atan2(p.y + Math.sin(p.angle) * 26 - ball.y, p.x + Math.cos(p.angle) * 26 - ball.x);
          ball.vx = lerp(ball.vx, Math.cos(ang) * 260, dt * 8);
          ball.vy = lerp(ball.vy, Math.sin(ang) * 260, dt * 8);
        }
      }

      // Ball physics with TRUE Magnus lateral curve force!
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (Math.abs(ball.spin) > 0.05 && bSpd > 60) {
        // Perpendicular acceleration proportional to spin x velocity
        const perpX = -ball.vy / bSpd;
        const perpY = ball.vx / bSpd;
        const magnusA = ball.spin * bSpd * 0.42;
        ball.vx += perpX * magnusA * dt;
        ball.vy += perpY * magnusA * dt;
      }
      ball.spin *= Math.pow(0.45, dt);
      ball.vx *= Math.pow(0.46, dt);
      ball.vy *= Math.pow(0.46, dt);
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Ball trail
      if (bSpd > 140) {
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 14) ball.trail.shift();
      } else if (ball.trail.length > 0) {
        ball.trail.shift();
      }

      // Dog-Ball collisions (dribble / bump)
      for (const dog of dogs) {
        const dx = ball.x - dog.x;
        const dy = ball.y - dog.y;
        const d = Math.hypot(dx, dy);
        const minD = DOG_R + BALL_R;
        if (d > 0.001 && d < minD) {
          const nx = dx / d;
          const ny = dy / d;
          ball.x = dog.x + nx * (minD + 1);
          ball.y = dog.y + ny * (minD + 1);
          const dogSpd = Math.hypot(dog.vx, dog.vy);
          const impulse = Math.max(150, dogSpd * (dog.dashTimer > 0 ? 1.35 : 1.12));
          ball.vx = nx * impulse + dog.vx * 0.45;
          ball.vy = ny * impulse + dog.vy * 0.45;
          host.audio.playFootstep(0.5);
        }
      }

      // Pitch boundary & Goal checks
      if (ball.y < BALL_R) {
        ball.y = BALL_R;
        ball.vy = Math.abs(ball.vy) * 0.82;
      } else if (ball.y > PH - BALL_R) {
        ball.y = PH - BALL_R;
        ball.vy = -Math.abs(ball.vy) * 0.82;
      }

      const inGoalMouth = ball.y > GOAL_TOP + 6 && ball.y < GOAL_BOT - 6;
      if (ball.x < BALL_R) {
        if (inGoalMouth) {
          onGoalScored('red');
          return;
        }
        ball.x = BALL_R;
        ball.vx = Math.abs(ball.vx) * 0.82;
      } else if (ball.x > PW - BALL_R) {
        if (inGoalMouth) {
          onGoalScored('blue');
          return;
        }
        ball.x = PW - BALL_R;
        ball.vx = -Math.abs(ball.vx) * 0.82;
      }

      // Update HUD Telemetry
      const kmh = Math.round(Math.hypot(ball.vx, ball.vy) * 0.14);
      const scoreStatus: MetricStatus = blueScore > redScore ? 'nominal' : blueScore < redScore ? 'caution' : 'info';
      host.hud.updateMetric('score', {
        value: `蓝 ${blueScore} : ${redScore} 红`,
        ratio: clamp((blueScore + 1) / (blueScore + redScore + 2), 0.15, 0.85),
        status: scoreStatus,
      });
      host.hud.updateMetric('time', {
        value: `${Math.ceil(timeLeft)} s`,
        ratio: clamp(timeLeft / cfg.matchSec, 0, 1),
        status: timeLeft < 10 ? 'critical' : timeLeft < 22 ? 'caution' : 'nominal',
      });
      host.hud.updateMetric('charge', {
        value: chargingKick ? `蓄力 ${Math.round(kickCharge * 100)}%` : p.dashCd > 0 ? `冷却 ${p.dashCd.toFixed(1)}s` : '涡轮就绪',
        ratio: chargingKick ? kickCharge : clamp(1 - p.dashCd / 1.35, 0, 1),
        status: chargingKick ? 'caution' : p.dashCd <= 0 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('speed', {
        value: `${kmh} km/h`,
        ratio: clamp(kmh / 120, 0, 1),
        status: kmh > 75 ? 'nominal' : 'info',
      });

      if (timeLeft <= 0) {
        finishMatch();
      }
    };

    const drawDogTop = (ctx: CanvasRenderingContext2D, d: SoccerDog) => {
      const isBlue = d.team === 'blue';
      const primary = isBlue ? (d.role === 'player' ? '#2dd4bf' : '#38bdf8') : '#fb7185';
      const dark = isBlue ? '#0d2635' : '#36101b';

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);

      if (d.dashTimer > 0) {
        drawAdditiveGlow(ctx, -12, 0, 34, '45, 212, 191', 0.6);
      }

      // 4 animated striding volumetric quadruped paws
      const s1 = Math.sin(d.gaitPhase) * 7;
      const s2 = -s1;
      for (const [lx, ly] of [
        [12 + s1, -15],
        [12 + s2, 15],
        [-12 + s2, -15],
        [-12 + s1, 15],
      ]) {
        drawMechaPaw(ctx, lx, ly, 4.4, false, primary);
      }

      // Pre-baked 2x volumetric industrial robot dog chassis (head rotated to face +X)
      ctx.save();
      ctx.rotate(Math.PI * 0.5);
      ctx.scale(0.56, 0.56);
      drawQuadrupedTopChassisSprite(ctx, primary, dark, d.role === 'player' ? '#fde047' : primary);
      ctx.restore();

      // Front QDD kicker bumper arc
      ctx.strokeStyle = d.role === 'player' ? '#fde047' : primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(15, 0, 11, -0.75, 0.75);
      ctx.stroke();

      // Jersey number
      ctx.rotate(-d.angle);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11px "Cascadia Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(d.number, 0, 4);

      // Player indicator ring + kick charge arc
      if (d.role === 'player') {
        ctx.strokeStyle = chargingKick ? '#fde047' : 'rgba(45, 212, 191, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, DOG_R + 7, 0, Math.PI * 2);
        ctx.stroke();

        if (chargingKick) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(0, 0, DOG_R + 12, -Math.PI * 0.5, -Math.PI * 0.5 + kickCharge * Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      drawSceneBackdrop(ctx, 'huanglong', w, h, 0.24, 0.34);

      const { scale, ox, oy } = getPitchTransform(w, h);
      const sx = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const sy = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(ox + sx, oy + sy);
      ctx.scale(scale, scale);

      // Striped Asian Games Huanglong Stadium Green Turf
      const stripeCount = 10;
      const sw = PW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#0d3b32' : '#0a312a';
        ctx.fillRect(i * sw, 0, sw + 0.5, PH);
      }

      // Luminous White Pitch Markings
      ctx.strokeStyle = 'rgba(226, 252, 244, 0.62)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, PW, PH);
      ctx.beginPath();
      ctx.moveTo(PW * 0.5, 0);
      ctx.lineTo(PW * 0.5, PH);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PW * 0.5, PH * 0.5, 82, 0, Math.PI * 2);
      ctx.stroke();
      // Penalty areas
      ctx.strokeRect(0, PH * 0.5 - 145, 136, 290);
      ctx.strokeRect(PW - 136, PH * 0.5 - 145, 136, 290);

      // Center field watermark
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.font = '800 22px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('黄龙亚运 · ROBOCUP', PW * 0.5, PH * 0.5 + 8);

      // Recessed Goals (Left = Blue Own Goal, Right = Red Target Goal!)
      ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 4;
      ctx.fillRect(-30, GOAL_TOP, 30, GOAL_H);
      ctx.strokeRect(-30, GOAL_TOP, 30, GOAL_H);

      ctx.fillStyle = 'rgba(251, 113, 133, 0.24)';
      ctx.strokeStyle = '#fb7185';
      ctx.fillRect(PW, GOAL_TOP, 30, GOAL_H);
      ctx.strokeRect(PW, GOAL_TOP, 30, GOAL_H);

      // Draw Ball Neon Ribbon Trail
      if (ball.trail.length > 1) {
        const strongSpin = Math.abs(ball.spin) > 1.2;
        ctx.strokeStyle = strongSpin ? 'rgba(251, 191, 36, 0.62)' : 'rgba(52, 211, 153, 0.48)';
        ctx.lineWidth = strongSpin ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < ball.trail.length; i++) {
          const pt = ball.trail[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      // Draw All Quadruped Dogs
      for (const d of dogs) drawDogTop(ctx, d);

      // Draw Holographic Soccer Ball
      drawAdditiveGlow(ctx, ball.x, ball.y, 24, '251, 191, 36', 0.45);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spinning pentagon core
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(simTime * (4 + ball.spin * 4));
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Player Aim Arrow while charging kick!
      const p = getPlayer();
      if (chargingKick && dist(p.x, p.y, ball.x, ball.y) < 90) {
        const aimAng = mousePitch.active ? Math.atan2(mousePitch.y - ball.y, mousePitch.x - ball.x) : p.angle;
        const len = 55 + kickCharge * 125;
        drawVectorArrow(
          ctx,
          ball.x,
          ball.y,
          ball.x + Math.cos(aimAng) * len,
          ball.y + Math.sin(aimAng) * len,
          '#fde047',
          `${Math.round(kickCharge * 100)}% 爆射`,
          3
        );
      }

      // Physics X-Ray Overlay (V): Magnus Curve Prediction & Player Velocity Vector
      if (physicsOverlay) {
        drawVectorArrow(ctx, p.x, p.y, p.x + p.vx * 0.25, p.y + p.vy * 0.25, '#2dd4bf', 'v_holo', 2);
        const bSpd = Math.hypot(ball.vx, ball.vy);
        if (bSpd > 80) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          let sx0 = ball.x;
          let sy0 = ball.y;
          let svx = ball.vx;
          let svy = ball.vy;
          ctx.moveTo(sx0, sy0);
          for (let step = 0; step < 14; step++) {
            const sp = Math.hypot(svx, svy);
            if (sp > 20) {
              svx += (-svy / sp) * ball.spin * sp * 0.42 * 0.04;
              svy += (svx / sp) * ball.spin * sp * 0.42 * 0.04;
            }
            sx0 += svx * 0.04;
            sy0 += svy * 0.04;
            ctx.lineTo(sx0, sy0);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Goal Explosion Celebration Banner
      if (goalFreezeTimer > 0) {
        ctx.fillStyle = 'rgba(5, 13, 24, 0.86)';
        ctx.strokeStyle = goalBannerColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(PW * 0.5 - 230, PH * 0.5 - 40, 460, 80, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = goalBannerColor;
        ctx.font = '800 26px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(goalBanner, PW * 0.5, PH * 0.5 + 9);
      }

      particles.draw(ctx);
      ctx.restore();
    };

    const updateMousePitch = (e: PointerEvent) => {
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      const { scale, ox, oy } = getPitchTransform(w, h);
      mousePitch = { x: (mx - ox) / scale, y: (my - oy) / scale, active: true };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!paused && !finished) updateMousePitch(e);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished) return;
      updateMousePitch(e);
      if (e.button === 0) {
        chargingKick = true;
      } else if (e.button === 2) {
        triggerDash();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 0) releaseKick();
    };

    const onContext = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        chargingKick = true;
      } else if (e.key === 'Shift' && !e.repeat) {
        e.preventDefault();
        triggerDash();
      } else if (k === 'e' && !e.repeat) {
        e.preventDefault();
        triggerMagnetOrPass();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
      if (e.code === 'Space') releaseKick();
    };

    canvasHandle.canvas.addEventListener('pointermove', onPointerMove);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvasHandle.canvas.addEventListener('contextmenu', onContext);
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
        canvasHandle.canvas.removeEventListener('contextmenu', onContext);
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
