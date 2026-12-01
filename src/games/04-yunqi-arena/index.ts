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

type EnemyKind = 'roller' | 'turret' | 'juggernaut' | 'boss';

interface EnemyBot {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  angle: number;
  shootCd: number;
  hitFlash: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
  bouncesLeft: number;
  bouncedCount: number;
  damage: number;
  r: number;
  life: number;
  color: string;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  val: number;
}

interface Afterimage {
  x: number;
  y: number;
  life: number;
}

interface UpgradeChoice {
  id: 'multishot' | 'ricochet' | 'nova' | 'dash';
  title: string;
  desc: string;
  color: string;
}

interface ArenaLevel {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  waves: number;
  hasBoss: boolean;
  enemyScale: number;
}

const LEVELS: ArenaLevel[] = [
  {
    name: '云栖初试 · 3波压力突围',
    subtitle: '教学 · 墙壁弹射与磁暴反制',
    objective: '操控云栖人形机甲清剿 3 波失控测试靶机！善用墙壁弹射绕后、Space 相位冲刺与 E 磁暴反弹敌弹！',
    codexId: 'yq-dwa-evade',
    waves: 3,
    hasBoss: false,
    enemyScale: 1.0,
  },
  {
    name: '算力狂潮 · 重甲盾车突围',
    subtitle: '标准 · 墙面反弹破盾与局内升级',
    objective: '抵御 4 波含重甲盾车与激光炮桩的狂潮！拾取算力核心按 1/2/3 实时进化武器，墙面反弹秒破前盾！',
    codexId: 'yq-ricochet-reflex',
    waves: 4,
    hasBoss: false,
    enemyScale: 1.25,
  },
  {
    name: '具身终极试炼 · 云栖巨兽 BOSS',
    subtitle: '硬核 · 多波高密弹幕 + 压测巨兽决战',
    objective: '一路进化火力并击败压轴登场的“云栖重装压测巨兽”，证明杭州具身原型机的终极实战极限！',
    codexId: 'yq-online-rl',
    waves: 4,
    hasBoss: true,
    enemyScale: 1.4,
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'yq-dwa-evade': {
    title: '动态窗口法（DWA）高机动闪避与弹道预判',
    gameAction: '你借 WASD 蛇形走位与 Space 相位冲刺在密集弹幕与失控靶机中高速穿梭，实现了零碰擦闪避。',
    realRobotFact: '动态窗口法(DWA)每 10 ms 在机器人加速度极限内采样数百条速度轨迹，筛选距离障碍最远且朝向目标的最优逃逸路径。',
    realData: '规划周期 10 ms ｜ 高机动急转变向加速度 > 1.2 G',
    codexId: 'yq-dwa-evade',
  },
  'yq-ricochet-reflex': {
    title: '全向激光反射解算与磁暴反制闭环',
    gameAction: '你利用护墙反射(θ_i = θ_r)打出暴击反弹球绕后击穿盾车，并用 E 磁暴波把敌方光弹原路反杀！',
    realRobotFact: '结合场馆三维点云边界建模，具身系统可毫秒级求解几何反射路径并触发全向电磁主动反制闭环。',
    realData: '几何求交延迟 < 0.3 ms ｜ 360° 全向威胁覆盖',
    codexId: 'yq-ricochet-reflex',
  },
  'yq-online-rl': {
    title: '端侧在线元学习与实时技能进化',
    gameAction: '你在激战中不断吞噬算力核心热加载三连散射、超级弹射与雷霆磁暴，体验端侧 AI 越战越强的进化！',
    realRobotFact: '新一代具身人形机载 100+ TOPS 端侧算力模组，支持在实战中动态更新策略权重与热切换技能树。',
    realData: '端侧算力 100+ TOPS ｜ 局内策略毫秒级热加载',
    codexId: 'yq-online-rl',
  },
};

export const yunqiArenaMeta: GameMeta = {
  id: 'yunqi-arena',
  number: '04',
  shortTitle: '云栖突围',
  title: '云栖突围 · 机甲肉鸽生存',
  enTitle: 'YUNQI OVERDRIVE',
  landmark: '杭州云栖小镇 · 全息压力试炼场',
  robotType: '高机动原型人形机甲',
  genre: '双摇杆弹射 / 肉鸽进化生存',
  tagline: '闯入杭州云栖小镇全息压力试炼场！发射墙壁暴击弹射光盘、相位冲刺穿弹幕、释放 360° 磁暴反弹敌弹、吃核实时肉鸽升级！',
  accent: '#a78bfa',
  controlsHint: 'WASD 移动 ｜ 鼠标瞄准 + 左键发射（可开自动射击）｜ Space 相位无敌冲刺 ｜ E / 右键 360° 磁暴反弹敌弹 ｜ 升级时按 1/2/3 进化！',
  briefingSteps: [
    {
      title: '瞄准墙壁打出暴击弹射球！',
      desc: '动能光盘撞击竞技场墙壁会反弹并叠加 +40% 暴击伤害！对付正面带护盾的重甲靶车，打墙壁反弹绕后一发入魂！',
    },
    {
      title: 'Space 相位冲刺 + E 磁暴弹反',
      desc: '按 Space 无敌穿越敌群与弹幕；敌人朝你发射红色激光球时，果断按 E 释放 360° 磁暴把子弹全数反弹回去反杀！',
    },
    {
      title: '吞噬算力核心实时肉鸽进化',
      desc: '击碎失控靶机拾取青金算力核心，升级瞬间触发子弹时间，按 1 / 2 / 3 选择散射、超弹射或雷霆磁暴越战越爽！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['yq-dwa-evade', 'yq-ricochet-reflex', 'yq-online-rl'],
};

const UPGRADE_POOL: UpgradeChoice[] = [
  { id: 'multishot', title: '1 · 多重散射矩阵', desc: '每次发射追加 +1 枚动能弹射光盘！', color: '#38bdf8' },
  { id: 'ricochet', title: '2 · 超导墙壁弹射', desc: '光盘弹射次数 +2，且每次墙壁反弹伤害 +45%！', color: '#fbbf24' },
  { id: 'nova', title: '3 · 磁暴反射扩容', desc: 'E 磁暴范围 +35%、冷却加快并立即回复 25% 护盾！', color: '#2dd4bf' },
  { id: 'dash', title: '4 · 雷霆相位冲刺', desc: 'Space 冲刺冷却减半，冲刺路径爆出高伤电弧！', color: '#c084fc' },
];

export const yunqiArenaGame: GameModule = {
  meta: yunqiArenaMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    // Logical arena size (920 x 520) safely mapped inside viewport!
    const AW = 920;
    const AH = 520;

    let player = {
      x: AW * 0.5,
      y: AH * 0.5,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: 100,
      maxHp: 100,
      dashTimer: 0,
      dashCd: 0,
      invulnTimer: 0,
      novaCd: 0,
      novaRing: 0,
      fireCd: 0,
    };

    // Roguelite upgrade levels
    let multiShot = 1;
    let maxBounces = 2;
    let bounceDmgBonus = 0.35;
    let novaRadius = 150;
    let novaCooldownBase = 4.2;
    let dashCooldownBase = 1.35;
    let thunderDash = false;
    let autoFire = true;

    let xp = 0;
    let xpToNext = 70;
    let upgradeLevel = 1;
    let pendingUpgrades: UpgradeChoice[] | null = null;

    let wave = 1;
    let waveSpawnLeft = 0;
    let spawnTimer = 0.5;
    let enemies: EnemyBot[] = [];
    let bullets: Bullet[] = [];
    let shards: Shard[] = [];
    let afterimages: Afterimage[] = [];
    let nextId = 1;

    let kills = 0;
    let ricochetKills = 0;
    let reflectedOrbs = 0;
    let score = 0;
    let shakeMag = 0;

    const keys = { up: false, down: false, left: false, right: false };
    let mouseDown = false;
    let mouseArena = { x: AW * 0.75, y: AH * 0.5 };
    let autoBtn: HTMLButtonElement | null = null;

    const getArenaTransform = (w: number, h: number) => {
      const safeLeft = 24;
      const safeRight = Math.max(safeLeft + 420, w - 314);
      const safeTop = 100;
      const safeBottom = Math.max(safeTop + 260, h - 208);
      const availW = safeRight - safeLeft;
      const availH = safeBottom - safeTop;
      const scale = Math.min(availW / AW, availH / AH);
      const drawW = AW * scale;
      const drawH = AH * scale;
      const ox = Math.round(safeLeft + (availW - drawW) * 0.5);
      const oy = Math.round(safeTop + (availH - drawH) * 0.5);
      return { scale, ox, oy, drawW, drawH };
    };

    const spawnWaveEnemy = () => {
      const cfg = LEVELS[levelIdx];
      // Spawn along arena edges away from player
      let ex = 40;
      let ey = 40;
      for (let tries = 0; tries < 8; tries++) {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) {
          ex = 40 + Math.random() * (AW - 80);
          ey = 36;
        } else if (edge === 1) {
          ex = 40 + Math.random() * (AW - 80);
          ey = AH - 36;
        } else if (edge === 2) {
          ex = 36;
          ey = 40 + Math.random() * (AH - 80);
        } else {
          ex = AW - 36;
          ey = 40 + Math.random() * (AH - 80);
        }
        if (dist(ex, ey, player.x, player.y) > 190) break;
      }

      const r = Math.random();
      let kind: EnemyKind = 'roller';
      if (wave >= 2 && r < 0.34) kind = 'turret';
      else if (wave >= 2 && r > 0.72) kind = 'juggernaut';

      const hpMul = cfg.enemyScale * (1 + (wave - 1) * 0.18);
      const baseHp = kind === 'roller' ? 32 : kind === 'turret' ? 46 : 86;
      const rad = kind === 'juggernaut' ? 23 : kind === 'turret' ? 19 : 16;

      enemies.push({
        id: nextId++,
        kind,
        x: ex,
        y: ey,
        vx: 0,
        vy: 0,
        hp: Math.round(baseHp * hpMul),
        maxHp: Math.round(baseHp * hpMul),
        r: rad,
        angle: Math.atan2(player.y - ey, player.x - ex),
        shootCd: 1.2 + Math.random() * 1.1,
        hitFlash: 0,
      });
    };

    const spawnBoss = () => {
      enemies.push({
        id: nextId++,
        kind: 'boss',
        x: AW * 0.5,
        y: 96,
        vx: 0,
        vy: 0,
        hp: 460,
        maxHp: 460,
        r: 38,
        angle: Math.PI * 0.5,
        shootCd: 1.4,
        hitFlash: 0,
      });
      shakeMag = 10;
      host.audio.playCritical();
      host.hud.pushToast('警告！压轴【云栖重装压测巨兽】进场！善用磁暴反弹其环状弹幕并借助墙壁弹射暴击！', 'critical', 'BOSS 来袭');
    };

    const startWave = (wNum: number) => {
      const cfg = LEVELS[levelIdx];
      wave = wNum;
      waveSpawnLeft = 6 + wNum * 3 + levelIdx * 2;
      spawnTimer = 0.4;
      if (cfg.hasBoss && wNum === cfg.waves) {
        waveSpawnLeft = 5;
        spawnBoss();
      } else {
        host.hud.pushToast(`第 ${wNum}/${cfg.waves} 波失控靶机涌入云栖试炼场！`, 'info', `WAVE ${wNum}`);
      }
    };

    const fireVolley = () => {
      const baseAng = player.angle;
      const spreadStep = 0.14;
      for (let i = 0; i < multiShot; i++) {
        const offset = (i - (multiShot - 1) * 0.5) * spreadStep;
        const ang = baseAng + offset;
        bullets.push({
          x: player.x + Math.cos(ang) * 20,
          y: player.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * 620,
          vy: Math.sin(ang) * 620,
          fromPlayer: true,
          bouncesLeft: maxBounces,
          bouncedCount: 0,
          damage: 20,
          r: 6,
          life: 2.3,
          color: '#38bdf8',
        });
      }
      host.audio.playServo(1.45);
    };

    const triggerDash = () => {
      if (finished || paused || pendingUpgrades || player.dashCd > 0) return;
      let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (dx === 0 && dy === 0) {
        dx = Math.cos(player.angle);
        dy = Math.sin(player.angle);
      } else {
        const l = Math.hypot(dx, dy);
        dx /= l;
        dy /= l;
      }
      player.dashTimer = 0.2;
      player.invulnTimer = 0.34;
      player.dashCd = dashCooldownBase;
      player.vx = dx * 680;
      player.vy = dy * 680;
      shakeMag = 4;
      host.audio.playSwitch();
      particles.burst(player.x, player.y, 10, '#a78bfa', 180, 3.5, 0.35, 0);

      if (thunderDash) {
        // Shock nearby enemies along dash start
        for (const e of enemies) {
          if (dist(e.x, e.y, player.x, player.y) < 115) {
            e.hp -= 26;
            e.hitFlash = 0.2;
            particles.burst(e.x, e.y, 6, '#c084fc', 140, 3, 0.3, 0);
          }
        }
      }
    };

    const triggerNova = () => {
      if (finished || paused || pendingUpgrades || player.novaCd > 0) return;
      player.novaCd = novaCooldownBase;
      player.novaRing = 1.0;
      shakeMag = 8;
      host.audio.playParry(true);

      let reflCount = 0;
      // Reflect all enemy projectiles within novaRadius straight back at 2x speed!
      for (const b of bullets) {
        if (!b.fromPlayer && dist(b.x, b.y, player.x, player.y) <= novaRadius + 24) {
          b.fromPlayer = true;
          b.vx = -b.vx * 1.9;
          b.vy = -b.vy * 1.9;
          b.damage = 42;
          b.bouncesLeft = 2;
          b.color = '#fde047';
          b.r = 7.5;
          reflCount++;
        }
      }

      // Blast & damage nearby enemies
      for (const e of enemies) {
        const d = dist(e.x, e.y, player.x, player.y);
        if (d <= novaRadius + e.r) {
          const ang = Math.atan2(e.y - player.y, e.x - player.x);
          e.vx += Math.cos(ang) * 340;
          e.vy += Math.sin(ang) * 340;
          e.hp -= 24;
          e.hitFlash = 0.22;
        }
      }

      if (reflCount > 0) {
        reflectedOrbs += reflCount;
        score += reflCount * 60;
        particles.popText(player.x, player.y - 36, `磁暴弹反 ×${reflCount}!`, '#fde047', 16);
        host.hud.pushToast(`360° 电磁反冲波完美反弹 ${reflCount} 枚敌方激光弹！`, 'nominal', '磁暴弹反');
      }
    };

    const applyUpgrade = (choice: UpgradeChoice) => {
      pendingUpgrades = null;
      upgradeLevel++;
      if (choice.id === 'multishot') multiShot = Math.min(5, multiShot + 1);
      else if (choice.id === 'ricochet') {
        maxBounces += 2;
        bounceDmgBonus += 0.45;
      } else if (choice.id === 'nova') {
        novaRadius = Math.min(260, novaRadius + 46);
        novaCooldownBase = Math.max(2.0, novaCooldownBase * 0.72);
        player.hp = Math.min(player.maxHp, player.hp + 25);
      } else if (choice.id === 'dash') {
        dashCooldownBase = Math.max(0.55, dashCooldownBase * 0.65);
        thunderDash = true;
      }
      host.audio.playSuccess();
      particles.burst(player.x, player.y, 18, choice.color, 240, 4.5, 0.55, 0);
      particles.popText(player.x, player.y - 34, `进化: ${choice.title.slice(4)}!`, choice.color, 16);
      host.hud.pushToast(`端侧 AI 热加载【${choice.title.slice(4)}】：${choice.desc}`, 'nominal', '在线进化');
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const mk = (text: string, cls: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn ${cls}`;
        b.textContent = text;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          fn();
        });
        deck.appendChild(b);
        return b;
      };
      mk('相位无敌冲刺 (Space)', '', () => triggerDash());
      mk('360° 磁暴弹反 (E)', 'is-gold', () => triggerNova());
      autoBtn = mk(autoFire ? '自动连发: 开' : '自动连发: 关', autoFire ? 'is-active' : '', () => {
        autoFire = !autoFire;
        if (autoBtn) {
          autoBtn.classList.toggle('is-active', autoFire);
          autoBtn.textContent = autoFire ? '自动连发: 开' : '自动连发: 关';
        }
      });
    };

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;

      player = {
        x: AW * 0.5,
        y: AH * 0.56,
        vx: 0,
        vy: 0,
        angle: -Math.PI * 0.5,
        hp: 100,
        maxHp: 100,
        dashTimer: 0,
        dashCd: 0,
        invulnTimer: 0.6,
        novaCd: 0,
        novaRing: 0,
        fireCd: 0,
      };

      multiShot = 1;
      maxBounces = 2;
      bounceDmgBonus = 0.35;
      novaRadius = 150;
      novaCooldownBase = 4.2;
      dashCooldownBase = 1.35;
      thunderDash = false;
      autoFire = true;

      xp = 0;
      xpToNext = 65;
      upgradeLevel = 1;
      pendingUpgrades = null;

      enemies = [];
      bullets = [];
      shards = [];
      afterimages = [];
      kills = 0;
      ricochetKills = 0;
      reflectedOrbs = 0;
      score = 0;
      shakeMag = 0;

      host.hud.setMetrics([
        { id: 'wave', label: '试炼波次 / 击破', value: `1/${cfg.waves} · 0 破`, ratio: 0, status: 'info' },
        { id: 'hp', label: '机甲能量护盾', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'xp', label: '算力进化 LV.1', value: '0%', ratio: 0, status: 'info' },
        { id: 'skills', label: '磁暴 E / 冲刺', value: '双技能就绪', ratio: 1, status: 'nominal' },
      ]);
      mountDeck();
      startWave(1);
    };

    const finishTrial = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const totalScore = Math.round(score + (won ? 600 : 120) + player.hp * 6 + ricochetKills * 45 + reflectedOrbs * 35);
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (player.hp >= 55) stars = 2;
        if (player.hp >= 75 && (ricochetKills >= 3 || reflectedOrbs >= 3)) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: totalScore,
        summary,
        metrics: [
          { label: '击破靶机 / 反弹暴击', value: `${kills} 台 · ${ricochetKills} 次反弹` },
          { label: '磁暴弹反敌弹数', value: `${reflectedOrbs} 枚` },
          { label: '最终进化等级', value: `LV.${upgradeLevel}` },
          { label: '剩余机甲护盾', value: `${Math.round(player.hp)}%` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['yq-dwa-evade'],
      });
    };

    const update = (rawDt: number) => {
      const cfg = LEVELS[levelIdx];
      // Smooth bullet-time slowmo when choosing an upgrade card!
      const dt = pendingUpgrades ? rawDt * 0.08 : rawDt;
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - rawDt * 22);
      particles.update(dt);

      // Update player timers
      player.dashCd = Math.max(0, player.dashCd - dt);
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      player.novaCd = Math.max(0, player.novaCd - dt);
      player.novaRing = Math.max(0, player.novaRing - dt * 2.8);
      player.fireCd = Math.max(0, player.fireCd - dt);

      // Player Movement
      if (player.dashTimer > 0) {
        afterimages.push({ x: player.x, y: player.y, life: 0.24 });
      } else {
        let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        const il = Math.hypot(ix, iy);
        if (il > 0) {
          ix /= il;
          iy /= il;
          player.vx = lerp(player.vx, ix * 310, clamp(dt * 12, 0, 1));
          player.vy = lerp(player.vy, iy * 310, clamp(dt * 12, 0, 1));
        } else {
          player.vx *= Math.pow(0.05, dt);
          player.vy *= Math.pow(0.05, dt);
        }
      }
      player.x = clamp(player.x + player.vx * dt, 26, AW - 26);
      player.y = clamp(player.y + player.vy * dt, 26, AH - 26);
      player.angle = Math.atan2(mouseArena.y - player.y, mouseArena.x - player.x);

      for (let i = afterimages.length - 1; i >= 0; i--) {
        afterimages[i].life -= dt;
        if (afterimages[i].life <= 0) afterimages.splice(i, 1);
      }

      // Fire ricochet discs
      if (!pendingUpgrades && (mouseDown || autoFire) && player.fireCd <= 0 && enemies.length > 0) {
        player.fireCd = 0.25;
        fireVolley();
      }

      // Wave spawning
      if (waveSpawnLeft > 0) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = Math.max(0.45, 1.15 - levelIdx * 0.16 - wave * 0.08);
          spawnWaveEnemy();
          waveSpawnLeft--;
        }
      } else if (enemies.length === 0 && !pendingUpgrades) {
        if (wave < cfg.waves) {
          startWave(wave + 1);
        } else {
          finishTrial(true, `全歼 ${cfg.waves} 波失控压测靶机！完成 ${ricochetKills} 次墙壁反弹击杀与 ${reflectedOrbs} 次磁暴弹反！`);
          return;
        }
      }

      // Update Bullets with TRUE Wall Ricochet!
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;

        // Bounce off arena walls
        let bounced = false;
        if (b.x < b.r) {
          b.x = b.r;
          b.vx = Math.abs(b.vx);
          bounced = true;
        } else if (b.x > AW - b.r) {
          b.x = AW - b.r;
          b.vx = -Math.abs(b.vx);
          bounced = true;
        }
        if (b.y < b.r) {
          b.y = b.r;
          b.vy = Math.abs(b.vy);
          bounced = true;
        } else if (b.y > AH - b.r) {
          b.y = AH - b.r;
          b.vy = -Math.abs(b.vy);
          bounced = true;
        }

        if (bounced) {
          if (b.bouncesLeft > 0) {
            b.bouncesLeft--;
            b.bouncedCount++;
            b.damage = Math.round(b.damage * (1 + bounceDmgBonus));
            b.color = '#fde047'; // turns blazing gold on ricochet crit!
            particles.burst(b.x, b.y, 4, '#fde047', 90, 2.5, 0.25, 0);
            host.audio.playHover();
          } else {
            bullets.splice(i, 1);
            continue;
          }
        }
        if (b.life <= 0) {
          bullets.splice(i, 1);
          continue;
        }

        if (b.fromPlayer) {
          // Check hits against enemies
          let consumed = false;
          for (const e of enemies) {
            if (dist(b.x, b.y, e.x, e.y) < b.r + e.r) {
              let dmg = b.damage;
              // Juggernaut front armor resists non-bounced direct hits!
              if (e.kind === 'juggernaut' && b.bouncedCount === 0) {
                const hitAng = Math.atan2(b.y - e.y, b.x - e.x);
                const diff = Math.abs(Math.atan2(Math.sin(hitAng - e.angle), Math.cos(hitAng - e.angle)));
                if (diff < 1.1) {
                  dmg = Math.round(dmg * 0.35);
                  particles.popText(e.x, e.y - 26, '正面护盾! 请打墙反弹', '#94a3b8', 11);
                }
              }
              if (b.bouncedCount > 0) {
                particles.popText(e.x, e.y - 24, `反弹暴击 -${dmg}!`, '#fde047', 13);
              }
              e.hp -= dmg;
              e.hitFlash = 0.16;
              e.vx += b.vx * 0.08;
              e.vy += b.vy * 0.08;
              particles.burst(b.x, b.y, 6, b.color, 130, 3, 0.3, 0);
              host.audio.playHit(b.bouncedCount > 0 ? 0.95 : 0.55);
              if (e.hp <= 0 && b.bouncedCount > 0) ricochetKills++;
              consumed = true;
              break;
            }
          }
          if (consumed) bullets.splice(i, 1);
        } else {
          // Enemy bullet hits player
          if (player.invulnTimer <= 0 && dist(b.x, b.y, player.x, player.y) < b.r + 16) {
            player.hp = Math.max(0, player.hp - 14);
            player.invulnTimer = 0.65;
            shakeMag = 9;
            host.audio.playHit(1.15);
            particles.burst(player.x, player.y, 12, '#fb7185', 180, 4, 0.45, 0);
            bullets.splice(i, 1);
            if (player.hp <= 0) {
              finishTrial(false, `机甲能量护盾归零！善用 Space 相位冲刺与 E 磁暴反弹敌弹轻松破局！`);
              return;
            }
          }
        }
      }

      // Update Enemies
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.hp <= 0) {
          kills++;
          score += e.kind === 'boss' ? 450 : e.kind === 'juggernaut' ? 95 : 50;
          shakeMag = Math.max(shakeMag, e.kind === 'boss' ? 12 : 4);
          host.audio.playBolt();
          particles.burst(e.x, e.y, e.kind === 'boss' ? 28 : 12, '#fb923c', 210, 4, 0.5, 0);
          // Drop Compute Shards
          const drops = e.kind === 'boss' ? 8 : e.kind === 'juggernaut' ? 3 : 1;
          for (let s = 0; s < drops; s++) {
            const a = Math.random() * Math.PI * 2;
            shards.push({ x: e.x, y: e.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, val: 22 });
          }
          enemies.splice(i, 1);
          continue;
        }

        const ang = Math.atan2(player.y - e.y, player.x - e.x);
        e.angle = ang;
        const dPlayer = dist(e.x, e.y, player.x, player.y);

        if (e.kind === 'roller') {
          e.vx = lerp(e.vx, Math.cos(ang) * 145, dt * 4);
          e.vy = lerp(e.vy, Math.sin(ang) * 145, dt * 4);
        } else if (e.kind === 'juggernaut') {
          e.vx = lerp(e.vx, Math.cos(ang) * 92, dt * 3);
          e.vy = lerp(e.vy, Math.sin(ang) * 92, dt * 3);
        } else if (e.kind === 'turret') {
          const desired = dPlayer > 260 ? 75 : dPlayer < 170 ? -65 : 0;
          e.vx = lerp(e.vx, Math.cos(ang) * desired, dt * 3);
          e.vy = lerp(e.vy, Math.sin(ang) * desired, dt * 3);
          e.shootCd -= dt;
          if (e.shootCd <= 0) {
            e.shootCd = 2.15;
            bullets.push({
              x: e.x + Math.cos(ang) * 20,
              y: e.y + Math.sin(ang) * 20,
              vx: Math.cos(ang) * 255,
              vy: Math.sin(ang) * 255,
              fromPlayer: false,
              bouncesLeft: 0,
              bouncedCount: 0,
              damage: 14,
              r: 7,
              life: 3.4,
              color: '#fb7185',
            });
          }
        } else if (e.kind === 'boss') {
          e.vx = lerp(e.vx, Math.cos(ang) * 78, dt * 2.5);
          e.vy = lerp(e.vy, Math.sin(ang) * 78, dt * 2.5);
          e.shootCd -= dt;
          if (e.shootCd <= 0) {
            e.shootCd = 1.65;
            const ringCount = 8;
            for (let k = 0; k < ringCount; k++) {
              const ba = ang + (k * Math.PI * 2) / ringCount;
              bullets.push({
                x: e.x + Math.cos(ba) * 34,
                y: e.y + Math.sin(ba) * 34,
                vx: Math.cos(ba) * 230,
                vy: Math.sin(ba) * 230,
                fromPlayer: false,
                bouncesLeft: 0,
                bouncedCount: 0,
                damage: 14,
                r: 7.5,
                life: 3.6,
                color: '#f43f5e',
              });
            }
          }
        }

        e.x = clamp(e.x + e.vx * dt, e.r + 6, AW - e.r - 6);
        e.y = clamp(e.y + e.vy * dt, e.r + 6, AH - e.r - 6);

        // Contact damage against player
        if (player.invulnTimer <= 0 && dist(e.x, e.y, player.x, player.y) < e.r + 16) {
          player.hp = Math.max(0, player.hp - 16);
          player.invulnTimer = 0.72;
          shakeMag = 9;
          host.audio.playHit(1.2);
          particles.burst(player.x, player.y, 12, '#fb7185', 180, 4, 0.45, 0);
          if (player.hp <= 0) {
            finishTrial(false, '被失控测试靶机围攻破盾！善用 Space 相位冲刺拉开身位、按 E 磁暴震飞敌群！');
            return;
          }
        }
      }

      // Collect Magnetic Compute Shards
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i];
        s.vx *= Math.pow(0.15, dt);
        s.vy *= Math.pow(0.15, dt);
        const d = dist(s.x, s.y, player.x, player.y);
        if (d < 165) {
          const ang = Math.atan2(player.y - s.y, player.x - s.x);
          s.vx += Math.cos(ang) * 760 * dt;
          s.vy += Math.sin(ang) * 760 * dt;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (d < 24) {
          xp += s.val;
          score += 20;
          host.audio.playPluck(true);
          shards.splice(i, 1);
          if (xp >= xpToNext && !pendingUpgrades) {
            xp -= xpToNext;
            xpToNext = Math.round(xpToNext * 1.38);
            // Present 3 distinct upgrades in bullet-time!
            const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5);
            pendingUpgrades = shuffled.slice(0, 3);
            host.audio.playSuccess();
            host.hud.pushToast('算力核心满载！按 1 / 2 / 3 或点击中央卡片立刻热加载具身技能进化！', 'nominal', '端侧技能进化');
          }
        }
      }

      // Update HUD telemetry
      const hpStatus: MetricStatus = player.hp < 35 ? 'critical' : player.hp < 65 ? 'caution' : 'nominal';
      host.hud.updateMetric('wave', {
        value: `${wave}/${cfg.waves} · ${kills} 破`,
        ratio: clamp((wave - 1) / cfg.waves + (waveSpawnLeft === 0 ? 0.2 : 0.08), 0, 1),
        status: 'info',
      });
      host.hud.updateMetric('hp', {
        value: `${Math.round(player.hp)}%`,
        ratio: player.hp / player.maxHp,
        status: hpStatus,
      });
      host.hud.updateMetric('xp', {
        value: `LV.${upgradeLevel} (${Math.round((xp / xpToNext) * 100)}%)`,
        ratio: clamp(xp / xpToNext, 0, 1),
        status: pendingUpgrades ? 'caution' : 'info',
      });
      host.hud.updateMetric('skills', {
        value: player.novaCd <= 0 ? '磁暴 E 就绪' : `磁暴 ${player.novaCd.toFixed(1)}s`,
        ratio: clamp(1 - player.novaCd / novaCooldownBase, 0, 1),
        status: player.novaCd <= 0 ? 'nominal' : 'caution',
      });
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      drawSceneBackdrop(ctx, 'yunqi', w, h, 0.22, 0.34);

      const { scale, ox, oy } = getArenaTransform(w, h);
      const sx = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const sy = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(ox + sx, oy + sy);
      ctx.scale(scale, scale);

      // Holographic Yunqi Town Reflective Arena Floor + Neon Ricochet Walls
      ctx.fillStyle = 'rgba(10, 15, 34, 0.90)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(0, 0, AW, AH, 16);
      ctx.fill();
      ctx.stroke();

      // Floor hex / grid lines + Yunqi center emblem
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
      ctx.lineWidth = 1.2;
      for (let x = 60; x < AW; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, AH);
        ctx.stroke();
      }
      for (let y = 60; y < AH; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(AW, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(AW * 0.5, AH * 0.5, 92, 0, Math.PI * 2);
      ctx.stroke();

      // Physics X-Ray Overlay (V): Wall Ricochet Preview Laser Line from Player!
      if (physicsOverlay) {
        const dx = Math.cos(player.angle);
        const dy = Math.sin(player.angle);
        // Raycast 1 wall bounce for juicy ricochet aiming!
        let tx = dx > 0 ? (AW - 6 - player.x) / dx : dx < 0 ? (6 - player.x) / dx : 9999;
        let ty = dy > 0 ? (AH - 6 - player.y) / dy : dy < 0 ? (6 - player.y) / dy : 9999;
        const tHit = Math.min(tx, ty);
        const hx = player.x + dx * tHit;
        const hy = player.y + dy * tHit;
        const rdx = tx < ty ? -dx : dx;
        const rdy = ty <= tx ? -dy : dy;

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.48)';
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + rdx * 220, hy + rdy * 220);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Compute Shards
      for (const s of shards) {
        drawAdditiveGlow(ctx, s.x, s.y, 14, '45, 212, 191', 0.45);
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 6);
        ctx.lineTo(s.x + 6, s.y);
        ctx.lineTo(s.x, s.y + 6);
        ctx.lineTo(s.x - 6, s.y);
        ctx.closePath();
        ctx.fill();
      }

      // Phase-Dash Holographic Afterimages
      for (const ai of afterimages) {
        ctx.globalAlpha = clamp(ai.life / 0.24, 0, 1) * 0.45;
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath();
        ctx.arc(ai.x, ai.y, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 360° EMP Repulsor Nova Expanding Wave
      if (player.novaRing > 0) {
        const r = lerp(novaRadius + 22, 24, player.novaRing);
        ctx.strokeStyle = '#2dd4bf';
        ctx.globalAlpha = player.novaRing;
        ctx.lineWidth = 6 * player.novaRing;
        ctx.beginPath();
        ctx.arc(player.x, player.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Enemies
      for (const e of enemies) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);

        const col =
          e.hitFlash > 0
            ? '#ffffff'
            : e.kind === 'boss'
            ? '#f43f5e'
            : e.kind === 'juggernaut'
            ? '#c084fc'
            : e.kind === 'turret'
            ? '#f59e0b'
            : '#fb7185';

        if (e.kind === 'juggernaut') {
          ctx.fillStyle = '#1f1235';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(-e.r, -e.r * 0.85, e.r * 2, e.r * 1.7, 8);
          ctx.fill();
          ctx.stroke();
          // Heavy golden frontal shield arc (shows players to bank-shot behind it!)
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(4, 0, e.r + 3, -1.05, 1.05);
          ctx.stroke();
        } else if (e.kind === 'boss') {
          drawAdditiveGlow(ctx, 0, 0, 56, '244, 63, 94', 0.42);
          ctx.fillStyle = '#290c1b';
          ctx.strokeStyle = col;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = Math.cos(a) * e.r;
            const py = Math.sin(a) * e.r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === 'turret') {
          ctx.fillStyle = '#261a08';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(e.r, 0);
          ctx.lineTo(-e.r * 0.85, -e.r * 0.85);
          ctx.lineTo(-e.r * 0.85, e.r * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#2d0c16';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.fillRect(4, -3, e.r - 4, 6);
        }

        ctx.restore();

        // Crisp mini HP bar above damaged enemy
        if (e.hp < e.maxHp || e.kind === 'boss') {
          const bw = e.kind === 'boss' ? 84 : 34;
          ctx.fillStyle = 'rgba(5, 11, 22, 0.85)';
          ctx.fillRect(e.x - bw * 0.5, e.y - e.r - 12, bw, 5);
          ctx.fillStyle = e.kind === 'boss' ? '#fb7185' : '#fbbf24';
          ctx.fillRect(e.x - bw * 0.5, e.y - e.r - 12, bw * clamp(e.hp / e.maxHp, 0, 1), 5);
        }
      }

      // Draw Player Humanoid Prototype (Top-Down Sleek Mecha)
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);
      if (player.invulnTimer > 0 && Math.floor(simTime * 18) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }
      // Shoulders + Arm Pulse Emitter
      ctx.fillStyle = '#e2ecf8';
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-12, -16, 22, 32, 9);
      ctx.fill();
      ctx.stroke();
      // Right plasma disc emitter arm
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(6, 5, 17, 6);
      // Obsidian head dome
      ctx.fillStyle = '#091426';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      if (physicsOverlay) {
        drawVectorArrow(ctx, player.x, player.y, player.x + player.vx * 0.2, player.y + player.vy * 0.2, '#2dd4bf', 'DWA', 1.8);
      }

      // Projectiles
      for (const b of bullets) {
        drawAdditiveGlow(ctx, b.x, b.y, b.r * 2.5, b.fromPlayer ? (b.bouncedCount > 0 ? '253,224,71' : '56,189,248') : '251,113,133', 0.55);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      particles.draw(ctx);

      // In-Arena Live Roguelite 3-Card Upgrade Picker Overlay!
      if (pendingUpgrades) {
        ctx.fillStyle = 'rgba(5, 10, 24, 0.78)';
        ctx.fillRect(0, 0, AW, AH);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 22px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ 算力满载 · 按 1 / 2 / 3 或点击选择进化模组 ⚡', AW * 0.5, 130);

        pendingUpgrades.forEach((up, idx) => {
          const cw = 250;
          const ch = 165;
          const cx = AW * 0.5 + (idx - 1) * 276;
          const cy = AH * 0.54;
          ctx.fillStyle = 'rgba(13, 24, 48, 0.96)';
          ctx.strokeStyle = up.color;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.roundRect(cx - cw * 0.5, cy - ch * 0.5, cw, ch, 16);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = up.color;
          ctx.font = '800 16px "Microsoft YaHei UI", sans-serif';
          ctx.fillText(`[${idx + 1}] ${up.title.slice(4)}`, cx, cy - 28);

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 13px "Microsoft YaHei UI", sans-serif';
          ctx.fillText(up.desc.slice(0, 15), cx, cy + 8);
          ctx.fillText(up.desc.slice(15), cx, cy + 30);

          ctx.fillStyle = '#99f6e4';
          ctx.font = '700 12px "Cascadia Mono", monospace';
          ctx.fillText(`点击或按数字键 ${idx + 1}`, cx, cy + 62);
        });
      }

      ctx.restore();
    };

    const toArena = (e: PointerEvent) => {
      const rect = canvasHandle.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width: w, height: h } = canvasHandle.getSize();
      const { scale, ox, oy } = getArenaTransform(w, h);
      return { x: (mx - ox) / scale, y: (my - oy) / scale };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!paused && !finished) mouseArena = toArena(e);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused || finished) return;
      const pt = toArena(e);
      mouseArena = pt;

      if (pendingUpgrades) {
        // Hit-test the 3 upgrade cards
        for (let idx = 0; idx < pendingUpgrades.length; idx++) {
          const cx = AW * 0.5 + (idx - 1) * 276;
          const cy = AH * 0.54;
          if (Math.abs(pt.x - cx) <= 128 && Math.abs(pt.y - cy) <= 86) {
            applyUpgrade(pendingUpgrades[idx]);
            return;
          }
        }
        return;
      }

      if (e.button === 0) mouseDown = true;
      else if (e.button === 2) triggerNova();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 0) mouseDown = false;
    };

    const onContext = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused) return;
      if (pendingUpgrades) {
        if (e.key === '1' && pendingUpgrades[0]) applyUpgrade(pendingUpgrades[0]);
        else if (e.key === '2' && pendingUpgrades[1]) applyUpgrade(pendingUpgrades[1]);
        else if (e.key === '3' && pendingUpgrades[2]) applyUpgrade(pendingUpgrades[2]);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') keys.down = true;
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
      if ((e.code === 'Space' || e.key === 'Shift') && !e.repeat) {
        e.preventDefault();
        triggerDash();
      } else if (k === 'e' && !e.repeat) {
        e.preventDefault();
        triggerNova();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') keys.down = false;
      if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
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
