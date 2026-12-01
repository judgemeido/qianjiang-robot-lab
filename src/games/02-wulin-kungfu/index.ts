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
import { drawAdditiveGlow } from '../../core/materials';
import { getTargetFrameIntervalMs, reportRenderCostMs } from '../../core/perf-profile';
import { drawHumanoidSide } from '../../core/robot-models';

type AttackHeight = 'high' | 'mid' | 'low';

interface OpponentConfig {
  name: string;
  subtitle: string;
  objective: string;
  codexId: string;
  enemyHp: number;
  windupSec: number;
  parryWindow: number;
  chainChance: number;
  attackInterval: number;
  accent: string;
}

const LEVELS: OpponentConfig[] = [
  {
    name: '岳王庙晨练·招式初探',
    subtitle: '教学 · 三路弹反与快拳连击',
    objective: '看清红(上段W)/黄(中段S)/青(下段Space)来招信号精准弹反，破防后按 J/K/L 击败切磋对手！',
    codexId: 'wl-wbc-balance',
    enemyHp: 110,
    windupSec: 0.78,
    parryWindow: 0.34,
    chainChance: 0.25,
    attackInterval: 1.45,
    accent: '#fb7185',
  },
  {
    name: '断桥擂台·高速截拳交锋',
    subtitle: '标准 · 连环变招与散热控温',
    objective: '应对更快节奏的二段变招，通过连续精准弹反快速为关节电机降温，打出回旋踢与太极崩劲！',
    codexId: 'wl-retargeting',
    enemyHp: 150,
    windupSec: 0.62,
    parryWindow: 0.28,
    chainChance: 0.5,
    attackInterval: 1.15,
    accent: '#f59e0b',
  },
  {
    name: '雷峰夕照·宗师全自主对弈',
    subtitle: '硬核 · 三连高频攻防与峰值力控',
    objective: '迎战全自主宗师级人形 AI，在 100°C 关节热极限内精准弹反高频三连击并终结对手！',
    codexId: 'wl-thermal-torque',
    enemyHp: 195,
    windupSec: 0.5,
    parryWindow: 0.24,
    chainChance: 0.72,
    attackInterval: 0.92,
    accent: '#c084fc',
  },
];

const SCIENCE_MAP: Record<string, ScienceComparison> = {
  'wl-wbc-balance': {
    title: '全身动力学控制 WBC 与质心角动量守恒',
    gameAction: '你在弹反上/中/下三路攻击时，机器人瞬时调整躯干倾角与足底反力，稳稳化解对手冲量而不倒。',
    realRobotFact: '全尺寸人形机器人使用 500–1000 Hz 二次规划(QP)全身控制器，把双手格挡外力与双脚支反力联合求解，维持动量守恒。',
    realData: 'WBC 求解周期 1–2 ms ｜ 30+ 自由度实时力矩分配',
    codexId: 'wl-wbc-balance',
  },
  'wl-retargeting': {
    title: 'Sim-to-Real 人类武术动作重定向',
    gameAction: '破防瞬间你流畅衔接直拳、回旋高踢与太极卸力崩劲，实现了高动态武术连招。',
    realRobotFact: '杭州具身团队通过人类动捕骨骼重定向 + 强化学习奖励整形，让真机在严格关节扭矩约束下复现武术回旋踢与太极云手。',
    realData: '动捕映射误差 < 2.5° ｜ 支持 180° 腾空回旋动作',
    codexId: 'wl-retargeting',
  },
  'wl-thermal-torque': {
    title: '高爆发关节电机温升包线与热保护',
    gameAction: '你克制了盲目狂按重击的冲动，借助精准弹反零温升特性让定子绕组迅速散热并打出致命反击。',
    realRobotFact: '高爆发武术出拳需要数倍额定电流，铜损 I²R 使电机温升极快；现代关节控制器内置实时热模型，在过温前平滑限流。',
    realData: '绕组安全上限 95–105 °C ｜ 峰值扭矩持续时间 2–5 s',
    codexId: 'wl-thermal-torque',
  },
};

export const wulinKungfuMeta: GameMeta = {
  id: 'wulin-kungfu',
  number: '02',
  shortTitle: '西湖武韵',
  title: '西湖武韵 · 人形功夫对弈',
  enTitle: 'WEST LAKE KUNG FU',
  landmark: '西湖断桥 · 雷峰塔水上武台',
  robotType: '全尺寸人形机器人',
  genre: '1v1 动作格斗 / 弹反连招',
  tagline: '在西湖断桥全息水上武台展开 1v1 人形机器人功夫切磋！识破三路起手招式精准弹反，引爆顿帧连招与太极卸力！',
  accent: '#f59e0b',
  controlsHint: '弹反防御：W 上段格挡(红) ｜ S 中段太极卸力(黄) ｜ Space 下段跃避(青) ｜ 反击连招：J 快拳 ｜ K 回旋踢 ｜ L 太极崩劲',
  briefingSteps: [
    {
      title: '识破三路红黄青起手',
      desc: '对手出招前会亮起明确色弧：红(上段)按 W 弹反，黄(中段)按 S 太极卸力，青(下段扫腿)按 Space 腾空跃避！',
    },
    {
      title: '精准弹反触发破防顿帧',
      desc: '在来招逼近瞬间按下对应防御即可触发“完美弹反”！瞬间冻结画面、冷却关节温度并令对手硬直破防！',
    },
    {
      title: '控温衔接三段功夫连招',
      desc: '破防后迅速按 J(咏春快拳) / K(回旋高踢) / L(太极崩劲) 打出爆炸伤害，注意别让电机温度突破 100°C！',
    },
  ],
  levels: LEVELS.map((l, idx) => ({
    index: idx,
    name: l.name,
    subtitle: l.subtitle,
    objective: l.objective,
  })),
  codexIds: ['wl-wbc-balance', 'wl-retargeting', 'wl-thermal-torque'],
};

const HEIGHT_META: Record<AttackHeight, { color: string; rgb: string; key: string; label: string }> = {
  high: { color: '#fb7185', rgb: '251, 113, 133', key: 'W', label: '上段劈掌 · 按 W 弹反' },
  mid: { color: '#fbbf24', rgb: '251, 191, 36', key: 'S', label: '中段崩拳 · 按 S 卸力' },
  low: { color: '#38bdf8', rgb: '56, 189, 248', key: 'Space', label: '下段扫腿 · 按 Space 跃避' },
};

export const wulinKungfuGame: GameModule = {
  meta: wulinKungfuMeta,
  mount(canvasHost: HTMLElement, host: GameHostAPI): GameInstance {
    const canvasHandle = setupHiDPICanvas(canvasHost);
    const particles = new ParticleSystem();

    let levelIdx = host.getLevel();
    let paused = false;
    let physicsOverlay = true;
    let rafId = 0;
    let finished = false;
    let simTime = 0;

    // Player & Enemy combat states
    let playerHp = 100;
    let enemyHp = 110;
    let enemyMaxHp = 110;
    let motorTemp = 34; // 32..100 °C
    let overheatedTimer = 0;
    let hitStopTimer = 0;
    let shakeMag = 0;

    let playerAction: 'idle' | 'parry-high' | 'parry-mid' | 'vault-low' | 'jab' | 'kick' | 'taiji' | 'hurt' = 'idle';
    let playerActionTimer = 0;
    let parryFlashTimer = 0;
    let playerOffsetX = 0;

    let enemyState: 'idle' | 'windup' | 'strike' | 'stagger' | 'recover' = 'idle';
    let enemyStateTimer = 1.0;
    let enemyAttack: AttackHeight = 'mid';
    let enemyChainLeft = 0;
    let enemyOffsetX = 0;
    let strikeResolved = false;

    let parryCount = 0;
    let combo = 0;
    let maxCombo = 0;
    let hitsTaken = 0;

    const resetLevel = (idx: number) => {
      levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const cfg = LEVELS[levelIdx];
      particles.clear();
      finished = false;
      simTime = 0;

      playerHp = 100;
      enemyHp = cfg.enemyHp;
      enemyMaxHp = cfg.enemyHp;
      motorTemp = 34;
      overheatedTimer = 0;
      hitStopTimer = 0;
      shakeMag = 0;

      playerAction = 'idle';
      playerActionTimer = 0;
      parryFlashTimer = 0;
      playerOffsetX = 0;

      enemyState = 'idle';
      enemyStateTimer = 1.1;
      enemyAttack = 'high';
      enemyChainLeft = 0;
      enemyOffsetX = 0;
      strikeResolved = false;

      parryCount = 0;
      combo = 0;
      maxCombo = 0;
      hitsTaken = 0;

      host.hud.setMetrics([
        { id: 'enemy', label: '对手战力 HP', value: `${enemyHp} / ${enemyMaxHp}`, ratio: 1, status: 'caution' },
        { id: 'player', label: '我方机体完整', value: '100%', ratio: 1, status: 'nominal' },
        { id: 'temp', label: '关节电机温度', value: '34 °C', ratio: 0.1, status: 'nominal' },
        { id: 'parry', label: '精准弹反 / 连击', value: '0 次 · 0x', ratio: 0, status: 'info' },
      ]);

      mountDeck();
      host.hud.pushToast(`已登台 ${cfg.name}：盯紧红/黄/青色弧，精准弹反后再衔接 J/K/L 破防连招！`, 'info', '比武开始');
    };

    const finishMatch = (won: boolean, summary: string) => {
      if (finished) return;
      finished = true;
      const cfg = LEVELS[levelIdx];
      const score = Math.round(
        (won ? 700 : 180) +
          parryCount * 95 +
          maxCombo * 45 +
          playerHp * 5 -
          hitsTaken * 30
      );
      let stars: 0 | 1 | 2 | 3 = 0;
      if (won) {
        stars = 1;
        if (playerHp >= 65 && parryCount >= 3) stars = 2;
        if (playerHp >= 80 && parryCount >= 5 && maxCombo >= 4) stars = 3;
      }

      host.completeLevel({
        levelIndex: levelIdx,
        won,
        stars,
        score: Math.max(0, score),
        summary,
        metrics: [
          { label: '我方剩余机体', value: `${Math.round(playerHp)}%` },
          { label: '完美弹反次数', value: `${parryCount} 次` },
          { label: '最高武韵连击', value: `${maxCombo}x` },
          { label: '对局耗时', value: `${simTime.toFixed(1)} s` },
        ],
        scienceCard: SCIENCE_MAP[cfg.codexId] ?? SCIENCE_MAP['wl-wbc-balance'],
      });
    };

    const doDefense = (height: AttackHeight) => {
      if (finished || paused || hitStopTimer > 0) return;
      const cfg = LEVELS[levelIdx];
      playerAction = height === 'high' ? 'parry-high' : height === 'mid' ? 'parry-mid' : 'vault-low';
      playerActionTimer = 0.3;

      const inWindow =
        (enemyState === 'windup' && enemyStateTimer <= cfg.parryWindow) ||
        (enemyState === 'strike' && !strikeResolved && enemyStateTimer > 0.05);

      if (inWindow && enemyAttack === height) {
        // PERFECT PARRY / VAULT!
        strikeResolved = true;
        parryCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        parryFlashTimer = 0.36;
        hitStopTimer = 0.085;
        shakeMag = 9;
        motorTemp = Math.max(32, motorTemp - 18);
        overheatedTimer = 0;
        enemyOffsetX = 36;

        host.audio.playParry(true);
        const { width: w, height: h } = canvasHandle.getSize();
        const midX = w * 0.5;
        const midY = h * 0.54;
        particles.burst(midX, midY, 18, '#2dd4bf', 240, 4.5, 0.55, 80);
        particles.spawn({ x: midX, y: midY, vx: 0, vy: 0, life: 0.34, size: 32, color: '#fbbf24', kind: 'ring' });

        if (enemyChainLeft > 0) {
          enemyChainLeft--;
          enemyState = 'windup';
          enemyStateTimer = cfg.windupSec * 0.85;
          const pool: AttackHeight[] = ['high', 'mid', 'low'];
          enemyAttack = pool[Math.floor(Math.random() * pool.length)];
          strikeResolved = false;
          particles.popText(midX, midY - 68, '连续弹反! 注意变招!', '#fde68a', 17);
          host.hud.pushToast('连续化解对手第一式！保持专注迎击后续变招！', 'nominal', '连环弹反');
        } else {
          enemyState = 'stagger';
          enemyStateTimer = 1.95;
          particles.popText(midX, midY - 68, `完美弹反 · 破防 (${combo}x)`, '#2dd4bf', 18);
          host.hud.pushToast('完美弹反震退对手并冷却电机 18°C！立即按 J / K / L 爆发连招！', 'nominal', 'WBC 卸力破防');
        }
      } else {
        host.audio.playServo(0.95);
      }
    };

    const doAttack = (kind: 'jab' | 'kick' | 'taiji') => {
      if (finished || paused || hitStopTimer > 0) return;
      if (overheatedTimer > 0) {
        host.audio.playWarning();
        host.hud.pushToast('关节绕组过热限流中！请短暂散热或通过弹反迅速降温！', 'critical', '热保护触发');
        return;
      }
      if (playerActionTimer > 0.14) return;

      const heatCost = kind === 'jab' ? 8 : kind === 'kick' ? 15 : 22;
      const baseDmg = kind === 'jab' ? 11 : kind === 'kick' ? 19 : 28;
      const isStaggered = enemyState === 'stagger';
      const dmg = Math.round(baseDmg * (isStaggered ? 1.45 : enemyState === 'idle' ? 0.72 : 0.45));

      playerAction = kind;
      playerActionTimer = kind === 'jab' ? 0.24 : kind === 'kick' ? 0.36 : 0.44;
      playerOffsetX = kind === 'taiji' ? 42 : 28;
      motorTemp = clamp(motorTemp + heatCost, 32, 100);
      if (motorTemp >= 98) {
        overheatedTimer = 1.6;
        host.audio.playCritical();
        host.hud.pushToast('连续重击触发定子过温保护 (100°C)！停手冷却 1.6 秒！', 'critical', '电机过热');
      }

      enemyHp = Math.max(0, enemyHp - dmg);
      enemyOffsetX = isStaggered ? 34 : 14;
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      shakeMag = kind === 'taiji' ? 10 : kind === 'kick' ? 6 : 3.5;
      if (isStaggered && kind !== 'jab') hitStopTimer = 0.055;

      host.audio.playHit(kind === 'taiji' ? 1.35 : kind === 'kick' ? 1.0 : 0.7);
      const { width: w, height: h } = canvasHandle.getSize();
      const hitX = w * 0.56;
      const hitY = h * (kind === 'kick' ? 0.48 : 0.55);
      const color = kind === 'taiji' ? '#fbbf24' : kind === 'kick' ? '#38bdf8' : '#2dd4bf';
      particles.burst(hitX, hitY, kind === 'taiji' ? 18 : 10, color, 200, 4, 0.48, 90);
      const label =
        kind === 'jab'
          ? `咏春直拳 -${dmg}`
          : kind === 'kick'
          ? `回旋高踢 -${dmg}`
          : `太极崩劲 -${dmg}!`;
      particles.popText(hitX, hitY - 46, isStaggered ? `${label} 破防暴击` : label, color, isStaggered ? 17 : 14);

      if (enemyHp <= 0) {
        finishMatch(true, `以精湛的西湖武韵弹反与全身动力学连招击败对手！完美弹反 ${parryCount} 次。`);
      }
    };

    const mountDeck = () => {
      host.hud.clearTactileDeck();
      const deck = host.hud.getTactileDeck();
      const add = (label: string, cls: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `deck-ctrl-btn ${cls}`;
        b.textContent = label;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          fn();
        });
        deck.appendChild(b);
      };
      add('上弹反 W', 'is-danger', () => doDefense('high'));
      add('太极卸力 S', 'is-gold', () => doDefense('mid'));
      add('跃避下扫 Space', '', () => doDefense('low'));
      add('快拳 J', '', () => doAttack('jab'));
      add('回旋踢 K', '', () => doAttack('kick'));
      add('太极崩劲 L', 'is-gold', () => doAttack('taiji'));
    };

    const update = (dt: number) => {
      const cfg = LEVELS[levelIdx];
      simTime += dt;
      shakeMag = Math.max(0, shakeMag - dt * 24);
      particles.update(dt);

      if (hitStopTimer > 0) {
        hitStopTimer = Math.max(0, hitStopTimer - dt);
        return;
      }

      // Passive motor cooling
      const coolRate = overheatedTimer > 0 ? 22 : 10.5;
      motorTemp = Math.max(32, motorTemp - coolRate * dt);
      overheatedTimer = Math.max(0, overheatedTimer - dt);
      parryFlashTimer = Math.max(0, parryFlashTimer - dt);

      playerOffsetX = lerp(playerOffsetX, 0, dt * 10);
      enemyOffsetX = lerp(enemyOffsetX, 0, dt * 9);

      if (playerActionTimer > 0) {
        playerActionTimer -= dt;
        if (playerActionTimer <= 0) playerAction = 'idle';
      }

      // Opponent AI State Machine
      enemyStateTimer -= dt;
      if (enemyState === 'idle' && enemyStateTimer <= 0) {
        const pool: AttackHeight[] = ['high', 'mid', 'low'];
        enemyAttack = pool[Math.floor(Math.random() * pool.length)];
        enemyChainLeft = Math.random() < cfg.chainChance ? (levelIdx === 2 && Math.random() < 0.45 ? 2 : 1) : 0;
        enemyState = 'windup';
        enemyStateTimer = cfg.windupSec;
        strikeResolved = false;
        host.audio.playServo(1.1);
      } else if (enemyState === 'windup' && enemyStateTimer <= 0) {
        enemyState = 'strike';
        enemyStateTimer = 0.24;
        enemyOffsetX = -46;
      } else if (enemyState === 'strike') {
        if (!strikeResolved && enemyStateTimer <= 0.16) {
          // Check if player currently matches defense pose
          const matched =
            (enemyAttack === 'high' && playerAction === 'parry-high') ||
            (enemyAttack === 'mid' && playerAction === 'parry-mid') ||
            (enemyAttack === 'low' && playerAction === 'vault-low');

          strikeResolved = true;
          if (matched) {
            // Late block -> reduced chip
            parryCount++;
            host.audio.playParry(false);
            particles.popText(canvasHandle.getSize().width * 0.46, canvasHandle.getSize().height * 0.48, '格挡化解', '#99f6e4', 14);
          } else {
            // Player got hit!
            const dmg = levelIdx === 0 ? 15 : levelIdx === 1 ? 18 : 22;
            playerHp = Math.max(0, playerHp - dmg);
            hitsTaken++;
            combo = 0;
            playerAction = 'hurt';
            playerActionTimer = 0.34;
            playerOffsetX = -32;
            shakeMag = 11;
            host.audio.playHit(1.2);
            const { width: w, height: h } = canvasHandle.getSize();
            particles.burst(w * 0.42, h * 0.56, 14, '#fb7185', 180, 4.5, 0.5, 160);
            particles.popText(w * 0.42, h * 0.46, `受击 -${dmg}%`, '#fb7185', 16);
            host.hud.pushToast(`未化解 ${HEIGHT_META[enemyAttack].label}！看清颜色弧线提前弹反！`, 'critical', '姿态受创');
            if (playerHp <= 0) {
              finishMatch(false, '机体平衡耗尽倒地！记住红按 W、黄按 S、青按 Space 精准弹反即可轻松破防。');
              return;
            }
          }
        }
        if (enemyStateTimer <= 0) {
          enemyState = 'recover';
          enemyStateTimer = cfg.attackInterval * 0.55;
        }
      } else if ((enemyState === 'stagger' || enemyState === 'recover') && enemyStateTimer <= 0) {
        enemyState = 'idle';
        enemyStateTimer = cfg.attackInterval * (0.65 + Math.random() * 0.4);
      }

      // Update HUD telemetry
      const tempStatus: MetricStatus = motorTemp >= 85 ? 'critical' : motorTemp >= 68 ? 'caution' : 'nominal';
      host.hud.updateMetric('enemy', {
        value: `${enemyHp} / ${enemyMaxHp}`,
        ratio: enemyHp / enemyMaxHp,
        status: enemyState === 'stagger' ? 'nominal' : 'caution',
      });
      host.hud.updateMetric('player', {
        value: `${Math.round(playerHp)}%`,
        ratio: playerHp / 100,
        status: playerHp < 35 ? 'critical' : playerHp < 65 ? 'caution' : 'nominal',
      });
      host.hud.updateMetric('temp', {
        value: `${Math.round(motorTemp)} °C${overheatedTimer > 0 ? ' 过热' : ''}`,
        ratio: clamp((motorTemp - 30) / 70, 0, 1),
        status: tempStatus,
      });
      host.hud.updateMetric('parry', {
        value: `${parryCount} 次 · ${combo}x`,
        ratio: clamp(combo / 10, 0, 1),
        status: combo >= 4 ? 'nominal' : 'info',
      });
    };

    const draw = () => {
      const { width: w, height: h } = canvasHandle.getSize();
      const ctx = canvasHandle.ctx;
      const cfg = LEVELS[levelIdx];

      drawSceneBackdrop(ctx, 'westlake', w, h, 0.30, 0.38);

      const sx = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
      const sy = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(sx, sy);

      const stageY = h * 0.72;
      const cx = w * 0.5;

      // Song-Dynasty Holographic Floating West Lake Arena Deck
      const stageGrad = ctx.createRadialGradient(cx, stageY, 30, cx, stageY, w * 0.34);
      stageGrad.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
      stageGrad.addColorStop(0.7, 'rgba(13, 30, 50, 0.85)');
      stageGrad.addColorStop(1, 'rgba(6, 15, 28, 0.12)');
      ctx.fillStyle = stageGrad;
      ctx.beginPath();
      ctx.ellipse(cx, stageY + 6, w * 0.34, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Taiji / Song-celadon concentric stage lines
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, stageY + 6, w * 0.31, 40, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, stageY + 6, w * 0.18, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      const scale = clamp(Math.min(w / 900, h / 560), 0.95, 1.45);
      const pX = cx - 96 * scale + playerOffsetX;
      const eX = cx + 96 * scale + enemyOffsetX;

      // Compute expressive IK poses for Player Humanoid
      let pLean = 0.08;
      let pCrouch = 0.08;
      let pVaultY = 0;
      let pFrontHand = { x: 26, y: -76 };
      let pBackHand = { x: -8, y: -72 };
      let pFrontFoot = { x: 18, y: 0 };
      let pBackFoot = { x: -18, y: 0 };

      if (playerAction === 'parry-high') {
        pLean = -0.14;
        pFrontHand = { x: 30, y: -116 };
        pBackHand = { x: 16, y: -102 };
      } else if (playerAction === 'parry-mid') {
        pCrouch = 0.24;
        pFrontHand = { x: 34, y: -74 };
        pBackHand = { x: 18, y: -64 };
      } else if (playerAction === 'vault-low') {
        pVaultY = -48 * scale;
        pCrouch = 0.35;
        pFrontFoot = { x: 14, y: -22 };
        pBackFoot = { x: -16, y: -18 };
      } else if (playerAction === 'jab') {
        pLean = 0.22;
        pFrontHand = { x: 54, y: -84 };
      } else if (playerAction === 'kick') {
        pLean = -0.26;
        pFrontFoot = { x: 54, y: -68 };
        pFrontHand = { x: -12, y: -72 };
      } else if (playerAction === 'taiji') {
        pLean = 0.28;
        pCrouch = 0.28;
        pFrontHand = { x: 56, y: -74 };
        pBackHand = { x: 44, y: -64 };
      } else if (playerAction === 'hurt') {
        pLean = -0.34;
        pFrontHand = { x: 8, y: -96 };
      } else {
        // Subtle martial breathing rhythm
        const b = Math.sin(simTime * 4.5);
        pCrouch = 0.08 + b * 0.04;
        pFrontHand = { x: 26 + b * 3, y: -76 - b * 3 };
      }

      // Compute expressive IK poses for Opponent Master Humanoid
      let eLean = 0.08;
      let eCrouch = 0.1;
      let eFrontHand = { x: 24, y: -76 };
      let eBackHand = { x: -8, y: -72 };
      let eFrontFoot = { x: 18, y: 0 };
      let eBackFoot = { x: -18, y: 0 };
      let eWeaponGlow: string | undefined;

      if (enemyState === 'windup') {
        const hm = HEIGHT_META[enemyAttack];
        eWeaponGlow = hm.color;
        if (enemyAttack === 'high') {
          eLean = -0.22;
          eFrontHand = { x: -8, y: -124 };
        } else if (enemyAttack === 'mid') {
          eCrouch = 0.3;
          eLean = -0.1;
          eFrontHand = { x: -18, y: -74 };
        } else {
          eCrouch = 0.52;
          eFrontFoot = { x: -16, y: -12 };
        }
      } else if (enemyState === 'strike') {
        const hm = HEIGHT_META[enemyAttack];
        eWeaponGlow = hm.color;
        if (enemyAttack === 'high') {
          eLean = 0.28;
          eFrontHand = { x: 54, y: -102 };
        } else if (enemyAttack === 'mid') {
          eLean = 0.3;
          eFrontHand = { x: 58, y: -74 };
        } else {
          eCrouch = 0.56;
          eLean = -0.22;
          eFrontFoot = { x: 58, y: -8 };
        }
      } else if (enemyState === 'stagger') {
        eLean = -0.34 + Math.sin(simTime * 20) * 0.08;
        eFrontHand = { x: 4, y: -92 };
        eBackHand = { x: -18, y: -88 };
      }

      // Draw Player Humanoid (Pearl-White & Jade)
      drawHumanoidSide(ctx, {
        x: pX,
        y: stageY + pVaultY,
        scale: scale * 1.18,
        facing: 1,
        torsoLean: pLean,
        crouch: pCrouch,
        frontHand: pFrontHand,
        backHand: pBackHand,
        frontFoot: pFrontFoot,
        backFoot: pBackFoot,
        accent: '#2dd4bf',
        armorPrimary: '#e8f4f8',
        armorDark: '#132436',
        isParryFlash: parryFlashTimer > 0,
        isOverheated: overheatedTimer > 0,
      });

      // Draw Opponent Humanoid (Obsidian & Level Accent)
      drawHumanoidSide(ctx, {
        x: eX,
        y: stageY,
        scale: scale * 1.18,
        facing: -1,
        torsoLean: eLean,
        crouch: eCrouch,
        frontHand: eFrontHand,
        backHand: eBackHand,
        frontFoot: eFrontFoot,
        backFoot: eBackFoot,
        accent: cfg.accent,
        armorPrimary: '#475569',
        armorDark: '#0f172a',
        weaponGlow: eWeaponGlow,
      });

      // Telegraph Cue Banner & Parry Timing Ring (Crystal-Clear Visual Feedback!)
      if (enemyState === 'windup') {
        const hm = HEIGHT_META[enemyAttack];
        const progress = clamp(1 - enemyStateTimer / cfg.windupSec, 0, 1);
        const inParry = enemyStateTimer <= cfg.parryWindow;
        const ringY =
          enemyAttack === 'high'
            ? stageY - 122 * scale
            : enemyAttack === 'mid'
            ? stageY - 78 * scale
            : stageY - 22 * scale;
        const ringX = cx + 10 * scale;

        // Shrinking timing ring — press when ring glows white-gold inside inner ring!
        const outerR = lerp(58, 18, progress);
        drawAdditiveGlow(ctx, ringX, ringY, inParry ? 42 : 24, hm.rgb, inParry ? 0.6 : 0.3);
        ctx.strokeStyle = inParry ? '#ffffff' : hm.color;
        ctx.lineWidth = inParry ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(ringX, ringY, outerR, 0, Math.PI * 2);
        ctx.stroke();

        // Inner sweet-spot target ring
        ctx.strokeStyle = hm.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(ringX, ringY, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Big crisp key prompt inside/above ring
        ctx.fillStyle = 'rgba(5, 13, 24, 0.88)';
        ctx.beginPath();
        ctx.roundRect(ringX - 88, ringY - 56, 176, 26, 13);
        ctx.fill();
        ctx.strokeStyle = inParry ? '#fde047' : hm.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = inParry ? '#fde047' : '#ffffff';
        ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(inParry ? `⚡ 立刻按 ${hm.key} 弹反!` : hm.label, ringX, ringY - 38);
      } else if (enemyState === 'stagger') {
        // Stagger punish banner
        const bx = eX;
        const by = stageY - 148 * scale;
        ctx.fillStyle = 'rgba(13, 46, 44, 0.92)';
        ctx.beginPath();
        ctx.roundRect(bx - 92, by - 16, 184, 28, 14);
        ctx.fill();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#99f6e4';
        ctx.font = '800 13px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`破防硬直! 狂按 J / K / L`, bx, by + 3);
      }

      // Physics X-Ray Overlay (V): WBC CoM plumb lines & torque vectors
      if (physicsOverlay) {
        const drawCoM = (rx: number, ry: number, label: string, col: string) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(rx, ry - 68 * scale);
          ctx.lineTo(rx, ry);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(rx, ry - 68 * scale, 5, 0, Math.PI * 2);
          ctx.fill();
          drawVectorArrow(ctx, rx, ry, rx, ry - 36, '#fbbf24', label, 1.8);
        };
        drawCoM(pX, stageY + pVaultY, 'WBC GRF', '#2dd4bf');
        drawCoM(eX, stageY, enemyState === 'stagger' ? '失衡!' : 'CoM', cfg.accent);
      }

      particles.draw(ctx);
      ctx.restore();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (host.isPaused() || paused || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        doDefense('high');
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        doDefense('mid');
      } else if (e.code === 'Space') {
        e.preventDefault();
        doDefense('low');
      } else if (k === 'j') {
        e.preventDefault();
        doAttack('jab');
      } else if (k === 'k') {
        e.preventDefault();
        doAttack('kick');
      } else if (k === 'l') {
        e.preventDefault();
        doAttack('taiji');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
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
