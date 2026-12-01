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
  ScienceComparison,
} from '../../core/game-interface';
import { drawAdditiveGlow } from '../../core/materials';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';

/**
 * Tile legend:
 * '#' = rammed-earth ancient wall
 * '.' = excavation floor
 * 'T' = low archaeological tunnel beam (height 0.6m — ONLY Quadruped Dog can pass!)
 * 'A'/'B'/'C' = bronze pressure plate (Channel 0/1/2)
 * 'a'/'b'/'c' = linked stone gate (Channel 0/1/2 — opens when matching plate is pressed!)
 * 'X' = Jade Cong restoration altar pedestal
 */
interface PuzzleLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  parMoves: number;
  grid: string[];
  humanStart: { x: number; y: number };
  dogStart: { x: number; y: number };
  blocks: { x: number; y: number }[]; // Heavy rammed-earth blocks (ONLY Dog can push!)
  relics: { x: number; y: number }[]; // Delicate Liangzhu Jade Cong (ONLY Humanoid can carry!)
}

const LEVELS: PuzzleLevel[] = [
  {
    name: '莫角山探方·双机初协同',
    subtitle: '教学 · 矮廊钻行与闸门联动',
    objective: '派四足机器狗钻过下方低矮探方廊道踩住 A 号压力板开闸，再切人形机器人(Q)搬运良渚玉琮归位祭台！',
    codexId: 'lz-mrta-coop',
    parMoves: 26,
    grid: [
      '###########',
      '#....#....#',
      '#....a..X.#',
      '#....#....#',
      '#....#....#',
      '#....T.A..#',
      '###########',
    ],
    humanStart: { x: 2, y: 3 },
    dogStart: { x: 2, y: 5 },
    blocks: [],
    relics: [{ x: 3, y: 1 }],
  },
  {
    name: '反山王陵·推墩锁板双闸',
    subtitle: '标准 · 重石墩配重与双玉琮转运',
    objective: '先操控机器狗将夯土重石墩推上 A 号压力板永久锁开一闸，再钻过矮廊踩住 B 板，让人形机运完两件玉琮！',
    codexId: 'lz-affordance',
    parMoves: 48,
    grid: [
      '###########',
      '#....#.X#.#',
      '#....a..#X#',
      '#....#..b.#',
      '#...A#..#.#',
      '#....T.B#.#',
      '###########',
    ],
    humanStart: { x: 1, y: 2 },
    dogStart: { x: 1, y: 4 },
    blocks: [{ x: 2, y: 4 }],
    relics: [
      { x: 2, y: 1 },
      { x: 3, y: 3 },
    ],
  },
  {
    name: '瑶山祭坛·三闸连环复原',
    subtitle: '硬核 · 双墩连环锁闸与长程协同',
    objective: '操控机器狗依次推动两块重石墩锁开 A/B 两重石闸，再穿双矮廊踩住 C 板，护送人形机复原两件镇馆玉琮！',
    codexId: 'lz-vla-grounding',
    parMoves: 68,
    grid: [
      '###########',
      '#...#..##.#',
      '#...a..bcX#',
      '#...#..##.#',
      '#..A#.B##X#',
      '#...T..TC.#',
      '###########',
    ],
    humanStart: { x: 1, y: 2 },
    dogStart: { x: 1, y: 4 },
    blocks: [
      { x: 2, y: 4 },
      { x: 6, y: 3 },
    ],
    relics: [
      { x: 2, y: 1 },
      { x: 5, y: 1 },
    ],
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'lz-mrta-coop': {
    title: '异构多机协同任务规划（MRTA）',
    gameAction: '你发挥了四足狗钻低矮廊道与人形机精细抓取的异构特长，完成单台机器人绝对无法独立通关的良渚修复。',
    realRobotFact: '现代考古勘探与灾害救援正加速采用“四足探路越障 + 人形精密作业”的异构协同编队，通过统一任务分配器动态分工。',
    realData: '异构编队任务完成率提升 +140% ｜ 低矮通道通过高度 ≤ 0.55 m',
    codexId: 'lz-mrta-coop',
  },
  'lz-affordance': {
    title: '具身环境可供性（Affordance）语义理解',
    gameAction: '你利用机器狗高推力将夯土重石墩推上压板实现“无人值守锁闸”，释放了机器狗去执行下一重机关。',
    realRobotFact: '具身智能体通过 Affordance 视觉表征判断物体对自身形态的可操作性（可钻、可推、可握），从而利用环境道具解决瓶颈。',
    realData: '三维可供性图谱实时构建 ｜ 物理推力上限 180–260 N',
    codexId: 'lz-affordance',
  },
  'lz-vla-grounding': {
    title: '视觉-语言-动作（VLA）长程子目标拆解',
    gameAction: '在三闸连环的瑶山祭坛中，你清晰拆解了“推墩锁A→穿廊推墩锁B→再穿廊踩C→转运双玉琮”的长程动作链。',
    realRobotFact: 'VLA 具身大模型通过层次化任务规划将复杂多步目标拆成原子技能序列，并在状态变更时实时校验前置条件。',
    realData: '分层 VLA 任务树规划 ｜ 支持零样本长程多机推理',
    codexId: 'lz-vla-grounding',
  },
};

export const liangzhuPuzzleMeta: GameMeta = {
  id: 'liangzhu-puzzle',
  number: '04',
  shortTitle: '良渚拼玉',
  title: '良渚拼玉 · 具身协作解谜',
  enTitle: 'LIANGZHU RELIC DUO',
  landmark: '良渚古城遗址 · 莫角山考古舱',
  robotType: '人形 + 四足双机协同',
  genre: '双角色网格机关解谜',
  tagline: '走进五千年中华文明实证地良渚古城！自由切换四足机器狗与人形机器人，发挥各自专属能力破解考古机关、复原良渚玉琮！',
  accent: '#a78bfa',
  controlsHint: 'WASD / 方向键移动 ｜ Q 切换人形/四足狗 ｜ E / Space 人形抓放玉琮 ｜ Z 撤销一步',
  briefingSteps: [
    {
      title: '四足机器狗：钻矮廊 & 推重石墩',
      desc: '琥珀金四足狗重心低、推力猛，可轻松钻过标有“矮廊”的低矮脚手架，并推动夯土重石墩压住压力板！',
    },
    {
      title: '人形机器人：抓放良渚玉琮',
      desc: '青白人形机拥有灵巧双手，走近翠绿玉琮按 E/Space 即可轻柔抱起，穿越开启的石闸放在祭台(X)上复原！',
    },
    {
      title: '按 Q 随时切换，少步冲击 3 星',
      desc: '压力板 A/B/C 分别联动对应颜色石闸！踩板或推石墩压板可开闸，走错随时按 Z 撤销！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['lz-mrta-coop', 'lz-affordance', 'lz-vla-grounding'],
};

interface UndoSnap {
  human: { x: number; y: number };
  dog: { x: number; y: number };
  carryingRelicIdx: number;
  blocks: { x: number; y: number }[];
  relics: { x: number; y: number }[];
  activeBot: 'human' | 'dog';
  moves: number;
}

const CHANNEL_COLORS = ['#2dd4bf', '#fbbf24', '#c084fc'];
const CHANNEL_LABELS = ['A', 'B', 'C'];

export const liangzhuPuzzleGame: GameModule = {
  meta: liangzhuPuzzleMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    let grid: string[] = [];
    let cols = 11;
    let rows = 7;

    let human = { x: 2, y: 3 };
    let dog = { x: 2, y: 5 };
    let humanVis = { x: 2, y: 3 };
    let dogVis = { x: 2, y: 5 };
    let activeBot: 'human' | 'dog' = 'dog';
    let carryingRelicIdx = -1;
    let blocks: { x: number; y: number }[] = [];
    let relics: { x: number; y: number }[] = [];
    let moves = 0;
    let undoStack: UndoSnap[] = [];

    let switchBtn: HTMLButtonElement | null = null;
    let actionBtn: HTMLButtonElement | null = null;

    const getTile = (x: number, y: number): string => {
      if (y < 0 || y >= rows || x < 0 || x >= cols) return '#';
      return grid[y][x] ?? '#';
    };

    const getPlateStates = (): [boolean, boolean, boolean] => {
      const states: [boolean, boolean, boolean] = [false, false, false];
      const checkOccupant = (x: number, y: number) => {
        const t = getTile(x, y);
        if (t === 'A') states[0] = true;
        if (t === 'B') states[1] = true;
        if (t === 'C') states[2] = true;
      };
      checkOccupant(human.x, human.y);
      checkOccupant(dog.x, dog.y);
      for (const b of blocks) checkOccupant(b.x, b.y);
      return states;
    };

    const isGateOpen = (tile: string, plates: [boolean, boolean, boolean]): boolean => {
      if (tile === 'a') return plates[0];
      if (tile === 'b') return plates[1];
      if (tile === 'c') return plates[2];
      return true;
    };

    const countPlacedRelics = (): number => {
      let n = 0;
      for (let i = 0; i < relics.length; i++) {
        if (i === carryingRelicIdx) continue;
        if (getTile(relics[i].x, relics[i].y) === 'X') n++;
      }
      return n;
    };

    const pushUndo = () => {
      undoStack.push({
        human: { ...human },
        dog: { ...dog },
        carryingRelicIdx,
        blocks: blocks.map((b) => ({ ...b })),
        relics: relics.map((r) => ({ ...r })),
        activeBot,
        moves,
      });
      if (undoStack.length > 120) undoStack.shift();
    };

    const doUndo = () => {
      if (finished || paused || undoStack.length === 0) return;
      const snap = undoStack.pop()!;
      human = snap.human;
      dog = snap.dog;
      carryingRelicIdx = snap.carryingRelicIdx;
      blocks = snap.blocks;
      relics = snap.relics;
      activeBot = snap.activeBot;
      moves = snap.moves;
      host.audio.playHover();
      refreshUi();
    };

    const toggleBot = () => {
      if (finished || paused) return;
      activeBot = activeBot === 'dog' ? 'human' : 'dog';
      host.audio.playSwitch();
      refreshUi();
      host.hud.pushToast(
        activeBot === 'dog'
          ? '已切换至【四足机器狗】：可钻低矮探方廊道、推重石墩压机关！'
          : '已切换至【人形机器人】：可按 E/Space 抓起并复原良渚玉琮！',
        'info',
        '双机切换'
      );
    };

    const tryGrabOrPlace = () => {
      if (finished || paused) return;
      if (activeBot !== 'human') {
        host.audio.playWarning();
        host.hud.pushToast('四足机器狗无灵巧双手，无法搬运精密玉琮！请按 Q 切换人形机器人！', 'caution', '可供性约束');
        return;
      }

      if (carryingRelicIdx >= 0) {
        // Drop / place on current tile if no other relic or block is there
        const occupied = relics.some(
          (r, idx) => idx !== carryingRelicIdx && r.x === human.x && r.y === human.y
        );
        if (occupied) {
          host.audio.playWarning();
          return;
        }
        pushUndo();
        relics[carryingRelicIdx] = { x: human.x, y: human.y };
        const onAltar = getTile(human.x, human.y) === 'X';
        carryingRelicIdx = -1;
        moves++;
        host.audio.playPluck(onAltar);
        if (onAltar) {
          host.hud.pushToast('良渚神徽玉琮精准落位复原祭台！', 'nominal', '文物复原');
        }
        refreshUi();
        checkWin();
      } else {
        // Grab relic at current tile or adjacent tile
        let foundIdx = relics.findIndex((r) => r.x === human.x && r.y === human.y);
        if (foundIdx < 0) {
          foundIdx = relics.findIndex(
            (r) => Math.abs(r.x - human.x) + Math.abs(r.y - human.y) === 1
          );
        }
        if (foundIdx >= 0) {
          pushUndo();
          carryingRelicIdx = foundIdx;
          relics[foundIdx] = { x: human.x, y: human.y };
          moves++;
          host.audio.playBolt();
          host.hud.pushToast('人形灵巧手已稳稳托起良渚玉琮，请护送至翠绿祭台(X)按 E 放下！', 'nominal', '玉琮抓取');
          refreshUi();
        } else {
          host.audio.playHover();
        }
      }
    };

    const tryMove = (dx: number, dy: number) => {
      if (finished || paused) return;
      const plates = getPlateStates();
      const bot = activeBot === 'dog' ? dog : human;
      const other = activeBot === 'dog' ? human : dog;
      const nx = bot.x + dx;
      const ny = bot.y + dy;
      const tile = getTile(nx, ny);

      if (tile === '#') {
        host.audio.playHover();
        return;
      }
      if (nx === other.x && ny === other.y) {
        host.audio.playWarning();
        return;
      }
      if ((tile === 'a' || tile === 'b' || tile === 'c') && !isGateOpen(tile, plates)) {
        host.audio.playWarning();
        host.hud.pushToast(`石闸门 ${tile.toUpperCase()} 处于闭合状态，请先压住对应压力板！`, 'caution', '机关闭锁');
        return;
      }
      if (tile === 'T' && activeBot === 'human') {
        host.audio.playWarning();
        host.hud.pushToast('探方廊道净高仅 0.6 米，人形机器人无法通过！请按 Q 派四足狗钻行！', 'caution', '可供性约束');
        return;
      }

      // Check heavy block collision
      const bIdx = blocks.findIndex((b) => b.x === nx && b.y === ny);
      if (bIdx >= 0) {
        if (activeBot === 'human') {
          host.audio.playWarning();
          host.hud.pushToast('夯土重石墩重达 150 kg，仅大推力四足机器狗可推动！', 'caution', '推力不足');
          return;
        }
        const bnx = nx + dx;
        const bny = ny + dy;
        const bTile = getTile(bnx, bny);
        const blockedByWall = bTile === '#' || bTile === 'T' || bTile === 'X';
        const blockedByGate = (bTile === 'a' || bTile === 'b' || bTile === 'c') && !isGateOpen(bTile, plates);
        const blockedByEntity =
          (bnx === other.x && bny === other.y) ||
          blocks.some((b) => b.x === bnx && b.y === bny) ||
          relics.some((r, rIdx) => rIdx !== carryingRelicIdx && r.x === bnx && r.y === bny);

        if (blockedByWall || blockedByGate || blockedByEntity) {
          host.audio.playWarning();
          return;
        }

        pushUndo();
        blocks[bIdx].x = bnx;
        blocks[bIdx].y = bny;
        dog.x = nx;
        dog.y = ny;
        moves++;
        host.audio.playFootstep(0.95);
        const newPlates = getPlateStates();
        if (
          (newPlates[0] && !plates[0]) ||
          (newPlates[1] && !plates[1]) ||
          (newPlates[2] && !plates[2])
        ) {
          host.audio.playBolt();
          host.hud.pushToast('重石墩精准压住青铜压力板！对应石闸门已永久锁开！', 'nominal', '机关锁开');
        }
        refreshUi();
        return;
      }

      // Normal step
      pushUndo();
      bot.x = nx;
      bot.y = ny;
      if (activeBot === 'human' && carryingRelicIdx >= 0) {
        relics[carryingRelicIdx] = { x: human.x, y: human.y };
      }
      moves++;
      host.audio.playFootstep(activeBot === 'dog' ? 0.45 : 0.65);

      const newPlates = getPlateStates();
      if (
        (newPlates[0] && !plates[0]) ||
        (newPlates[1] && !plates[1]) ||
        (newPlates[2] && !plates[2])
      ) {
        host.audio.playBolt();
        host.hud.pushToast('压力板已触发，联动考古石闸门开启！', 'nominal', '双机联动');
      }
      refreshUi();
    };

    const checkWin = () => {
      if (countPlacedRelics() >= relics.length) {
        finished = true;
        const cfg = LEVELS[levelIdx];
        const overPar = Math.max(0, moves - cfg.parMoves);
        const stars: 1 | 2 | 3 = overPar <= 0 ? 3 : overPar <= 12 ? 2 : 1;
        const score = Math.max(300, 1200 - overPar * 25 + stars * 180);
        host.completeLevel({
          levelIndex: levelIdx,
          won: true,
          stars,
          score,
          summary: `人形与四足双机完美协作，共 ${moves} 步（标准 ${cfg.parMoves} 步）完成良渚玉琮归位复原！`,
          metrics: [
            { label: '协同总步数', value: `${moves} 步 (3星标准 ≤ ${cfg.parMoves})` },
            { label: '复原玉琮数量', value: `${relics.length} / ${relics.length} 件` },
            { label: '耗时', value: `${simTime.toFixed(1)} s` },
          ],
          scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['lz-mrta-coop'],
        });
      }
    };

    const refreshUi = () => {
      const cfg = LEVELS[levelIdx];
      const placed = countPlacedRelics();
      const plates = getPlateStates();
      const openText = plates
        .map((on, i) => (on ? `${CHANNEL_LABELS[i]}开` : ''))
        .filter(Boolean)
        .join(' ') || '全闭';

      host.hud.updateMetric('bot', {
        value: activeBot === 'dog' ? '四足狗(钻廊/推墩)' : carryingRelicIdx >= 0 ? '人形(捧玉琮中)' : '人形(抓放玉琮)',
        status: activeBot === 'dog' ? 'caution' : 'info',
      });
      host.hud.updateMetric('relics', {
        value: `${placed} / ${relics.length} 件`,
        ratio: placed / Math.max(1, relics.length),
        status: placed === relics.length ? 'nominal' : 'info',
      });
      host.hud.updateMetric('moves', {
        value: `${moves} / ${cfg.parMoves} 步`,
        ratio: clamp(1 - Math.max(0, moves - cfg.parMoves) / 20, 0.15, 1),
        status: moves <= cfg.parMoves ? 'nominal' : 'caution',
      });
      host.hud.updateMetric('gates', {
        value: openText,
        status: plates.some(Boolean) ? 'nominal' : 'info',
      });

      if (switchBtn) {
        switchBtn.textContent = activeBot === 'dog' ? '切人形机 (Q)' : '切四足狗 (Q)';
      }
      if (actionBtn) {
        actionBtn.textContent = carryingRelicIdx >= 0 ? '放下玉琮 (E)' : '抓起玉琮 (E)';
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const mk = (text: string, cls: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn ${cls}`;
        b.textContent = text;
        b.addEventListener('click', fn);
        deck.appendChild(b);
        return b;
      };
      switchBtn = mk('切人形机 (Q)', 'is-gold', () => toggleBot());
      actionBtn = mk('抓起玉琮 (E)', '', () => tryGrabOrPlace());
      mk('↑', '', () => tryMove(0, -1));
      mk('←', '', () => tryMove(-1, 0));
      mk('↓', '', () => tryMove(0, 1));
      mk('→', '', () => tryMove(1, 0));
      mk('撤销 (Z)', '', () => doUndo());
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      grid = cfg.grid;
      rows = grid.length;
      cols = grid[0].length;
      human = { ...cfg.humanStart };
      dog = { ...cfg.dogStart };
      humanVis = { ...human };
      dogVis = { ...dog };
      activeBot = 'dog';
      carryingRelicIdx = -1;
      blocks = cfg.blocks.map((b) => ({ ...b }));
      relics = cfg.relics.map((r) => ({ ...r }));
      moves = 0;
      undoStack = [];
      finished = false;
      simTime = 0;
      particles.clear();

      host.hud.setMetrics([
        { id: 'bot', label: '当前操控单位', value: '四足狗(钻廊/推墩)', status: 'caution' },
        { id: 'relics', label: '玉琮复原进度', value: `0 / ${relics.length} 件`, ratio: 0, status: 'info' },
        { id: 'moves', label: '步数 / 3星标准', value: `0 / ${cfg.parMoves} 步`, ratio: 1, status: 'nominal' },
        { id: 'gates', label: '青铜机关闸门', value: '全闭', status: 'info' },
      ]);
      mountDeck();
      refreshUi();
      host.hud.pushToast(`已进入 ${cfg.name}：先用四足狗探路踩板或推石墩，再按 Q 切人形机搬玉琮！`, 'info', '考古协同');
    };

    const getBoardGeom = (w: number, h: number) => {
      const leftSafe = 18;
      const rightSafe = Math.max(leftSafe + 340, w - 314);
      const topSafe = 104;
      const bottomSafe = Math.max(topSafe + 240, h - 224);
      const availW = rightSafe - leftSafe;
      const availH = bottomSafe - topSafe;
      const tile = Math.floor(clamp(Math.min(availW / cols, availH / rows), 36, 62));
      const bw = tile * cols;
      const bh = tile * rows;
      const ox = Math.round(leftSafe + (availW - bw) * 0.5);
      const oy = Math.round(topSafe + (availH - bh) * 0.5);
      return { tile, ox, oy, bw, bh };
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      drawSceneBackdrop(ctx, 'liangzhu', w, h, 0.28, 0.36);

      const { tile, ox, oy } = getBoardGeom(w, h);
      const plates = getPlateStates();

      // Excavation pit outer frame
      ctx.fillStyle = 'rgba(7, 16, 28, 0.84)';
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ox - 10, oy - 10, cols * tile + 20, rows * tile + 20, 14);
      ctx.fill();
      ctx.stroke();

      // Draw grid tiles
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const ch = getTile(c, r);
          const tx = ox + c * tile;
          const ty = oy + r * tile;

          if (ch === '#') {
            // Rammed-earth ancient Liangzhu wall
            ctx.fillStyle = '#25211e';
            ctx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
            ctx.fillStyle = '#362f29';
            ctx.fillRect(tx + 4, ty + 4, tile - 8, tile * 0.36);
            ctx.strokeStyle = 'rgba(180, 145, 95, 0.26)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tx + 2, ty + 2, tile - 4, tile - 4);
            continue;
          }

          // Excavation tile floor
          ctx.fillStyle = (r + c) % 2 === 0 ? '#111d2c' : '#142233';
          ctx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);

          if (ch === 'T') {
            // Low archaeological scaffolding beam (height 0.6m — Dog only!)
            ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
            ctx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(tx + 5, ty + 5, tile - 10, tile - 10);
            ctx.fillStyle = '#fde68a';
            ctx.font = '700 10.5px "Microsoft YaHei UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('矮廊', tx + tile * 0.5, ty + tile * 0.44);
            ctx.font = '700 9.5px "Microsoft YaHei UI", sans-serif';
            ctx.fillText('仅四足', tx + tile * 0.5, ty + tile * 0.72);
          } else if (ch === 'A' || ch === 'B' || ch === 'C') {
            const ci = ch === 'A' ? 0 : ch === 'B' ? 1 : 2;
            const col = CHANNEL_COLORS[ci];
            const active = plates[ci];
            ctx.fillStyle = active ? col : 'rgba(15, 28, 44, 0.9)';
            ctx.strokeStyle = col;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.roundRect(tx + 8, ty + 8, tile - 16, tile - 16, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = active ? '#05111e' : col;
            ctx.font = '800 13px "Cascadia Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${ch}板`, tx + tile * 0.5, ty + tile * 0.57);
          } else if (ch === 'a' || ch === 'b' || ch === 'c') {
            const ci = ch === 'a' ? 0 : ch === 'b' ? 1 : 2;
            const col = CHANNEL_COLORS[ci];
            const open = plates[ci];
            if (open) {
              ctx.strokeStyle = col;
              ctx.lineWidth = 1.6;
              ctx.setLineDash([4, 3]);
              ctx.strokeRect(tx + 5, ty + 5, tile - 10, tile - 10);
              ctx.setLineDash([]);
              ctx.fillStyle = col;
              ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(`${CHANNEL_LABELS[ci]}开`, tx + tile * 0.5, ty + tile * 0.56);
            } else {
              ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
              ctx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
              ctx.strokeStyle = col;
              ctx.lineWidth = 2.6;
              ctx.strokeRect(tx + 5, ty + 5, tile - 10, tile - 10);
              ctx.fillStyle = col;
              ctx.font = '800 12px "Microsoft YaHei UI", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(`${CHANNEL_LABELS[ci]}闸`, tx + tile * 0.5, ty + tile * 0.57);
            }
          } else if (ch === 'X') {
            // Jade Cong Restoration Altar Pedestal
            drawAdditiveGlow(ctx, tx + tile * 0.5, ty + tile * 0.5, tile * 0.5, '45, 212, 191', 0.3);
            ctx.strokeStyle = '#2dd4bf';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.roundRect(tx + 7, ty + 7, tile - 14, tile - 14, 6);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(tx + tile * 0.5, ty + tile * 0.5, tile * 0.22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#99f6e4';
            ctx.font = '700 10px "Microsoft YaHei UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('复原台', tx + tile * 0.5, ty + tile - 10);
          }
        }
      }

      // Physics/Affordance X-Ray Overlay (V): draw glowing signal wires linking Plates -> Gates
      if (physicsOverlay) {
        const findPos = (targetCh: string) => {
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (getTile(c, r) === targetCh) {
                return { x: ox + (c + 0.5) * tile, y: oy + (r + 0.5) * tile };
              }
            }
          }
          return null;
        };
        const pairs: [string, string, number][] = [
          ['A', 'a', 0],
          ['B', 'b', 1],
          ['C', 'c', 2],
        ];
        for (const [pCh, gCh, ci] of pairs) {
          const p = findPos(pCh);
          const g = findPos(gCh);
          if (!p || !g) continue;
          ctx.strokeStyle = CHANNEL_COLORS[ci];
          ctx.globalAlpha = plates[ci] ? 0.72 : 0.28;
          ctx.lineWidth = plates[ci] ? 2.4 : 1.4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(g.x, g.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
      }

      // Draw heavy rammed-earth stone blocks (pushable by Dog)
      for (const b of blocks) {
        const bx = ox + b.x * tile + 7;
        const by = oy + b.y * tile + 7;
        const bs = tile - 14;
        ctx.fillStyle = '#785a3c';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bx, by, bs, bs, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.font = '800 11px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('重石墩', bx + bs * 0.5, by + bs * 0.58);
      }

      // Draw Jade Cong relics (on floor)
      for (let i = 0; i < relics.length; i++) {
        if (i === carryingRelicIdx) continue;
        const rel = relics[i];
        const rx = ox + (rel.x + 0.5) * tile;
        const ry = oy + (rel.y + 0.5) * tile;
        const onAltar = getTile(rel.x, rel.y) === 'X';
        drawAdditiveGlow(ctx, rx, ry, tile * 0.45, onAltar ? '52, 211, 153' : '45, 212, 191', 0.48);
        // Classic square-outer, round-inner Liangzhu Jade Cong icon!
        ctx.fillStyle = onAltar ? '#34d399' : '#2dd4bf';
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(rx - 14, ry - 14, 28, 28, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#091b22';
        ctx.beginPath();
        ctx.arc(rx, ry, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Smoothly interpolate visual robot coordinates
      const drawBotMarker = (
        vx: number,
        vy: number,
        kind: 'dog' | 'human',
        isActive: boolean
      ) => {
        const cx = ox + (vx + 0.5) * tile;
        const cy = oy + (vy + 0.5) * tile;

        if (isActive) {
          const pulse = tile * 0.42 + Math.sin(simTime * 6) * 2.5;
          ctx.strokeStyle = kind === 'dog' ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (kind === 'dog') {
          // Top-down Quadruped Robot Dog
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          // 4 articulated corner legs
          for (const [lx, ly] of [
            [-14, -12],
            [14, -12],
            [-14, 12],
            [14, 12],
          ]) {
            ctx.fillStyle = '#64748b';
            ctx.beginPath();
            ctx.arc(cx + lx, cy + ly, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#182436';
          ctx.beginPath();
          ctx.roundRect(cx - 15, cy - 11, 30, 22, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(cx + 8, cy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef3c7';
          ctx.font = '800 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('四足', cx, cy + 25);
        } else {
          // Humanoid Robot Avatar
          ctx.fillStyle = '#e2ecf8';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(cx - 13, cy - 11, 26, 20, 8);
          ctx.fill();
          ctx.stroke();
          // Head visor
          ctx.fillStyle = '#07101f';
          ctx.beginPath();
          ctx.arc(cx, cy - 2, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          if (carryingRelicIdx >= 0) {
            // Holding glowing Jade Cong overhead!
            ctx.fillStyle = '#2dd4bf';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(cx - 9, cy - 26, 18, 18, 3);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = '#bae6fd';
          ctx.font = '800 10px "Microsoft YaHei UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('人形', cx, cy + 25);
        }
      };

      drawBotMarker(dogVis.x, dogVis.y, 'dog', activeBot === 'dog');
      drawBotMarker(humanVis.x, humanVis.y, 'human', activeBot === 'human');

      particles.draw(ctx);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        tryMove(0, -1);
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        tryMove(0, 1);
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        tryMove(-1, 0);
      } else if (k === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        tryMove(1, 0);
      } else if (k === 'q') {
        e.preventDefault();
        toggleBot();
      } else if (k === 'e' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        tryGrabOrPlace();
      } else if (k === 'z') {
        e.preventDefault();
        doUndo();
      }
    };

    const onCanvasClick = (e: MouseEvent) => {
      if (host.isPaused() || paused || finished) return;
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      const { tile, ox, oy } = getBoardGeom(w, h);
      const gx = Math.floor((mx - ox) / tile);
      const gy = Math.floor((my - oy) / tile);
      if (gx === dog.x && gy === dog.y && activeBot !== 'dog') {
        toggleBot();
      } else if (gx === human.x && gy === human.y && activeBot !== 'human') {
        toggleBot();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    canvasHandle.canvas.addEventListener('click', onCanvasClick);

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

      simTime += dt;
      humanVis.x = lerp(humanVis.x, human.x, clamp(dt * 16, 0, 1));
      humanVis.y = lerp(humanVis.y, human.y, clamp(dt * 16, 0, 1));
      dogVis.x = lerp(dogVis.x, dog.x, clamp(dt * 16, 0, 1));
      dogVis.y = lerp(dogVis.y, dog.y, clamp(dt * 16, 0, 1));
      particles.update(dt);

      const t0 = performance.now();
      draw();
      reportRenderCostMs(performance.now() - t0);
    };
    rafId = requestAnimationFrame(loop);

    return {
      destroy() {
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        canvasHandle.canvas.removeEventListener('click', onCanvasClick);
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
