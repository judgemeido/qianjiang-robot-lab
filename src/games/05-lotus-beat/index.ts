import {
  clamp,
  drawSceneBackdrop,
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

interface BeatNote {
  id: number;
  lane: 0 | 1 | 2 | 3;
  time: number; // target hit time in seconds
  hit: boolean;
  missed: boolean;
}

interface SongLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  bpm: number;
  measures: number;
  chordRate: number;
  speedPxPerSec: number;
}

const LEVELS: SongLevel[] = [
  {
    name: '钱江初韵 · 96 BPM',
    subtitle: '教学 · 五声电音与方阵初排',
    objective: '随五声电音节拍按下 D / F / J / K 踩准判定线，驱动杭州人形机器人方阵旋转荧光手绢完成演出！',
    codexId: 'lb-time-sync',
    bpm: 96,
    measures: 12,
    chordRate: 0.12,
    speedPxPerSec: 340,
  },
  {
    name: '西湖霓虹 · 116 BPM',
    subtitle: '标准 · 双键和弦与 Fever 腾跃',
    objective: '在 116 BPM 节奏中精准命中双拍和弦，达成 10 连击激活大莲花 Fever 全阵同步跃转！',
    codexId: 'lb-mpc-acro',
    bpm: 116,
    measures: 15,
    chordRate: 0.24,
    speedPxPerSec: 410,
  },
  {
    name: '大莲花盛典 · 134 BPM',
    subtitle: '硬核 · 春晚级高密度赛博秧歌',
    objective: '挑战 134 BPM 压轴大秀！保持 85% 以上方阵同步率与连击，点亮整座杭州奥体大莲花！',
    codexId: 'lb-zmp-rhythm',
    bpm: 134,
    measures: 18,
    chordRate: 0.34,
    speedPxPerSec: 475,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'lb-time-sync': {
    title: '集群亚毫秒时钟同步与舞台动作对齐',
    gameAction: '你精准踩准每一拍判定线，让舞台上 5 台人形机器人的甩手绢与换步相位完全同步。',
    realRobotFact: '春晚出圈的杭州人形集群演出依托高精度时钟同步(PTP)与 UWB 定位，全阵时间误差小于 1 毫秒。',
    realData: '同步精度 < 1.0 ms ｜ 支持 16+ 全尺寸人形同台群舞',
    codexId: 'lb-time-sync',
  },
  'lb-mpc-acro': {
    title: '模型预测控制 MPC 与高频手绢抛接特技',
    gameAction: '你打出了高连击激活 Fever 璀璨时刻，方阵一边高速旋转丝绸手绢一边完成同步腾跃。',
    realRobotFact: '模型预测控制(MPC)提前 0.5 秒推演高速旋绢带来的陀螺力矩与足底反力，确保动态特技稳稳落脚。',
    realData: 'MPC 预测时域 0.5 s ｜ 手腕旋转角速度 > 12 rad/s',
    codexId: 'lb-mpc-acro',
  },
  'lb-zmp-rhythm': {
    title: '高频换步下的零力矩点 ZMP 动态稳定',
    gameAction: '在 134 BPM 快节奏切分音下你依然稳定控拍，把方阵的 ZMP 压力中心牢牢锁在脚掌支撑区内。',
    realRobotFact: '双足高频踏步时惯性力矩剧增，踝关节与髋关节以 1 kHz 闭环微调将零力矩点(ZMP)保持在支撑包络内防倾倒。',
    realData: '高频步态 2.0–3.2 Hz ｜ CoP/ZMP 实时闭环 1000 Hz',
    codexId: 'lb-zmp-rhythm',
  },
};

export const lotusBeatMeta: GameMeta = {
  id: 'lotus-beat',
  number: '05',
  shortTitle: '大莲花律动',
  title: '大莲花律动 · 赛博秧歌音游',
  enTitle: 'LOTUS CYBER-YANGGE',
  landmark: '杭州奥体中心 · 大莲花科技舞台',
  robotType: '人形机器人群舞方阵',
  genre: '4轨音乐节拍 / 群舞特技',
  tagline: '致敬春晚杭州人形机器人转手绢名场面！在大莲花舞台随五声电音敲击 D/F/J/K，引爆全方阵霓虹旋绢与同步后空翻！',
  accent: '#f472b6',
  controlsHint: '按 D / F / J / K（或点击下方 4 键鼓垫）在音符落到判定线时敲击 ｜ 连击 10+ 触发大莲花 FEVER 灯光秀！',
  briefingSteps: [
    {
      title: 'D / F / J / K 四轨踩拍',
      desc: '音符随江南五声电音节拍下落，当光块抵达底部高亮判定线时精准按下对应键 D、F、J 或 K！',
    },
    {
      title: '连击驱动人形方阵转手绢',
      desc: '每次 Perfect 命中都会加速舞台上 5 台杭州人形机器人同步旋转荧光手绢与整齐踏步，提升全阵同步率！',
    },
    {
      title: '10 连击引爆大莲花 FEVER',
      desc: '达成 10 连击立刻开启双倍得分璀璨时刻，大莲花顶棚光束齐放，方阵执行高难度同步跃转特技！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['lb-time-sync', 'lb-mpc-acro', 'lb-zmp-rhythm'],
};

const LANE_KEYS = ['D', 'F', 'J', 'K'];
const LANE_COLORS = ['#2dd4bf', '#38bdf8', '#fbbf24', '#f472b6'];
const LANE_RGBS = ['45, 212, 191', '56, 189, 248', '251, 191, 36', '244, 114, 182'];
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export const lotusBeatGame: GameModule = {
  meta: lotusBeatMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;

    let songTime = -1.6; // lead-in count-in
    let songEndTime = 30;
    let notes: BeatNote[] = [];
    let nextBeatPulseIdx = 0;

    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let perfectCount = 0;
    let goodCount = 0;
    let missCount = 0;
    let syncRate = 100;
    let lastDeltaMs = 0;
    let recentOffsets: number[] = [];

    const laneFlash = [0, 0, 0, 0];
    let dancerJump = 0;
    let dancerSpinSpeed = 6;
    let dancerWobble = 0;
    let lastJudgeText = '';
    let lastJudgeColor = '#2dd4bf';
    let lastJudgeTimer = 0;

    const buildChart = (idx: number) => {
      const cfg = LEVELS[idx] ?? LEVELS[0];
      const beatSec = 60 / cfg.bpm;
      notes = [];
      let id = 1;

      // Deterministic musical phrase patterns (Jiangnan pentatonic rhythm feel)
      const patterns: number[][] = [
        [0, 1, 2, 3],
        [3, 2, 1, 0],
        [0, 2, 1, 3],
        [1, 2, 3, 2],
        [0, 1, 3, 2],
        [2, 1, 0, 1],
      ];

      for (let m = 0; m < cfg.measures; m++) {
        const pat = patterns[m % patterns.length];
        for (let step = 0; step < 4; step++) {
          const t = (m * 4 + step) * beatSec;
          const lane = pat[step] as 0 | 1 | 2 | 3;
          notes.push({ id: id++, lane, time: t, hit: false, missed: false });

          // Optional chord note on strong downbeats
          if (step === 0 && m > 0 && ((m * 37) % 100) / 100 < cfg.chordRate) {
            const pair = ((lane + 2) % 4) as 0 | 1 | 2 | 3;
            notes.push({ id: id++, lane: pair, time: t, hit: false, missed: false });
          }

          // Optional half-beat eighth-note flourish on L2/L3
          if (idx >= 1 && step === 2 && m % 2 === 1) {
            const flLane = ((lane + 1) % 4) as 0 | 1 | 2 | 3;
            notes.push({ id: id++, lane: flLane, time: t + beatSec * 0.5, hit: false, missed: false });
          }
          if (idx === 2 && step === 3 && m % 3 === 2) {
            const flLane = ((lane + 3) % 4) as 0 | 1 | 2 | 3;
            notes.push({ id: id++, lane: flLane, time: t + beatSec * 0.5, hit: false, missed: false });
          }
        }
      }
      songEndTime = cfg.measures * 4 * beatSec + 1.6;
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      for (let i = 0; i < 4; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'deck-ctrl-btn';
        b.style.borderColor = LANE_COLORS[i];
        b.textContent = `轨道 ${i + 1} (${LANE_KEYS[i]})`;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          triggerLane(i as 0 | 1 | 2 | 3);
        });
        deck.appendChild(b);
      }
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      buildChart(levelIdx);
      particles.clear();

      finished = false;
      songTime = -1.7;
      nextBeatPulseIdx = 0;
      score = 0;
      combo = 0;
      maxCombo = 0;
      perfectCount = 0;
      goodCount = 0;
      missCount = 0;
      syncRate = 100;
      lastDeltaMs = 0;
      recentOffsets = [];
      dancerJump = 0;
      dancerSpinSpeed = 6;
      dancerWobble = 0;
      lastJudgeText = '准备踩拍!';
      lastJudgeColor = '#99f6e4';
      lastJudgeTimer = 1.4;

      host.hud.setMetrics([
        { id: 'score', label: '大莲花舞台分', value: '0', ratio: 0, status: 'info' },
        { id: 'combo', label: '同步连击 / FEVER', value: '0x', ratio: 0, status: 'info' },
        { id: 'sync', label: '方阵同步率', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'prog', label: '曲目进度', value: '0%', ratio: 0, status: 'info' },
      ]);
      mountDeck();
      host.hud.pushToast(`曲目 ${cfg.name} 就绪！随电音节拍按下 D / F / J / K 驱动方阵旋绢！`, 'info', '大莲花开演');
    };

    const getHighwayGeom = (w: number, h: number) => {
      const safeLeft = Math.min(352, Math.round(w * 0.31));
      const safeRight = Math.max(safeLeft + 260, w - 312);
      const laneW = clamp(Math.floor((safeRight - safeLeft) / 4.4), 56, 84);
      const totalW = laneW * 4;
      const startX = Math.round(safeLeft + (safeRight - safeLeft - totalW) * 0.5);
      const judgeY = Math.round(h * 0.72);
      const topY = Math.round(h * 0.31);
      return { laneW, totalW, startX, judgeY, topY };
    };

    const triggerLane = (lane: 0 | 1 | 2 | 3) => {
      if (finished || paused) return;
      laneFlash[lane] = 1.0;

      // Find closest unhit note in this lane within +/- 0.22s
      let best: BeatNote | null = null;
      let bestAbs = 0.22;
      for (const n of notes) {
        if (n.hit || n.missed || n.lane !== lane) continue;
        const diff = Math.abs(n.time - songTime);
        if (diff < bestAbs) {
          bestAbs = diff;
          best = n;
        }
      }

      const { width: w, height: h } = canvasHandle.getSize();
      const { laneW, startX, judgeY } = getHighwayGeom(w, h);
      const lx = startX + (lane + 0.5) * laneW;

      if (!best) {
        host.audio.playHover();
        return;
      }

      best.hit = true;
      const signedMs = Math.round((songTime - best.time) * 1000);
      lastDeltaMs = signedMs;
      recentOffsets.push(signedMs);
      if (recentOffsets.length > 16) recentOffsets.shift();

      const feverMul = combo >= 10 ? 2 : 1;
      if (bestAbs <= 0.09) {
        perfectCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        score += 150 * feverMul;
        syncRate = clamp(syncRate + 1.5, 0, 100);
        dancerJump = 1.0;
        dancerSpinSpeed = combo >= 10 ? 22 : 13;
        lastJudgeText = combo >= 10 ? `PERFECT ×2 FEVER!` : `PERFECT!`;
        lastJudgeColor = '#2dd4bf';
        lastJudgeTimer = 0.55;
        host.audio.playBeat(lane, 'perfect');
        particles.burst(lx, judgeY, 12, LANE_COLORS[lane], 160, 4, 0.45, 70);
        particles.spawn({ x: lx, y: judgeY, vx: 0, vy: 0, life: 0.3, size: 22, color: LANE_COLORS[lane], kind: 'ring' });
        if (combo === 10) {
          host.hud.pushToast('达成 10 连击！大莲花 FEVER 璀璨时刻激活，全阵同步高难度旋绢跃转！', 'nominal', 'FEVER 激活');
        }
      } else {
        goodCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        score += 85 * feverMul;
        syncRate = clamp(syncRate + 0.5, 0, 100);
        dancerJump = 0.55;
        lastJudgeText = `GOOD (${signedMs > 0 ? '+' : ''}${signedMs}ms)`;
        lastJudgeColor = '#fbbf24';
        lastJudgeTimer = 0.48;
        host.audio.playBeat(lane, 'good');
        particles.burst(lx, judgeY, 6, '#fbbf24', 100, 3, 0.35, 60);
      }
    };

    const finishShow = () => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const total = Math.max(1, notes.length);
      const hitAcc = Math.round(((perfectCount + goodCount * 0.7) / total) * 100);
      const won = hitAcc >= 55 && syncRate >= 35;
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (hitAcc >= 75) stars = 2;
        if (hitAcc >= 88 && maxCombo >= 12) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score,
        summary: won
          ? `杭州奥体大莲花赛博秧歌演出圆满落幕！方阵准确率 ${hitAcc}%，最高 ${maxCombo} 连击！`
          : `方阵同步率不足 (${hitAcc}%)，再听着五声电音节拍稳稳敲击 D/F/J/K 挑战一次吧！`,
        metrics: [
          { label: 'Perfect / Good / Miss', value: `${perfectCount} / ${goodCount} / ${missCount}` },
          { label: '最高连击', value: `${maxCombo}x` },
          { label: '方阵节奏准确率', value: `${hitAcc}%` },
          { label: '舞台总评分', value: `${score}` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['lb-time-sync'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      songTime += dt;
      dancerJump = Math.max(0, dancerJump - dt * 3.6);
      dancerSpinSpeed = Math.max(5.5, dancerSpinSpeed - dt * 5);
      dancerWobble = Math.max(0, dancerWobble - dt * 4);
      lastJudgeTimer = Math.max(0, lastJudgeTimer - dt);
      for (let i = 0; i < 4; i++) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5.2);

      // Procedural Jiangnan Electronic Backing Beat synced to songTime!
      const beatSec = 60 / cfg.bpm;
      if (songTime >= 0) {
        const curBeatIdx = Math.floor(songTime / beatSec);
        if (curBeatIdx >= nextBeatPulseIdx && songTime < songEndTime - 1.0) {
          nextBeatPulseIdx = curBeatIdx + 1;
          const isDownbeat = curBeatIdx % 4 === 0;
          // Deep electronic stage kick drum + pentatonic backing pulse
          host.audio.playNote(isDownbeat ? 110 : 146.83, 0.09, 'sine', isDownbeat ? 0.065 : 0.036);
          const melFreq = PENTATONIC[(curBeatIdx * 2 + (curBeatIdx % 3)) % PENTATONIC.length];
          host.audio.playNote(melFreq * 0.5, 0.14, 'triangle', 0.024);
        }
      }

      // Check missed notes
      for (const n of notes) {
        if (!n.hit && !n.missed && songTime - n.time > 0.2) {
          n.missed = true;
          missCount++;
          combo = 0;
          syncRate = Math.max(0, syncRate - 6);
          dancerWobble = 1.0;
          lastJudgeText = 'MISS · 漏拍!';
          lastJudgeColor = '#fb7185';
          lastJudgeTimer = 0.5;
          host.audio.playBeat(n.lane, 'miss');
        }
      }

      particles.update(dt);

      const prog = clamp(songTime / Math.max(1, songEndTime), 0, 1);
      const syncStatus: MetricStatus = syncRate < 50 ? 'critical' : syncRate < 75 ? 'caution' : 'nominal';
      host.hud.updateMetric('score', {
        value: `${score}`,
        ratio: clamp(score / (notes.length * 160), 0, 1),
        status: combo >= 10 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('combo', {
        value: combo >= 10 ? `${combo}x · FEVER ×2` : `${combo}x`,
        ratio: clamp(combo / 15, 0, 1),
        status: combo >= 10 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('sync', {
        value: `${Math.round(syncRate)}%`,
        ratio: syncRate / 100,
        status: syncStatus,
      });
      host.hud.updateMetric('prog', {
        value: `${Math.round(prog * 100)}%`,
        ratio: prog,
        status: 'info',
      });

      if (songTime >= songEndTime) {
        finishShow();
      }
    };

    const drawDancingHumanoid = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      baseY: number,
      scale: number,
      phase: number,
      fever: boolean
    ) => {
      const hop = Math.sin(dancerJump * Math.PI) * (fever ? 24 : 13) * scale;
      const sway = Math.sin(phase) * 7 * scale + (dancerWobble > 0 ? Math.sin(songTime * 35) * 6 : 0);
      const y = baseY - hop;
      const accent = fever ? '#fbbf24' : '#2dd4bf';
      const silkCol = fever ? '#f472b6' : '#fb7185';

      ctx.save();
      ctx.translate(cx + sway, y);
      ctx.scale(scale, scale);

      // Floor ZMP glow pad
      ctx.fillStyle = fever ? 'rgba(251, 191, 36, 0.28)' : 'rgba(45, 212, 191, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, hop + 4, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs stepping symmetrically
      const step = Math.sin(phase) * 8;
      ctx.strokeStyle = '#dce7f5';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -32);
      ctx.lineTo(-10 - step * 0.4, -14);
      ctx.lineTo(-9, 0);
      ctx.moveTo(8, -32);
      ctx.lineTo(10 + step * 0.4, -14);
      ctx.lineTo(9, 0);
      ctx.stroke();

      // Festive Cyber-Yangge Vest & Torso (inspired by Hangzhou Spring Gala Humanoid!)
      ctx.fillStyle = '#e2ecf8';
      ctx.beginPath();
      ctx.roundRect(-14, -64, 28, 34, 8);
      ctx.fill();
      ctx.fillStyle = fever ? '#e11d48' : '#be123c';
      ctx.beginPath();
      ctx.roundRect(-12, -62, 24, 26, 6);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-2, -60, 4, 22);

      // Head & curved black visor
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(0, -76, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#07101f';
      ctx.beginPath();
      ctx.roundRect(-7, -81, 14, 9, 4);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-4, -78, 8, 2.5);

      // Raised arms spinning glowing Hangzhou silk handkerchiefs!
      const armWave = Math.cos(phase) * 10;
      const lx = -26;
      const ly = -76 + armWave;
      const rx = 26;
      const ry = -76 - armWave;

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-13, -58);
      ctx.lineTo(-20, -64 + armWave * 0.5);
      ctx.lineTo(lx, ly);
      ctx.moveTo(13, -58);
      ctx.lineTo(20, -64 - armWave * 0.5);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // Spinning octagram neon silk handkerchiefs!
      const drawSilkHandkerchief = (hx: number, hy: number, dir: number) => {
        ctx.save();
        ctx.translate(hx, hy - 10);
        ctx.rotate(songTime * dancerSpinSpeed * dir);
        ctx.fillStyle = silkCol;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-12, -12, 24, 24);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = 0.55;
        ctx.fillRect(-9, -9, 18, 18);
        ctx.globalAlpha = 1;
        ctx.restore();
      };
      drawSilkHandkerchief(lx, ly, 1);
      drawSilkHandkerchief(rx, ry, -1);

      ctx.restore();
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];
      const fever = combo >= 10;

      drawSceneBackdrop(ctx, 'lotus-stage', w, h, 0.30, 0.36);

      // Dynamic Big Lotus Concert Laser Beams!
      const beatSec = 60 / cfg.bpm;
      const beatPhase = (songTime / beatSec) * Math.PI;
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const bx = w * (0.14 + i * 0.24);
        const angle = Math.sin(songTime * (fever ? 3.2 : 1.4) + i * 1.4) * 0.42;
        ctx.fillStyle = fever
          ? i % 2 === 0
            ? 'rgba(244, 114, 182, 0.14)'
            : 'rgba(251, 191, 36, 0.14)'
          : 'rgba(45, 212, 191, 0.09)';
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + Math.sin(angle - 0.12) * h, h);
        ctx.lineTo(bx + Math.sin(angle + 0.12) * h, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Draw 5 Synchronized Hangzhou Humanoid Dancers on the Olympic Stage (clear of right science panel!)
      const stageBaseY = h * 0.30;
      const dancerSpanRight = Math.max(0.55, (w - 320) / Math.max(1, w));
      const dancerPositions = [0.09, 0.22, 0.36, 0.50, 0.64].map((p) =>
        Math.min(p, dancerSpanRight - 0.04)
      );
      for (let i = 0; i < dancerPositions.length; i++) {
        const isCenter = i === 2;
        drawDancingHumanoid(
          ctx,
          w * dancerPositions[i],
          stageBaseY + (isCenter ? 10 : 0),
          isCenter ? 0.96 : 0.78,
          beatPhase + (i % 2 === 0 ? 0 : 0.15),
          fever
        );
      }

      // Draw Translucent 4-Lane Rhythm Highway (Centered-Left to stay clear of right Science Card!)
      const { laneW, totalW, startX, judgeY, topY } = getHighwayGeom(w, h);

      ctx.fillStyle = fever ? 'rgba(24, 12, 34, 0.84)' : 'rgba(6, 15, 28, 0.84)';
      ctx.strokeStyle = fever ? '#f472b6' : 'rgba(45, 212, 191, 0.45)';
      ctx.lineWidth = fever ? 2.5 : 1.6;
      ctx.beginPath();
      ctx.roundRect(startX - 8, topY, totalW + 16, judgeY - topY + 62, 16);
      ctx.fill();
      ctx.stroke();

      // Lane vertical dividers + key flash columns
      for (let i = 0; i < 4; i++) {
        const lx = startX + i * laneW;
        if (laneFlash[i] > 0.02) {
          ctx.fillStyle = `rgba(${LANE_RGBS[i]}, ${(laneFlash[i] * 0.28).toFixed(2)})`;
          ctx.fillRect(lx + 2, topY + 4, laneW - 4, judgeY - topY + 50);
        }
        if (i > 0) {
          ctx.strokeStyle = 'rgba(130, 224, 214, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(lx, topY + 8);
          ctx.lineTo(lx, judgeY + 52);
          ctx.stroke();
        }

        // Bottom Receptor Pad
        const padCx = lx + laneW * 0.5;
        ctx.fillStyle = laneFlash[i] > 0.2 ? LANE_COLORS[i] : 'rgba(15, 30, 50, 0.92)';
        ctx.strokeStyle = LANE_COLORS[i];
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(lx + 8, judgeY - 14, laneW - 16, 28, 9);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = laneFlash[i] > 0.2 ? '#05111e' : '#ffffff';
        ctx.font = '800 15px "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(LANE_KEYS[i], padCx, judgeY + 5);
      }

      // Glowing horizontal Sync Judge Bar
      ctx.strokeStyle = fever ? '#fde047' : '#99f6e4';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(startX, judgeY);
      ctx.lineTo(startX + totalW, judgeY);
      ctx.stroke();

      // Draw Falling Neon Notes
      for (const n of notes) {
        if (n.hit || n.missed) continue;
        const dt = n.time - songTime;
        const ny = judgeY - dt * cfg.speedPxPerSec;
        if (ny < topY + 12 || ny > judgeY + 48) continue;

        const lx = startX + n.lane * laneW;
        const col = LANE_COLORS[n.lane];
        drawAdditiveGlow(ctx, lx + laneW * 0.5, ny, 22, LANE_RGBS[n.lane], 0.35);

        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(lx + 10, ny - 10, laneW - 20, 20, 8);
        ctx.fill();
        ctx.stroke();

        // Inner silk-fan diamond glyph
        ctx.fillStyle = '#05111e';
        ctx.beginPath();
        ctx.arc(lx + laneW * 0.5, ny, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Live Judgement & Combo Callout right above highway
      if (lastJudgeTimer > 0) {
        ctx.fillStyle = lastJudgeColor;
        ctx.font = '800 22px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lastJudgeText, startX + totalW * 0.5, topY - 12);
      }

      // Physics X-Ray Overlay (V): Sub-Millisecond PTP Sync Timing Bar (placed cleanly left of highway!)
      if (physicsOverlay) {
        const bx = Math.max(18, startX - 166);
        const by = topY + 26;
        ctx.fillStyle = 'rgba(6, 15, 28, 0.88)';
        ctx.strokeStyle = 'rgba(45, 212, 191, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx, by, 146, 86, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#99f6e4';
        ctx.font = '700 10.5px "Cascadia Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PTP 节拍误差示波', bx + 73, by + 18);

        // Zero-center bar
        const midX = bx + 73;
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(midX, by + 28);
        ctx.lineTo(midX, by + 62);
        ctx.stroke();

        for (let i = 0; i < recentOffsets.length; i++) {
          const off = clamp(recentOffsets[i] / 180, -1, 1);
          ctx.fillStyle = Math.abs(recentOffsets[i]) <= 90 ? '#2dd4bf' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(midX + off * 55, by + 32 + (i % 4) * 8, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 10px "Cascadia Mono", monospace';
        ctx.fillText(`Δt: ${lastDeltaMs >= 0 ? '+' : ''}${lastDeltaMs} ms`, bx + 73, by + 76);
      }

      particles.draw(ctx);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'd') {
        e.preventDefault();
        triggerLane(0);
      } else if (k === 'f') {
        e.preventDefault();
        triggerLane(1);
      } else if (k === 'j') {
        e.preventDefault();
        triggerLane(2);
      } else if (k === 'k') {
        e.preventDefault();
        triggerLane(3);
      }
    };

    const onCanvasDown = (e: PointerEvent) => {
      if (paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const { width: w, height: h } = canvasHandle.getSize();
      const { laneW, startX } = getHighwayGeom(w, h);
      const lane = Math.floor((mx - startX) / laneW);
      if (lane >= 0 && lane < 4) {
        triggerLane(lane as 0 | 1 | 2 | 3);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    canvasHandle.canvas.addEventListener('pointerdown', onCanvasDown);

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
        canvasHandle.canvas.removeEventListener('pointerdown', onCanvasDown);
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
