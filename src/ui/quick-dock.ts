import type { AudioAPI, GameId, GameMeta } from '../core/game-interface';
import { getEffectiveQuality, subscribePerf } from '../core/perf-profile';
import type { SaveStore } from '../core/save-store';
import { GAME_ICONS, UI_ICONS } from './icons';

export interface QuickDockCallbacks {
  onSelectHub: () => void;
  onSelectGame: (id: GameId) => void;
  onOpenCodex: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onTogglePerf: () => void;
}

export class QuickDock {
  readonly element: HTMLElement;
  private metas: GameMeta[];
  private save: SaveStore;
  private audio: AudioAPI;
  private cb: QuickDockCallbacks;
  private homeBtn!: HTMLButtonElement;
  private pillButtons = new Map<GameId, HTMLButtonElement>();
  private starsValEl!: HTMLElement;
  private readinessValEl!: HTMLElement;
  private readinessFillEl!: HTMLElement;
  private codexCountEl!: HTMLElement;
  private perfBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private unsubscribe: () => void;
  private unsubPerf: () => void;

  constructor(
    metas: GameMeta[],
    save: SaveStore,
    audio: AudioAPI,
    cb: QuickDockCallbacks
  ) {
    this.metas = metas;
    this.save = save;
    this.audio = audio;
    this.cb = cb;

    this.element = document.createElement('aside');
    this.element.className = 'side-rail';
    this.element.setAttribute('role', 'navigation');
    this.element.setAttribute('aria-label', '杭州具身机器人科目侧边导航栏');
    this.render();
    this.unsubscribe = this.save.subscribe(() => this.refreshProgress());
    this.unsubPerf = subscribePerf(() => this.refreshPerf());
  }

  private render(): void {
    this.element.innerHTML = '';

    this.homeBtn = document.createElement('button');
    this.homeBtn.className = 'rail-brand is-active';
    this.homeBtn.type = 'button';
    this.homeBtn.title = '返回杭州具身智造全景中枢 (Esc)';
    this.homeBtn.innerHTML = `
      <span class="rail-brand-emblem">${UI_ICONS.hub}</span>
      <span class="rail-brand-text">
        <span class="rail-brand-title">钱塘·具身智造</span>
        <span class="rail-brand-sub">杭州实景中枢 · ESC</span>
      </span>
    `;
    this.homeBtn.addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onSelectHub();
    });
    this.element.appendChild(this.homeBtn);

    const progressCard = document.createElement('div');
    progressCard.className = 'rail-progress-card';
    progressCard.innerHTML = `
      <div class="rail-progress-row">
        <span>实训就绪 <strong class="mono-num" data-rail-ready style="color:var(--status-nominal)">25%</strong></span>
        <span class="rail-progress-val mono-num" data-rail-stars>${UI_ICONS.star}<span>0/72</span></span>
      </div>
      <div class="rail-progress-track">
        <div class="rail-progress-fill" data-rail-fill style="width:25%"></div>
      </div>
    `;
    this.readinessValEl = progressCard.querySelector('[data-rail-ready]')!;
    this.starsValEl = progressCard.querySelector('[data-rail-stars]')!;
    this.readinessFillEl = progressCard.querySelector('[data-rail-fill]')!;
    this.element.appendChild(progressCard);

    const secLabel = document.createElement('div');
    secLabel.className = 'rail-section-label';
    secLabel.textContent = '浙江实景实训 · KEY 1-8';
    this.element.appendChild(secLabel);

    const modulesCol = document.createElement('div');
    modulesCol.className = 'rail-modules';
    for (const meta of this.metas) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-nav-item';
      btn.style.setProperty('--pill-accent', meta.accent);
      btn.dataset.gameId = meta.id;
      btn.title = `${meta.number} ${meta.title}（${meta.landmark}）· 快捷键 ${Number(meta.number)}`;
      btn.innerHTML = `
        <span class="rail-nav-icon ui-svg-icon">${GAME_ICONS[meta.id]}</span>
        <span class="rail-nav-body">
          <span class="rail-nav-title">${meta.shortTitle}</span>
          <span class="rail-nav-sub">${meta.landmark}</span>
        </span>
        <span class="rail-nav-meta">
          <span class="rail-nav-num">${meta.number}</span>
          <span class="rail-nav-stars"></span>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.cb.onSelectGame(meta.id);
      });
      modulesCol.appendChild(btn);
      this.pillButtons.set(meta.id, btn);
    }
    this.element.appendChild(modulesCol);

    const footer = document.createElement('div');
    footer.className = 'rail-footer';

    const codexBtn = document.createElement('button');
    codexBtn.type = 'button';
    codexBtn.className = 'rail-codex-btn';
    codexBtn.title = '打开具身智能原理档案馆 (Tab)';
    codexBtn.innerHTML = `
      <span class="rail-codex-btn-left">
        <span class="ui-svg-icon">${UI_ICONS.codex}</span>
        <span>具身原理档案</span>
      </span>
      <span class="mono-num" data-rail-codex style="font-size:12px;color:var(--accent-jade-bright)">4/24</span>
    `;
    this.codexCountEl = codexBtn.querySelector('[data-rail-codex]')!;
    codexBtn.addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onOpenCodex();
    });
    footer.appendChild(codexBtn);

    const utilRow = document.createElement('div');
    utilRow.className = 'rail-util-row';

    this.perfBtn = document.createElement('button');
    this.perfBtn.type = 'button';
    this.perfBtn.className = 'rail-util-btn';
    this.perfBtn.addEventListener('click', () => {
      this.audio.playSwitch();
      this.cb.onTogglePerf();
      this.refreshPerf();
    });
    utilRow.appendChild(this.perfBtn);

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'rail-util-btn';
    this.muteBtn.title = '切换音效静音 (M)';
    this.muteBtn.addEventListener('click', () => {
      this.cb.onToggleMute();
      this.refreshMute();
    });
    utilRow.appendChild(this.muteBtn);

    const fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'rail-util-btn';
    fsBtn.title = '切换全屏沉浸模式 (F)';
    fsBtn.setAttribute('aria-label', '全屏模式');
    fsBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.fullscreen}</span>`;
    fsBtn.addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onToggleFullscreen();
    });
    utilRow.appendChild(fsBtn);

    footer.appendChild(utilRow);
    this.element.appendChild(footer);

    this.refreshProgress();
    this.refreshPerf();
    this.refreshMute();
  }

  setActive(target: GameId | 'hub'): void {
    this.homeBtn.classList.toggle('is-active', target === 'hub');
    for (const [id, btn] of this.pillButtons) {
      btn.classList.toggle('is-active', id === target);
    }
  }

  refreshProgress(): void {
    const totalStars = this.save.getTotalStars();
    const readiness = this.save.getLabReadiness();
    this.readinessValEl.textContent = `${readiness}%`;
    this.readinessFillEl.style.width = `${readiness}%`;
    this.starsValEl.innerHTML = `${UI_ICONS.star}<span>${totalStars}/72</span>`;
    this.codexCountEl.textContent = `${this.save.getUnlockedCodexCount()}/24`;

    for (const [id, btn] of this.pillButtons) {
      const stars = this.save.getGameStars(id);
      const starEl = btn.querySelector('.rail-nav-stars');
      if (starEl) {
        starEl.innerHTML = stars > 0 ? `${UI_ICONS.star}<span>${stars}</span>` : '';
      }
    }
  }

  refreshPerf(): void {
    const isLow = getEffectiveQuality() === 'low';
    this.perfBtn.classList.toggle('is-accent', !isLow);
    this.perfBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.perf}</span><span>${isLow ? '节能' : '高帧'}</span>`;
    this.perfBtn.title = `当前性能模式：${
      isLow ? '节能流畅模式（极低 GPU 占用）' : '高帧 60 FPS 满特效模式'
    }（点击切换）`;
  }

  refreshMute(): void {
    const muted = this.audio.isMuted();
    this.muteBtn.innerHTML = `<span class="ui-svg-icon">${muted ? UI_ICONS.soundOff : UI_ICONS.soundOn}</span>`;
    this.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
  }

  destroy(): void {
    this.unsubscribe();
    this.unsubPerf();
  }
}
