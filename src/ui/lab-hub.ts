import { drawSceneBackdrop, setupHiDPICanvas } from '../core/canvas-utils';
import { CODEX_ENTRIES } from '../core/codex-data';
import type { AudioAPI, GameId, GameMeta } from '../core/game-interface';
import { drawAdditiveGlow, drawHeroDuoPortrait } from '../core/materials';
import { getTargetFrameIntervalMs, isLowPerf } from '../core/perf-profile';
import { drawHumanoidSide, drawQuadrupedSide } from '../core/robot-models';
import type { SaveStore } from '../core/save-store';
import { GAME_ICONS, UI_ICONS } from './icons';

interface HubCallout {
  mx: number;
  my: number;
  cx: number;
  cy: number;
}

const ROBOT_CALLOUTS: Record<GameId, HubCallout> = {
  'wulin-kungfu': { mx: -82, my: -66, cx: -240, cy: -168 },
  'xinanjiang-manip': { mx: -66, my: -124, cx: -252, cy: -56 },
  'hubin-guidedog': { mx: -124, my: 8, cx: -252, cy: 58 },
  'yunhe-pingpong': { mx: -26, my: -4, cx: -222, cy: 170 },
  'qiantang-parkour': { mx: 94, my: 56, cx: 238, cy: -168 },
  'huanglong-soccer': { mx: 96, my: -14, cx: 248, cy: -56 },
  'feilai-climb': { mx: 54, my: 106, cx: 248, cy: 58 },
  'xianghu-gait': { mx: 18, my: 64, cx: 222, cy: 170 },
};

/**
 * Hangzhou Embodied Robotics Interactive Panorama Hub:
 * - Backdrop: Twilight Qiantang River + Olympic "Big Lotus" & Sun-Moon Towers
 * - Centerpiece: Humanoid Robot + Quadruped Robot Dog holographic calibration stage
 * - 8 Bezier-linked Hangzhou landmark pins with real-time science & level preview card
 */
export class LabHub {
  readonly element: HTMLElement;
  private metas: GameMeta[];
  private save: SaveStore;
  private audio: AudioAPI;
  private onLaunchGame: (id: GameId, levelIndex?: number) => void;

  private rafId = 0;
  private paused = false;
  private canvasHandle!: ReturnType<typeof setupHiDPICanvas>;
  private activeId: GameId;
  private pinEls = new Map<GameId, HTMLButtonElement>();
  private pinPositions = new Map<GameId, { px: number; py: number }>();
  private spotlightHost!: HTMLElement;
  private unsubscribeSave: () => void;

  constructor(
    metas: GameMeta[],
    save: SaveStore,
    audio: AudioAPI,
    onLaunchGame: (id: GameId, levelIndex?: number) => void
  ) {
    this.metas = metas;
    this.save = save;
    this.audio = audio;
    this.onLaunchGame = onLaunchGame;
    this.activeId = metas[0]?.id ?? 'qiantang-parkour';

    this.element = document.createElement('section');
    this.element.className = 'hub-root';
    this.element.setAttribute('aria-label', '钱塘具身智造实验室全景大厅');
    this.render();
    this.unsubscribeSave = this.save.subscribe(() => this.refreshStatus());
    this.startLoop();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private render(): void {
    const canvasLayer = document.createElement('div');
    canvasLayer.className = 'hub-canvas-layer';
    this.element.appendChild(canvasLayer);

    this.canvasHandle = setupHiDPICanvas(canvasLayer, () => this.positionPins());

    const bottomTitle = document.createElement('div');
    bottomTitle.className = 'hub-bottom-title';
    bottomTitle.innerHTML = `
      <div class="hub-hero-eyebrow"><span class="hub-live-dot"></span>30.25°N 120.21°E · 浙江杭州 · 8大具身机器人实景实训</div>
      <h1 class="hub-hero-title">钱塘·具身智造实验室</h1>
      <p class="hub-hero-desc">从钱塘江大潮到西湖断桥、黄龙亚运绿茵、湖滨步行街与运河玉琮国球馆：8 款紧扣真实具身智能原理的杭州实景机器人实训。</p>
    `;
    this.element.appendChild(bottomTitle);

    const pinsLayer = document.createElement('div');
    pinsLayer.className = 'hub-pins-layer';
    for (const meta of this.metas) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'hub-pin';
      pin.style.setProperty('--pin-accent', meta.accent);
      pin.innerHTML = `
        <span class="hub-pin-badge">${GAME_ICONS[meta.id]}</span>
        <span class="hub-pin-title"><span class="mono-num" style="opacity:.74;margin-right:4px">${meta.number}</span>${meta.shortTitle}</span>
        <span class="hub-pin-stars"></span>
      `;
      pin.addEventListener('mouseenter', () => this.selectPreview(meta.id));
      pin.addEventListener('focus', () => this.selectPreview(meta.id));
      pin.addEventListener('click', () => {
        this.audio.playClick();
        this.onLaunchGame(meta.id, 0);
      });
      pinsLayer.appendChild(pin);
      this.pinEls.set(meta.id, pin);
    }
    this.element.appendChild(pinsLayer);

    this.spotlightHost = document.createElement('aside');
    this.spotlightHost.className = 'hub-spotlight-wrap';
    this.element.appendChild(this.spotlightHost);

    this.selectPreview(this.activeId, true);
    this.positionPins();
    this.refreshStatus();
  }

  private stepPreview(delta: number): void {
    const curIdx = this.metas.findIndex((m) => m.id === this.activeId);
    const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + this.metas.length) % this.metas.length;
    this.selectPreview(this.metas[nextIdx].id);
  }

  private selectPreview(id: GameId, silent = false): void {
    if (this.activeId === id && !silent) return;
    this.activeId = id;
    if (!silent) this.audio.playHover();

    for (const m of this.metas) {
      this.pinEls.get(m.id)?.classList.toggle('is-highlighted', m.id === id);
    }

    const idx = Math.max(0, this.metas.findIndex((m) => m.id === id));
    const meta = this.metas[idx] ?? this.metas[0];
    const codex = CODEX_ENTRIES.find((c) => c.gameId === meta.id);
    const prog = this.save.getGameProgress(meta.id);
    const stars = this.save.getGameStars(meta.id);
    const rankLabels = ['L1 教学', 'L2 标准', 'L3 硬核'];

    this.spotlightHost.innerHTML = `
      <div class="hub-spotlight-card" style="--preview-accent:${meta.accent}">
        <div class="hub-spot-top">
          <div class="hub-spot-badge">
            <span class="hub-spot-icon ui-svg-icon">${GAME_ICONS[meta.id]}</span>
            <div class="hub-spot-meta">
              <span class="hub-spot-code">${meta.number} · ${meta.landmark}</span>
              <span class="hub-spot-genre">${meta.robotType} · ${meta.genre} · ${stars}/9★</span>
            </div>
          </div>
          <div class="hub-spot-pager">
            <button type="button" class="hub-spot-step" data-spot-prev aria-label="上一个科目">‹</button>
            <span class="mono-num hub-spot-idx">${idx + 1}/${this.metas.length}</span>
            <button type="button" class="hub-spot-step" data-spot-next aria-label="下一个科目">›</button>
          </div>
        </div>

        <div class="hub-spot-heading">
          <h2 class="hub-spot-title">${meta.title}</h2>
          <p class="hub-spot-desc">${meta.tagline}</p>
        </div>

        ${
          codex
            ? `
          <div class="hub-spot-science">
            <div class="hub-spot-sci-head">
              <span class="hub-spot-sci-tag">具身智能原理</span>
              <span class="hub-spot-sci-name">${codex.title}</span>
            </div>
            <div class="hub-spot-diagram">${codex.diagramSvg}</div>
            <div class="hub-spot-param mono-num">${codex.realParam}</div>
            <p class="hub-spot-sci-text">${codex.summary}</p>
          </div>
        `
            : ''
        }

        <div class="hub-spot-levels">
          ${meta.levels
            .map((lvl, lIdx) => {
              const ls = prog.stars[lIdx] ?? 0;
              return `
              <button type="button" class="hub-spot-lvl" data-spot-lvl="${lIdx}" title="${lvl.name}：${lvl.subtitle}">
                <span class="hub-spot-lvl-rank">${rankLabels[lIdx] ?? `L${lIdx + 1}`}</span>
                <span class="hub-spot-lvl-name">${lvl.name}</span>
                <span class="hub-spot-lvl-stars">${ls > 0 ? UI_ICONS.star.repeat(ls) : '未通关'}</span>
              </button>
            `;
            })
            .join('')}
        </div>

        <button type="button" class="hub-launch-btn" data-hub-launch>
          <span>启动实训 · 进入${meta.shortTitle}</span>
          <span class="ui-svg-icon">${UI_ICONS.arrowRight}</span>
        </button>

        <div class="hub-spot-dots">
          ${this.metas
            .map(
              (m) =>
                `<button type="button" class="hub-spot-dot${m.id === meta.id ? ' is-active' : ''}" data-spot-id="${m.id}" title="${m.number} ${m.title}" style="--dot-accent:${m.accent}"></button>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.spotlightHost.querySelector('[data-spot-prev]')?.addEventListener('click', () => {
      this.audio.playClick();
      this.stepPreview(-1);
    });
    this.spotlightHost.querySelector('[data-spot-next]')?.addEventListener('click', () => {
      this.audio.playClick();
      this.stepPreview(1);
    });
    this.spotlightHost.querySelector('[data-hub-launch]')?.addEventListener('click', () => {
      this.audio.playClick();
      this.onLaunchGame(meta.id, 0);
    });
    this.spotlightHost.querySelectorAll<HTMLButtonElement>('[data-spot-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playClick();
        const lIdx = Number(btn.dataset.spotLvl ?? '0');
        this.onLaunchGame(meta.id, lIdx);
      });
    });
    this.spotlightHost.querySelectorAll<HTMLButtonElement>('[data-spot-id]').forEach((dot) => {
      dot.addEventListener('click', () => {
        const targetId = dot.dataset.spotId as GameId;
        if (targetId) this.selectPreview(targetId);
      });
    });
  }

  private getHeroTransform(w: number, h: number) {
    const rightReserve = w <= 1060 ? 336 : w <= 1440 ? 402 : 438;
    const bottomReserve = h <= 760 ? 126 : 154;
    const availW = Math.max(260, w - rightReserve);
    const availH = Math.max(220, h - bottomReserve);
    const cx = availW * 0.5;
    const cy = availH * 0.48;
    const scale = Math.max(0.44, Math.min(availW / 710, availH / 440, 1.02));
    return { cx, cy, scale, availW, availH };
  }

  private positionPins(): void {
    if (!this.canvasHandle) return;
    const { width, height } = this.canvasHandle.getSize();
    const { cx, cy, scale, availW, availH } = this.getHeroTransform(width, height);
    const padLeft = Math.max(92, availW * 0.14);
    const padRight = Math.max(106, availW * 0.16);
    const minY = 42;
    const maxY = Math.max(minY + 40, availH - 22);

    for (const meta of this.metas) {
      const pin = this.pinEls.get(meta.id);
      if (!pin) continue;
      const callout = ROBOT_CALLOUTS[meta.id];
      const px = Math.max(padLeft, Math.min(availW - padRight, cx + callout.cx * scale));
      const py = Math.max(minY, Math.min(maxY, cy + callout.cy * scale));
      pin.style.left = `${px}px`;
      pin.style.top = `${py}px`;
      this.pinPositions.set(meta.id, { px, py });
    }
  }

  refreshStatus(): void {
    for (const meta of this.metas) {
      const stars = this.save.getGameStars(meta.id);
      const pinStar = this.pinEls.get(meta.id)?.querySelector('.hub-pin-stars');
      if (pinStar) pinStar.innerHTML = stars > 0 ? `${UI_ICONS.star}<span>${stars}</span>` : '';
    }
    this.selectPreview(this.activeId, true);
  }

  private startLoop(): void {
    let lastDraw = 0;
    const renderFrame = (now: number) => {
      this.rafId = requestAnimationFrame(renderFrame);
      if (this.paused || document.hidden) return;
      if (now - lastDraw < getTargetFrameIntervalMs(true)) return;
      lastDraw = now;

      const t = now * 0.001;
      const { width, height } = this.canvasHandle.getSize();
      const ctx = this.canvasHandle.ctx;

      drawSceneBackdrop(ctx, 'qiantang', width, height, 0.34, 0.42);

      const { cx, cy, scale } = this.getHeroTransform(width, height);
      const bobY = Math.sin(t * 1.15) * 2.5;

      // Holographic Hangzhou Calibration Stage Rings
      ctx.save();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 204 * scale, 0, Math.PI * 2);
      ctx.moveTo(cx + 258 * scale, cy);
      ctx.arc(cx, cy, 258 * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating Jade & Gold Arc Scanner
      const sweep = t * 0.65;
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.44)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 208 * scale, sweep, sweep + 0.72);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 258 * scale, -sweep * 0.7, -sweep * 0.7 + 0.52);
      ctx.stroke();

      if (!isLowPerf()) {
        drawAdditiveGlow(ctx, cx, cy, 225 * scale, '45, 212, 191', 0.15);
      }

      // Hero Studio Portrait (Humanoid + Quadruped Duo) or live IK fallback
      const painted = drawHeroDuoPortrait(ctx, cx, cy + bobY, 392 * scale);
      if (!painted) {
        drawHumanoidSide(ctx, {
          x: cx - 72 * scale,
          y: cy + 90 * scale,
          scale: 1.55 * scale,
          facing: 1,
          accent: '#2dd4bf',
        });
        drawQuadrupedSide(ctx, {
          x: cx + 76 * scale,
          y: cy + 44 * scale,
          scale: 1.4 * scale,
          facing: -1,
          time: t,
          accent: '#fbbf24',
        });
      }

      // Crisp inner medallion rim
      ctx.strokeStyle = 'rgba(148, 236, 224, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy + bobY, 194 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      this.drawCalloutLeaders(ctx, cx, cy, scale, bobY, t);
    };
    this.rafId = requestAnimationFrame(renderFrame);
  }

  private drawCalloutLeaders(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    s: number,
    bobY: number,
    t: number
  ): void {
    for (const meta of this.metas) {
      const callout = ROBOT_CALLOUTS[meta.id];
      const pinPos = this.pinPositions.get(meta.id);
      if (!pinPos) continue;

      const mx = cx + callout.mx * s;
      const my = cy + callout.my * s + bobY;
      const isSelected = this.activeId === meta.id;

      const midX = mx + (pinPos.px - mx) * 0.48;
      ctx.strokeStyle = isSelected ? meta.accent : 'rgba(148, 224, 215, 0.25)';
      ctx.lineWidth = isSelected ? 2.2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.bezierCurveTo(midX, my, midX, pinPos.py, pinPos.px, pinPos.py);
      ctx.stroke();

      ctx.fillStyle = isSelected ? meta.accent : 'rgba(148, 236, 225, 0.85)';
      ctx.beginPath();
      ctx.arc(mx, my, isSelected ? 4.8 : 3.0, 0, Math.PI * 2);
      ctx.fill();

      if (isSelected) {
        const r = 22 * s + Math.sin(t * 4.5) * 3;
        ctx.strokeStyle = meta.accent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.unsubscribeSave();
    this.canvasHandle.destroy();
    this.element.remove();
  }
}
