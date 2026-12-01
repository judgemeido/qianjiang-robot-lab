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
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { drawQuadrupedSide } from '../../core/robot-models';

type TerrainKind = 'flat' | 'stairs' | 'water' | 'gravel';
type GaitPresetId = 'trot' | 'climb' | 'bound' | 'gravel';

interface TerrainSegment {
  startM: number;
  endM: number;
  kind: TerrainKind;
}

interface RivalDog {
  name: string;
  color: string;
  posM: number;
  speedMul: number;
  phase: number;
  laneYOffset: number;
}

interface RallyLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  lengthM: number;
  rivalPace: number;
  batteryBudget: number;
  segments: TerrainSegment[];
}

const LEVELS: RallyLevel[] = [
  {
    name: '湘湖环湖试跑·四态初调',
    subtitle: '教学 · 看地形色带切 CPG 步态',
    objective: '盯紧前方地形色带，用 1(涉水Trot)/2(石阶Climb)/3(平路Bound)/4(碎石) 切换最优 CPG 步态夺冠冲线！',
    codexId: 'xh-cpg-phase',
    lengthM: 850,
    rivalPace: 1.0,
    batteryBudget: 100,
    segments: [
      { startM: 0, endM: 220, kind: 'flat' },
      { startM: 220, endM: 420, kind: 'stairs' },
      { startM: 420, endM: 640, kind: 'water' },
      { startM: 640, endM: 850, kind: 'flat' },
    ],
  },
  {
    name: '跨湖石阶拉力赛·波频微调',
    subtitle: '标准 · 频繁地形切换与抬腿压榨',
    objective: '在 1150 m 复杂混合赛道中灵活切换步态并微调步频/抬腿高度，领先两台杭州 AI 测试犬冲线！',
    codexId: 'xh-terrain-gait',
    lengthM: 1150,
    rivalPace: 1.13,
    batteryBudget: 100,
    segments: [
      { startM: 0, endM: 200, kind: 'flat' },
      { startM: 200, endM: 380, kind: 'gravel' },
      { startM: 380, endM: 560, kind: 'stairs' },
      { startM: 560, endM: 760, kind: 'water' },
      { startM: 760, endM: 940, kind: 'stairs' },
      { startM: 940, endM: 1150, kind: 'flat' },
    ],
  },
  {
    name: '钱塘具身越野总决赛·极限 CoT',
    subtitle: '硬核 · 能耗与速度帕累托终极对决',
    objective: '在 1450 m 严苛能耗约束下征服全地形并击败顶尖 AI 旗舰犬，留存 ≥25% 电量冲线夺 3 星！',
    codexId: 'xh-cot-efficiency',
    lengthM: 1450,
    rivalPace: 1.24,
    batteryBudget: 100,
    segments: [
      { startM: 0, endM: 190, kind: 'flat' },
      { startM: 190, endM: 370, kind: 'stairs' },
      { startM: 370, endM: 560, kind: 'water' },
      { startM: 560, endM: 760, kind: 'flat' },
      { startM: 760, endM: 960, kind: 'gravel' },
      { startM: 960, endM: 1180, kind: 'stairs' },
      { startM: 1180, endM: 1320, kind: 'water' },
      { startM: 1320, endM: 1450, kind: 'flat' },
    ],
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'xh-cpg-phase': {
    title: '中枢模式发生器（CPG）神经节律耦合',
    gameAction: '你通过实时切换对角反相(Trot)、同相飞奔(Bound)与高抬腿波频，让四条机械腿顺滑匹配地形。',
    realRobotFact: 'CPG 借鉴脊椎动物脊髓神经节律，用 4 个耦合非线性振荡器自动输出平滑足端轨迹，步态切换零突跳。',
    realData: 'Trot 相位差 Δφ = π ｜ Bound 前后反相 Δφ = 0 / π ｜ 节律 1.5–5.0 Hz',
    codexId: 'xh-cpg-phase',
  },
  'xh-terrain-gait': {
    title: '复杂地形自适应步态切换策略',
    gameAction: '面对平路、湘湖青石阶、浅滩涉水与碎石坡，你提前切换最适配的步态与抬腿高度，避免绊脚打滑。',
    realRobotFact: '真实越野四足结合激光地形高程图与 CPG 参数调制器，在平地飙出 5+ m/s 极速、在台阶自动抬高足端离地间隙。',
    realData: '最大越障阶高 25–35 cm ｜ 涉水防滑 IP67 等级',
    codexId: 'xh-terrain-gait',
  },
  'xh-cot-efficiency': {
    title: '运输能耗比（CoT）与速度-续航帕累托最优',
    gameAction: '你没有全程拉满高频盲飙耗光电量，而是顺应地形维持最优 CoT 黄金配速，既夺冠又保留充沛续航！',
    realRobotFact: '运输成本 CoT = P / (m·g·v)。电机损耗随步频近似平方增长，智能能量管理器在速度与续航间实时寻优。',
    realData: '工业四足优秀 CoT ≈ 0.35–0.65 ｜ 满载续航 2–4 小时',
    codexId: 'xh-cot-efficiency',
  },
};

export const xianghuGaitMeta: GameMeta = {
  id: 'xianghu-gait',
  number: '08',
  shortTitle: '湘湖竞速',
  title: '湘湖竞速 · CPG 步态越野赛',
  enTitle: 'XIANGHU CPG RALLY',
  landmark: '杭州湘湖 · 十里跨地形测试场',
  robotType: '竞赛级四足机器狗',
  genre: '实时 CPG 波形调参 / 跨地形竞速',
  tagline: '在杭州湘湖全地形测试场与 AI 机器狗同台竞速！实时调谐 CPG 神经振荡器的步态相位、步频与抬腿高度，压榨极限配速夺冠！',
  accent: '#a3e635',
  controlsHint: '1 涉水小跑(Trot) ｜ 2 青石攀阶(Climb) ｜ 3 平路飞奔(Bound) ｜ 4 碎石稳跑 ｜ Q/E 调步频 Hz ｜ W/S 调抬腿高度 cm',
  briefingSteps: [
    {
      title: '观察顶部地形雷达带提前变档',
      desc: '赛道交替出现【平路·青】、【石阶·金】、【涉水·蓝】、【碎石·紫】，提前半秒按 1/2/3/4 切对应步态速度暴涨！',
    },
    {
      title: '微调步频(Q/E)与抬腿(W/S)压榨极速',
      desc: '石阶抬腿太低会绊脚降速！浅滩步频过高会打滑空转！把效率表拉进 90%+ 翠绿黄金区即可甩开 AI 对手！',
    },
    {
      title: '兼顾 CoT 电量管理冲线夺冠',
      desc: '拉满 4.8 Hz 虽快但电耗剧增，合理匹配地形保持低能耗比(CoT)，第一名且余电充沛即可拿满 3 星！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['xh-cpg-phase', 'xh-terrain-gait', 'xh-cot-efficiency'],
};

const TERRAIN_INFO: Record<
  TerrainKind,
  {
    name: string;
    color: string;
    idealFreq: number;
    idealLift: number;
    idealPreset: GaitPresetId;
    hint: string;
  }
> = {
  flat: {
    name: '平直柏油道',
    color: '#2dd4bf',
    idealFreq: 4.4,
    idealLift: 14,
    idealPreset: 'bound',
    hint: '按 3 飞奔 (Bound) 极速冲刺!',
  },
  stairs: {
    name: '湘湖青石阶',
    color: '#fbbf24',
    idealFreq: 2.5,
    idealLift: 30,
    idealPreset: 'climb',
    hint: '按 2 高抬腿攀阶 (Climb) 防绊脚!',
  },
  water: {
    name: '浅滩涉水区',
    color: '#38bdf8',
    idealFreq: 2.9,
    idealLift: 21,
    idealPreset: 'trot',
    hint: '按 1 对角涉水 (Trot) 防打滑!',
  },
  gravel: {
    name: '乱石碎砂坡',
    color: '#c084fc',
    idealFreq: 3.1,
    idealLift: 24,
    idealPreset: 'gravel',
    hint: '按 4 碎石稳频 (Gravel) 强抓地!',
  },
};

const GAIT_PRESETS: Record<
  GaitPresetId,
  { label: string; key: string; freq: number; lift: number; phases: [number, number, number, number] }
> = {
  trot: { label: '1 涉水 Trot', key: '1', freq: 2.9, lift: 21, phases: [0, Math.PI, Math.PI, 0] },
  climb: { label: '2 攀阶 Climb', key: '2', freq: 2.5, lift: 30, phases: [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5] },
  bound: { label: '3 飞奔 Bound', key: '3', freq: 4.4, lift: 14, phases: [0, 0.15, Math.PI, Math.PI + 0.15] },
  gravel: { label: '4 碎石稳跑', key: '4', freq: 3.1, lift: 24, phases: [0, Math.PI, Math.PI + 0.3, 0.3] },
};

export const xianghuGaitGame: GameModule = {
  meta: xianghuGaitMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    let posM = 0;
    let speedMs = 0;
    let battery = 100;
    let cpgClock = 0;
    let preset: GaitPresetId = 'bound';
    let freqHz = 4.4; // 1.6 .. 5.0
    let liftCm = 14;  // 10 .. 34
    let matchEff = 1; // 0..1
    let stumbleTimer = 0;
    let lastTerrain: TerrainKind = 'flat';
    let rivals: RivalDog[] = [];

    const presetBtns = new Map<GaitPresetId, HTMLButtonElement>();
    let freqSlider: HTMLInputElement | null = null;
    let liftSlider: HTMLInputElement | null = null;
    let freqValSpan: HTMLElement | null = null;
    let liftValSpan: HTMLElement | null = null;

    const getTerrainAt = (m: number): TerrainKind => {
      const segs = LEVELS[levelIdx].segments;
      for (const s of segs) {
        if (m >= s.startM && m < s.endM) return s.kind;
      }
      return segs[segs.length - 1]?.kind ?? 'flat';
    };

    const syncControlsUi = () => {
      presetBtns.forEach((b, id) => b.classList.toggle('is-active', id === preset));
      if (freqSlider) freqSlider.value = String(freqHz.toFixed(1));
      if (liftSlider) liftSlider.value = String(Math.round(liftCm));
      if (freqValSpan) freqValSpan.textContent = `${freqHz.toFixed(1)}Hz`;
      if (liftValSpan) liftValSpan.textContent = `${Math.round(liftCm)}cm`;
    };

    const applyPreset = (id: GaitPresetId) => {
      preset = id;
      const p = GAIT_PRESETS[id];
      freqHz = p.freq;
      liftCm = p.lift;
      host.audio.playSwitch();
      syncControlsUi();
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      presetBtns.clear();
      const deck = host.hud.getTactileDeck();

      (['trot', 'climb', 'bound', 'gravel'] as GaitPresetId[]).forEach((id) => {
        const p = GAIT_PRESETS[id];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn${id === preset ? ' is-active' : ''}`;
        b.textContent = p.label;
        b.addEventListener('click', () => applyPreset(id));
        deck.appendChild(b);
        presetBtns.set(id, b);
      });

      const mkSlider = (
        label: string,
        min: number,
        max: number,
        step: number,
        val: number,
        onInput: (v: number) => void
      ) => {
        const grp = document.createElement('label');
        grp.className = 'deck-slider-group';
        const txt = document.createElement('span');
        txt.textContent = label;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
        inp.value = String(val);
        const valEl = document.createElement('span');
        valEl.className = 'mono-num';
        valEl.style.minWidth = '42px';
        inp.addEventListener('input', () => onInput(Number(inp.value)));
        grp.append(txt, inp, valEl);
        deck.appendChild(grp);
        return { inp, valEl };
      };

      const fs = mkSlider('步频', 1.8, 5.0, 0.1, freqHz, (v) => {
        freqHz = v;
        syncControlsUi();
      });
      freqSlider = fs.inp;
      freqValSpan = fs.valEl;

      const ls = mkSlider('抬腿', 10, 34, 1, liftCm, (v) => {
        liftCm = v;
        syncControlsUi();
      });
      liftSlider = ls.inp;
      liftValSpan = ls.valEl;

      syncControlsUi();
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;
      posM = 0;
      speedMs = 0;
      battery = cfg.batteryBudget;
      cpgClock = 0;
      preset = 'bound';
      freqHz = GAIT_PRESETS.bound.freq;
      liftCm = GAIT_PRESETS.bound.lift;
      matchEff = 1;
      stumbleTimer = 0;
      lastTerrain = getTerrainAt(0);

      rivals = [
        { name: 'AI·绝影领航犬', color: '#fbbf24', posM: 0, speedMul: 0.94 * cfg.rivalPace, phase: 0, laneYOffset: -44 },
        { name: 'AI·疾风竞赛犬', color: '#c084fc', posM: 0, speedMul: 0.87 * cfg.rivalPace, phase: 1.4, laneYOffset: 42 },
      ];

      host.hud.setMetrics([
        { id: 'rank', label: '名次 / 赛程', value: `第 1 名 · 0/${cfg.lengthM}m`, ratio: 0, status: 'nominal' },
        { id: 'speed', label: '瞬时越野速度', value: '0.0 m/s', ratio: 0, status: 'info' },
        { id: 'match', label: 'CPG 地形匹配度', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'bat', label: '电池续航 (CoT)', value: '100%', ratio: 1, status: 'nominal' },
      ]);
      mountDeck();
      host.hud.pushToast(`湘湖越野发车！根据前方色带按 1/2/3/4 实时调谐 CPG 步态超越两台 AI 旗舰犬！`, 'info', '发枪起跑');
    };

    const finishRace = (won: boolean, rank: number, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const avgSpeed = posM / Math.max(1, simTime);
      const score = Math.round(
        (rank === 1 ? 800 : rank === 2 ? 480 : 220) +
          battery * 5 +
          avgSpeed * 22
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (rank === 1) stars = 2;
        if (rank === 1 && battery >= 22) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score,
        summary,
        metrics: [
          { label: '冲线名次', value: `第 ${rank} 名 / 3 台` },
          { label: '平均越野配速', value: `${avgSpeed.toFixed(2)} m/s` },
          { label: '剩余电池电量', value: `${Math.round(battery)}%` },
          { label: '完赛总耗时', value: `${simTime.toFixed(1)} s` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['xh-cpg-phase'],
      });
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      stumbleTimer = Math.max(0, stumbleTimer - dt);

      const curTerrain = getTerrainAt(posM);
      if (curTerrain !== lastTerrain) {
        lastTerrain = curTerrain;
        const ti = TERRAIN_INFO[curTerrain];
        host.hud.pushToast(`进入【${ti.name}】！${ti.hint}`, 'info', '地形切换');
      }

      const ti = TERRAIN_INFO[curTerrain];
      // Evaluate how well the player's live CPG parameters match the current terrain!
      const freqErr = Math.abs(freqHz - ti.idealFreq) / 2.2;
      const liftErr = Math.abs(liftCm - ti.idealLift) / 14;
      const presetBonus = preset === ti.idealPreset ? 0.14 : 0;
      matchEff = clamp(1 - freqErr * 0.58 - liftErr * 0.58 + presetBonus, 0.25, 1.0);

      // Terrain-specific physical penalty (tripping on stairs if lift too low, hydroplaning in water if freq too high)
      let baseMaxSpeed = curTerrain === 'flat' ? 30 : curTerrain === 'gravel' ? 24 : curTerrain === 'water' ? 22 : 21;
      if (curTerrain === 'stairs' && liftCm < 21) {
        baseMaxSpeed *= 0.48;
        if (stumbleTimer <= 0) {
          stumbleTimer = 0.65;
          host.audio.playWarning();
          particles.popText(canvasHandle.getSize().width * 0.36, canvasHandle.getSize().height * 0.52, '抬腿不足绊阶!', '#fb7185', 14);
        }
      } else if (curTerrain === 'water' && freqHz > 3.8) {
        baseMaxSpeed *= 0.58;
      }

      const targetSpeed = baseMaxSpeed * (0.45 + 0.62 * matchEff) * (0.75 + 0.12 * freqHz);
      speedMs = lerp(speedMs, battery > 0 ? targetSpeed : 4, clamp(dt * 4.5, 0, 1));
      posM += speedMs * dt;
      cpgClock += dt * freqHz * Math.PI * 2;

      // Realistic CoT quadratic power burn: over-revving frequency when mismatched burns extra battery!
      const powerBurn = (1.15 + freqHz * freqHz * 0.115 + (1 - matchEff) * 1.45) * dt;
      battery = Math.max(0, battery - powerBurn);

      // Update AI rivals (each runs adaptive terrain speed with small variance)
      for (const rv of rivals) {
        const rt = getTerrainAt(rv.posM);
        const rBase = rt === 'flat' ? 26.5 : rt === 'gravel' ? 21.8 : rt === 'water' ? 20.4 : 19.6;
        const rSpd = rBase * rv.speedMul * (0.96 + 0.06 * Math.sin(simTime * 1.7 + rv.phase));
        rv.posM += rSpd * dt;
        rv.phase += dt * (rSpd * 0.72);
      }

      particles.update(dt);

      // Compute rank
      let rank = 1;
      for (const rv of rivals) {
        if (rv.posM > posM) rank++;
      }

      const batStatus: MetricStatus = battery < 18 ? 'critical' : battery < 38 ? 'caution' : 'nominal';
      host.hud.updateMetric('rank', {
        value: `#${rank} · ${Math.min(cfg.lengthM, Math.round(posM))}/${cfg.lengthM}m`,
        ratio: clamp(posM / cfg.lengthM, 0, 1),
        status: rank === 1 ? 'nominal' : 'caution',
      });
      host.hud.updateMetric('speed', {
        value: `${(speedMs * 0.2).toFixed(1)} m/s`,
        ratio: clamp(speedMs / 34, 0, 1),
        status: matchEff >= 0.8 ? 'nominal' : 'info',
      });
      host.hud.updateMetric('match', {
        value: `${Math.round(matchEff * 100)}% ${ti.name.slice(0, 3)}`,
        ratio: matchEff,
        status: matchEff >= 0.8 ? 'nominal' : matchEff >= 0.55 ? 'caution' : 'critical',
      });
      host.hud.updateMetric('bat', {
        value: `${Math.round(battery)}%`,
        ratio: battery / 100,
        status: batStatus,
      });

      if (posM >= cfg.lengthM) {
        const won = rank <= 2;
        finishRace(
          won,
          rank,
          rank === 1
            ? `以第 1 名冲过湘湖跨地形测试场终点！剩余电量 ${Math.round(battery)}%，CPG 步态调谐完美！`
            : won
            ? `以第 ${rank} 名完赛，可提前 0.5 秒切入最优步态冲刺第 1 名拿 3 星！`
            : `落至第 3 名完赛，盯紧顶部地形色带及时按 1/2/3/4 切步态可大幅提速！`
        );
      } else if (battery <= 0) {
        finishRace(false, rank, '电池提前耗尽！减少全程满频 Bound 盲飙，在障碍区切低频高匹配步态可大幅优化 CoT 续航！');
      }
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      drawSceneBackdrop(ctx, 'xianghu', w, h, 0.22, 0.34);

      const pxPerM = 7.5;
      const camM = posM - (w * 0.34) / pxPerM;
      const trackTop = h * 0.49;
      const trackH = h * 0.25;
      const playerLaneY = trackTop + trackH * 0.54;

      // Draw scrolling multi-terrain Xianghu proving track!
      for (const seg of cfg.segments) {
        const sx = (seg.startM - camM) * pxPerM;
        const sw = (seg.endM - seg.startM) * pxPerM;
        if (sx + sw < -40 || sx > w + 40) continue;
        const ti = TERRAIN_INFO[seg.kind];

        ctx.fillStyle =
          seg.kind === 'flat'
            ? 'rgba(20, 34, 48, 0.90)'
            : seg.kind === 'stairs'
            ? 'rgba(46, 36, 18, 0.90)'
            : seg.kind === 'water'
            ? 'rgba(10, 56, 86, 0.88)'
            : 'rgba(38, 30, 52, 0.90)';
        ctx.fillRect(sx, trackTop, sw, trackH);

        // Top terrain color ribbon
        ctx.fillStyle = ti.color;
        ctx.fillRect(sx, trackTop, sw, 5);

        // Terrain textural cues (steps, water ripples, gravel dots, lane dashes)
        if (seg.kind === 'stairs') {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
          ctx.lineWidth = 2;
          for (let x = sx + 14; x < sx + sw; x += 28) {
            ctx.beginPath();
            ctx.moveTo(x, trackTop + 8);
            ctx.lineTo(x, trackTop + trackH - 8);
            ctx.stroke();
          }
        } else if (seg.kind === 'water') {
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
          ctx.lineWidth = 1.6;
          for (let row = 0; row < 4; row++) {
            const wy = trackTop + 26 + row * (trackH * 0.22);
            ctx.beginPath();
            for (let x = Math.max(0, sx); x < Math.min(w, sx + sw); x += 22) {
              const off = Math.sin(x * 0.05 + simTime * 5 + row) * 3;
              if (x === Math.max(0, sx)) ctx.moveTo(x, wy + off);
              else ctx.lineTo(x, wy + off);
            }
            ctx.stroke();
          }
        } else if (seg.kind === 'gravel') {
          ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
          for (let x = sx + 16; x < sx + sw - 10; x += 34) {
            ctx.fillRect(x, trackTop + 26 + ((x * 13) % (trackH - 44)), 6, 4);
          }
        } else {
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.24)';
          ctx.setLineDash([18, 16]);
          ctx.beginPath();
          ctx.moveTo(sx, playerLaneY);
          ctx.lineTo(sx + sw, playerLaneY);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Segment label sign
        if (sx > -120 && sx < w - 20) {
          ctx.fillStyle = 'rgba(5, 13, 24, 0.86)';
          ctx.beginPath();
          ctx.roundRect(Math.max(12, sx + 8), trackTop - 28, 136, 22, 8);
          ctx.fill();
          ctx.fillStyle = ti.color;
          ctx.font = '800 11.5px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`▶ ${ti.name}`, Math.max(20, sx + 16), trackTop - 13);
        }
      }

      // Finish line checkered banner
      const finX = (cfg.lengthM - camM) * pxPerM;
      if (finX > -40 && finX < w + 60) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(finX - 4, trackTop - 18, 8, trackH + 18);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('湘湖终点', finX, trackTop - 24);
      }

      // Draw Rival AI Quadrupeds
      for (const rv of rivals) {
        const rx = (rv.posM - camM) * pxPerM;
        if (rx < -90 || rx > w + 90) continue;
        const ry = playerLaneY + rv.laneYOffset;
        drawQuadrupedSide(ctx, {
          x: rx,
          y: ry,
          scale: 0.9,
          facing: 1,
          legPhases: [rv.phase, rv.phase + Math.PI, rv.phase + Math.PI, rv.phase],
          strideLen: 20,
          liftHeight: 14,
          accent: rv.color,
          bodyColor: '#1e2436',
          visorColor: rv.color,
          time: simTime,
        });
        ctx.fillStyle = rv.color;
        ctx.font = '700 10.5px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rv.name, rx, ry - 32);
      }

      // Draw Player CPG Quadruped Dog!
      const px = (posM - camM) * pxPerM;
      const pOff = GAIT_PRESETS[preset].phases;
      const legPhases: [number, number, number, number] = [
        cpgClock + pOff[0],
        cpgClock + pOff[1],
        cpgClock + pOff[2],
        cpgClock + pOff[3],
      ];
      drawQuadrupedSide(ctx, {
        x: px,
        y: playerLaneY + (stumbleTimer > 0 ? Math.sin(simTime * 35) * 4 : 0),
        pitch: stumbleTimer > 0 ? 0.22 : preset === 'bound' ? Math.sin(cpgClock) * 0.1 : 0,
        scale: 1.08,
        facing: 1,
        legPhases,
        strideLen: clamp(12 + freqHz * 3.8, 14, 30),
        liftHeight: clamp(liftCm * 0.72, 8, 25),
        accent: matchEff >= 0.8 ? '#a3e635' : stumbleTimer > 0 ? '#fb7185' : '#2dd4bf',
        visorColor: '#fde047',
        showJointGlow: true,
        time: simTime,
      });

      // Top Track Mini-Map / Upcoming Terrain Preview Ribbon (cleanly below top command bar!)
      const mapW = Math.min(440, Math.max(240, w - 360));
      const mapX = Math.round((w - 304) * 0.5 - mapW * 0.5);
      const mapY = 122;
      ctx.fillStyle = 'rgba(6, 15, 28, 0.86)';
      ctx.strokeStyle = 'rgba(130, 224, 214, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(mapX - 10, mapY - 12, mapW + 20, 44, 12);
      ctx.fill();
      ctx.stroke();

      for (const seg of cfg.segments) {
        const x1 = mapX + (seg.startM / cfg.lengthM) * mapW;
        const x2 = mapX + (seg.endM / cfg.lengthM) * mapW;
        ctx.fillStyle = TERRAIN_INFO[seg.kind].color;
        ctx.fillRect(x1, mapY + 8, Math.max(2, x2 - x1 - 1), 10);
      }
      // Rival & Player markers on minimap
      for (const rv of rivals) {
        const rx = mapX + clamp(rv.posM / cfg.lengthM, 0, 1) * mapW;
        ctx.fillStyle = rv.color;
        ctx.beginPath();
        ctx.arc(rx, mapY + 4, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      const pDotX = mapX + clamp(posM / cfg.lengthM, 0, 1) * mapW;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pDotX, mapY + 13, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Physics X-Ray Overlay (V): Live 4-Leg CPG Coupled Sine-Wave Oscilloscope!
      if (physicsOverlay) {
        const ox = mapX - 10;
        const oy = mapY + 44;
        const ow = mapW + 20;
        const oh = 74;
        ctx.fillStyle = 'rgba(6, 15, 28, 0.84)';
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(ox, oy, ow, oh, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#d9f99d';
        ctx.font = '700 10.5px "Cascadia Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`CPG 耦合波形 ｜ ${GAIT_PRESETS[preset].label} ｜ f=${freqHz.toFixed(1)}Hz h=${Math.round(liftCm)}cm`, ox + 12, oy + 16);

        const waveCols = ['#2dd4bf', '#38bdf8', '#fbbf24', '#f472b6'];
        const amp = clamp(liftCm * 0.65, 8, 22);
        for (let leg = 0; leg < 4; leg++) {
          ctx.strokeStyle = waveCols[leg];
          ctx.lineWidth = leg < 2 ? 2 : 1.4;
          ctx.beginPath();
          for (let dx = 0; dx < ow - 24; dx += 6) {
            const ph = cpgClock + pOff[leg] - dx * 0.032 * (freqHz * 0.4);
            const wy = oy + 46 - Math.sin(ph) * amp;
            if (dx === 0) ctx.moveTo(ox + 12 + dx, wy);
            else ctx.lineTo(ox + 12 + dx, wy);
          }
          ctx.stroke();
        }
      }

      particles.draw(ctx);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (e.key === '1') applyPreset('trot');
      else if (e.key === '2') applyPreset('climb');
      else if (e.key === '3') applyPreset('bound');
      else if (e.key === '4') applyPreset('gravel');
      else if (k === 'q') {
        freqHz = clamp(freqHz - 0.25, 1.8, 5.0);
        syncControlsUi();
      } else if (k === 'e') {
        freqHz = clamp(freqHz + 0.25, 1.8, 5.0);
        syncControlsUi();
      } else if (k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        liftCm = clamp(liftCm + 2, 10, 34);
        syncControlsUi();
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        liftCm = clamp(liftCm - 2, 10, 34);
        syncControlsUi();
      }
    };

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
