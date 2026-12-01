import { CODEX_ENTRIES } from '../core/codex-data';
import type {
  AudioAPI,
  GameMeta,
  GameResult,
  HudController,
  MetricSpec,
  MetricStatus,
} from '../core/game-interface';
import type { SaveStore } from '../core/save-store';
import { GAME_ICONS, UI_ICONS } from './icons';

const STATUS_BADGE: Record<MetricStatus, { icon: string; label: string }> = {
  info: { icon: UI_ICONS.tele, label: 'TELE' },
  nominal: { icon: UI_ICONS.check, label: 'OK' },
  caution: { icon: UI_ICONS.warn, label: 'WARN' },
  critical: { icon: UI_ICONS.crit, label: 'CRIT' },
};

interface CachedMetricDom {
  card: HTMLElement;
  valEl: HTMLElement;
  statusEl: HTMLElement;
  barEl: HTMLElement | null;
  lastValue: string;
  lastStatus: MetricStatus;
  lastRatio: number | undefined;
  lastWriteAt: number;
}

export interface HudShellCallbacks {
  onSelectLevel: (levelIndex: number) => void;
  onRestart: () => void;
  onOpenBriefing: () => void;
  onOpenCodex: (codexId?: string) => void;
  onTogglePhysicsOverlay: (enabled: boolean) => void;
}

export class GameHudShell implements HudController {
  readonly element: HTMLElement;
  private meta: GameMeta;
  private save: SaveStore;
  private audio: AudioAPI;
  private cb: HudShellCallbacks;

  private levelButtons: HTMLButtonElement[] = [];
  private objectiveEl!: HTMLElement;
  private telemetryGrid!: HTMLElement;
  private physicsBtn!: HTMLButtonElement;
  private scienceToggleBtn!: HTMLButtonElement;
  private controlsHintEl!: HTMLElement;
  private tactileDeck!: HTMLElement;

  private scienceCard!: HTMLElement;
  private sciTitleEl!: HTMLElement;
  private sciCatEl!: HTMLElement;
  private sciParamEl!: HTMLElement;
  private sciDiagramEl!: HTMLElement;
  private sciLiveBox!: HTMLElement;
  private sciLiveTagEl!: HTMLElement;
  private sciLiveTextEl!: HTMLElement;
  private sciDotsHost!: HTMLElement;
  private sciIndex = 0;
  private sciCollapsed = false;
  private pulseTimer = 0;

  private metricsMap = new Map<string, CachedMetricDom>();
  private physicsEnabled = true;
  private unsubscribeSave: () => void;

  constructor(
    meta: GameMeta,
    save: SaveStore,
    audio: AudioAPI,
    cb: HudShellCallbacks
  ) {
    this.meta = meta;
    this.save = save;
    this.audio = audio;
    this.cb = cb;

    this.element = document.createElement('div');
    this.element.className = 'hud-layer';
    this.element.style.setProperty('--game-accent', meta.accent);

    this.render();
    this.unsubscribeSave = this.save.subscribe(() => this.refreshLevelStars());
  }

  private getGameCodexEntries() {
    const entries = CODEX_ENTRIES.filter((e) => e.gameId === this.meta.id);
    return entries.length > 0 ? entries : CODEX_ENTRIES.slice(0, 3);
  }

  private render(): void {
    const topCmd = document.createElement('div');
    topCmd.className = 'hud-top-command';

    const cmdBar = document.createElement('div');
    cmdBar.className = 'hud-command-bar';
    cmdBar.innerHTML = `
      <div class="hud-mission-id">
        <span class="hud-mission-icon ui-svg-icon">${GAME_ICONS[this.meta.id]}</span>
        <div class="hud-mission-titles">
          <span class="hud-mission-title">${this.meta.number} ${this.meta.title}</span>
          <span class="hud-mission-module">${this.meta.landmark} · ${this.meta.robotType}</span>
        </div>
      </div>
    `;

    const levelBar = document.createElement('div');
    levelBar.className = 'hud-level-bar';
    const shortRank = ['教学', '标准', '硬核'];
    this.meta.levels.forEach((lvl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-level-btn${idx === 0 ? ' is-active' : ''}`;
      btn.title = `L${idx + 1} ${lvl.name}：${lvl.subtitle}`;
      btn.innerHTML = `<span>L${idx + 1} ${shortRank[idx] ?? ''}</span><span class="hud-level-stars"></span>`;
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.setActiveLevel(idx);
        this.cb.onSelectLevel(idx);
      });
      levelBar.appendChild(btn);
      this.levelButtons.push(btn);
    });
    cmdBar.appendChild(levelBar);
    topCmd.appendChild(cmdBar);

    const toolRow = document.createElement('div');
    toolRow.className = 'hud-tool-row';

    this.physicsBtn = document.createElement('button');
    this.physicsBtn.type = 'button';
    this.physicsBtn.className = 'hud-btn is-toggled';
    this.physicsBtn.title = '切换力学/关节透视层 (V)';
    this.physicsBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.physics}</span><span>力学透视</span><span class="mono-num" style="opacity:.72">V</span>`;
    this.physicsBtn.addEventListener('click', () => {
      this.audio.playSwitch();
      this.setPhysicsOverlayEnabled(!this.physicsEnabled);
      this.cb.onTogglePhysicsOverlay(this.physicsEnabled);
    });
    toolRow.appendChild(this.physicsBtn);

    this.scienceToggleBtn = document.createElement('button');
    this.scienceToggleBtn.type = 'button';
    this.scienceToggleBtn.className = 'hud-btn is-toggled';
    this.scienceToggleBtn.title = '展开/折叠右侧具身原理卡 (K)';
    this.scienceToggleBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.codex}</span><span>实时原理</span><span class="mono-num" style="opacity:.72">K</span>`;
    this.scienceToggleBtn.addEventListener('click', () => {
      this.audio.playSwitch();
      this.toggleScienceCard();
    });
    toolRow.appendChild(this.scienceToggleBtn);

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'hud-btn';
    restartBtn.title = '重开当前关卡 (R)';
    restartBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.restart}</span><span>重来</span><span class="mono-num" style="opacity:.72">R</span>`;
    restartBtn.addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onRestart();
    });
    toolRow.appendChild(restartBtn);

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'hud-btn';
    helpBtn.title = '查看实训简报 (?)';
    helpBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.briefing}</span><span>简报</span>`;
    helpBtn.addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onOpenBriefing();
    });
    toolRow.appendChild(helpBtn);

    topCmd.appendChild(toolRow);

    const sciDock = document.createElement('div');
    sciDock.className = 'hud-science-dock';

    this.scienceCard = document.createElement('section');
    this.scienceCard.className = 'hud-science-card';
    this.scienceCard.setAttribute('aria-label', '实时具身智能原理看板');
    this.scienceCard.innerHTML = `
      <div class="hud-science-head">
        <span class="hud-science-eyebrow"><span class="ui-svg-icon">${UI_ICONS.codex}</span><span>具身原理 · LIVE ROBOTICS</span></span>
        <div class="hud-science-head-btns">
          <button type="button" class="hud-sci-mini-btn" data-sci-deep title="打开完整原理档案">详览</button>
          <button type="button" class="hud-sci-mini-btn" data-sci-fold title="折叠/展开 (K)">收起</button>
        </div>
      </div>
      <div class="hud-science-body">
        <div class="hud-science-title-row">
          <span class="hud-science-title" data-sci-title></span>
          <span class="hud-science-cat" data-sci-cat></span>
        </div>
        <div class="hud-science-param" data-sci-param></div>
        <div class="hud-science-diagram" data-sci-diagram></div>
        <div class="hud-science-live" data-sci-live data-tone="info">
          <span class="hud-science-live-tag" data-sci-live-tag>实时运控观察</span>
          <span class="hud-science-live-text" data-sci-live-text></span>
        </div>
        <div class="hud-science-foot">
          <div class="hud-science-dots" data-sci-dots></div>
          <span class="mono-num" style="font-size:11px;color:var(--text-muted)">快捷键 K 折叠</span>
        </div>
      </div>
    `;

    this.sciTitleEl = this.scienceCard.querySelector('[data-sci-title]')!;
    this.sciCatEl = this.scienceCard.querySelector('[data-sci-cat]')!;
    this.sciParamEl = this.scienceCard.querySelector('[data-sci-param]')!;
    this.sciDiagramEl = this.scienceCard.querySelector('[data-sci-diagram]')!;
    this.sciLiveBox = this.scienceCard.querySelector('[data-sci-live]')!;
    this.sciLiveTagEl = this.scienceCard.querySelector('[data-sci-live-tag]')!;
    this.sciLiveTextEl = this.scienceCard.querySelector('[data-sci-live-text]')!;
    this.sciDotsHost = this.scienceCard.querySelector('[data-sci-dots]')!;

    const foldBtn = this.scienceCard.querySelector<HTMLButtonElement>('[data-sci-fold]')!;
    foldBtn.addEventListener('click', () => {
      this.audio.playSwitch();
      this.toggleScienceCard();
    });
    this.scienceCard.querySelector('[data-sci-deep]')?.addEventListener('click', () => {
      this.audio.playClick();
      const cur = this.getGameCodexEntries()[this.sciIndex];
      this.cb.onOpenCodex(cur?.id);
    });

    sciDock.appendChild(this.scienceCard);

    const bottomTele = document.createElement('div');
    bottomTele.className = 'hud-bottom-telemetry';

    const objPill = document.createElement('div');
    objPill.className = 'hud-objective-pill';
    objPill.innerHTML = `<span class="hud-objective-tag"><span class="ui-svg-icon">${UI_ICONS.target}</span><span>目标</span></span>`;
    this.objectiveEl = document.createElement('span');
    this.objectiveEl.textContent = this.meta.levels[0]?.objective ?? this.meta.tagline;
    objPill.appendChild(this.objectiveEl);
    bottomTele.appendChild(objPill);

    this.telemetryGrid = document.createElement('div');
    this.telemetryGrid.className = 'hud-telemetry-grid';
    bottomTele.appendChild(this.telemetryGrid);

    const bottomCtrl = document.createElement('div');
    bottomCtrl.className = 'hud-bottom-controls';

    this.tactileDeck = document.createElement('div');
    this.tactileDeck.className = 'hud-tactile-deck';
    bottomCtrl.appendChild(this.tactileDeck);

    this.controlsHintEl = document.createElement('div');
    this.controlsHintEl.className = 'hud-controls-chip';
    this.controlsHintEl.textContent = this.meta.controlsHint;
    bottomCtrl.appendChild(this.controlsHintEl);

    this.element.append(topCmd, sciDock, bottomTele, bottomCtrl);
    this.renderScienceCard(0);
    this.refreshLevelStars();
  }

  private renderScienceCard(index: number): void {
    const list = this.getGameCodexEntries();
    this.sciIndex = ((index % list.length) + list.length) % list.length;
    const entry = list[this.sciIndex];
    if (!entry) return;

    this.sciTitleEl.textContent = entry.title;
    this.sciCatEl.textContent = entry.category;
    this.sciParamEl.textContent = entry.realParam;
    this.sciDiagramEl.innerHTML = entry.diagramSvg;
    this.sciLiveBox.dataset.tone = 'info';
    this.sciLiveTagEl.textContent = '实训原理映射';
    this.sciLiveTextEl.textContent = entry.inGameLink;

    this.sciDotsHost.innerHTML = '';
    list.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-sci-dot${idx === this.sciIndex ? ' is-active' : ''}`;
      btn.textContent = `原理 0${idx + 1}`;
      btn.title = item.title;
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.renderScienceCard(idx);
      });
      this.sciDotsHost.appendChild(btn);
    });
  }

  toggleScienceCard(): void {
    this.sciCollapsed = !this.sciCollapsed;
    this.scienceCard.classList.toggle('is-collapsed', this.sciCollapsed);
    this.scienceToggleBtn.classList.toggle('is-toggled', !this.sciCollapsed);
    const foldBtn = this.scienceCard.querySelector<HTMLButtonElement>('[data-sci-fold]');
    if (foldBtn) foldBtn.textContent = this.sciCollapsed ? '展开' : '收起';
  }

  setActiveLevel(levelIndex: number): void {
    this.levelButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === levelIndex);
    });
    const lvl = this.meta.levels[levelIndex];
    const modEl = this.element.querySelector('.hud-mission-module');
    if (modEl && lvl) {
      modEl.textContent = `L${levelIndex + 1} · ${lvl.name}`;
    }
    if (lvl) this.setObjective(lvl.objective);
    const targetCodexId = this.meta.codexIds[levelIndex];
    const list = this.getGameCodexEntries();
    const foundIdx = list.findIndex((e) => e.id === targetCodexId);
    this.renderScienceCard(foundIdx >= 0 ? foundIdx : levelIndex);
  }

  refreshLevelStars(): void {
    const rec = this.save.getGameProgress(this.meta.id);
    this.levelButtons.forEach((btn, idx) => {
      const s = rec.stars[idx] ?? 0;
      const el = btn.querySelector('.hud-level-stars');
      if (el) el.innerHTML = s > 0 ? UI_ICONS.star.repeat(s) : '';
    });
  }

  setObjective(text: string): void {
    if (this.objectiveEl.textContent !== text) this.objectiveEl.textContent = text;
  }

  setControlsHint(text: string): void {
    if (this.controlsHintEl.textContent !== text) this.controlsHintEl.textContent = text;
  }

  setMetrics(specs: MetricSpec[]): void {
    this.telemetryGrid.innerHTML = '';
    this.metricsMap.clear();
    for (const spec of specs) {
      const status: MetricStatus = spec.status ?? 'info';
      const card = document.createElement('div');
      card.className = 'hud-metric-card';
      card.dataset.status = status;

      const head = document.createElement('div');
      head.className = 'hud-metric-head';
      const labelEl = document.createElement('span');
      labelEl.textContent = spec.label;
      const statusEl = document.createElement('span');
      statusEl.className = 'hud-metric-status';
      const badge = STATUS_BADGE[status];
      statusEl.innerHTML = `${badge.icon}<span>${badge.label}</span>`;
      head.append(labelEl, statusEl);

      const valEl = document.createElement('div');
      valEl.className = 'hud-metric-val';
      valEl.textContent = spec.value;

      card.append(head, valEl);

      let barEl: HTMLElement | null = null;
      if (spec.ratio !== undefined) {
        const barTrack = document.createElement('div');
        barTrack.className = 'hud-metric-bar';
        barEl = document.createElement('div');
        barEl.className = 'hud-metric-bar-fill';
        const pct = Math.round(Math.max(0, Math.min(1, spec.ratio)) * 100);
        barEl.style.width = `${pct}%`;
        barTrack.appendChild(barEl);
        card.appendChild(barTrack);
      }

      this.telemetryGrid.appendChild(card);
      this.metricsMap.set(spec.id, {
        card,
        valEl,
        statusEl,
        barEl,
        lastValue: spec.value,
        lastStatus: status,
        lastRatio:
          spec.ratio !== undefined
            ? Math.round(Math.max(0, Math.min(1, spec.ratio)) * 100)
            : undefined,
        lastWriteAt: 0,
      });
    }
  }

  updateMetric(id: string, patch: Partial<Omit<MetricSpec, 'id'>>): void {
    const cached = this.metricsMap.get(id);
    if (!cached) return;

    const now = performance.now();
    const statusChanged = patch.status !== undefined && patch.status !== cached.lastStatus;
    if (!statusChanged && now - cached.lastWriteAt < 75) return;

    let wrote = false;
    if (patch.value !== undefined && patch.value !== cached.lastValue) {
      cached.valEl.textContent = patch.value;
      cached.lastValue = patch.value;
      wrote = true;
    }

    if (statusChanged && patch.status !== undefined) {
      cached.card.dataset.status = patch.status;
      const badge = STATUS_BADGE[patch.status];
      cached.statusEl.innerHTML = `${badge.icon}<span>${badge.label}</span>`;
      cached.lastStatus = patch.status;
      wrote = true;
    }

    if (patch.ratio !== undefined && cached.barEl) {
      const clamped = Math.round(Math.max(0, Math.min(1, patch.ratio)) * 100);
      if (clamped !== cached.lastRatio) {
        cached.barEl.style.width = `${clamped}%`;
        cached.lastRatio = clamped;
        wrote = true;
      }
    }
    if (wrote) cached.lastWriteAt = now;
  }

  pushToast(text: string, tone: MetricStatus = 'info', tag = '实时运控观察'): void {
    this.sciLiveBox.dataset.tone = tone;
    this.sciLiveTagEl.textContent = `● ${tag}`;
    this.sciLiveTextEl.textContent = text;
    this.scienceCard.classList.add('is-pulsing');
    window.clearTimeout(this.pulseTimer);
    this.pulseTimer = window.setTimeout(() => {
      this.scienceCard.classList.remove('is-pulsing');
    }, 1800);
  }

  getTactileDeck(): HTMLElement {
    return this.tactileDeck;
  }

  clearTactileDeck(): void {
    this.tactileDeck.innerHTML = '';
  }

  isPhysicsOverlayEnabled(): boolean {
    return this.physicsEnabled;
  }

  setPhysicsOverlayEnabled(enabled: boolean): void {
    this.physicsEnabled = enabled;
    this.physicsBtn.classList.toggle('is-toggled', enabled);
  }

  destroy(): void {
    window.clearTimeout(this.pulseTimer);
    this.unsubscribeSave();
    this.element.remove();
  }
}

export function buildBriefingModal(
  meta: GameMeta,
  audio: AudioAPI,
  onStart: () => void
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `${meta.title} 实训简报`);

  const panel = document.createElement('div');
  panel.className = 'modal-panel';
  panel.style.maxWidth = '820px';

  panel.innerHTML = `
    <div class="modal-header">
      <div class="modal-title-group">
        <h2>${meta.number} ${meta.title} · ${meta.enTitle}</h2>
        <p>${meta.landmark} ｜ ${meta.robotType} ｜ ${meta.genre}</p>
      </div>
    </div>
    <div class="modal-body">
      <div class="briefing-steps">
        ${meta.briefingSteps
          .map(
            (st, idx) => `
          <div class="briefing-step-card">
            <div class="briefing-step-num">STEP 0${idx + 1}</div>
            <h3>${st.title}</h3>
            <p>${st.desc}</p>
          </div>
        `
          )
          .join('')}
      </div>
      <div class="hud-objective-pill" style="margin-top:16px">
        <span class="hud-objective-tag">操控提示</span>
        <span>${meta.controlsHint}</span>
      </div>
    </div>
  `;

  const footer = document.createElement('div');
  footer.className = 'modal-footer';
  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'btn-primary';
  startBtn.innerHTML = `<span>启动机器人实训</span><span class="ui-svg-icon">${UI_ICONS.arrowRight}</span>`;
  startBtn.addEventListener('click', () => {
    audio.playClick();
    onStart();
  });
  footer.appendChild(startBtn);
  panel.appendChild(footer);

  backdrop.appendChild(panel);
  return backdrop;
}

export function buildResultModal(
  meta: GameMeta,
  result: GameResult,
  audio: AudioAPI,
  actions: {
    onRetry: () => void;
    onNextLevel?: () => void;
    onOpenCodex: (codexId: string) => void;
    onReturnHub: () => void;
  }
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', '实训评估与真实具身机器人对照');

  const panel = document.createElement('div');
  panel.className = 'modal-panel';

  const starsHtml = result.won
    ? UI_ICONS.star.repeat(result.stars) + UI_ICONS.starEmpty.repeat(3 - result.stars)
    : UI_ICONS.starEmpty.repeat(3);
  const headline = result.won ? '实训圆满达标 · MISSION CLEARED' : '实训中止 · TRY AGAIN';

  panel.innerHTML = `
    <div class="modal-header">
      <div class="modal-title-group">
        <h2>${headline}</h2>
        <p>${meta.title}（${meta.landmark}）· L${result.levelIndex + 1} ${meta.levels[result.levelIndex]?.name ?? ''}</p>
      </div>
    </div>
    <div class="modal-body">
      <div class="result-grid">
        <div class="result-score-box">
          <div class="result-stars-display" aria-label="${result.stars} 星评价">${starsHtml}</div>
          <div class="mono-num" style="font-size:14.5px;color:var(--accent-jade-bright)">综合评分：${result.score}</div>
          <p style="margin:8px 0 0;color:var(--text-secondary);font-size:14px">${result.summary}</p>
          <div class="result-metrics-list">
            ${result.metrics
              .map(
                (m) => `
              <div class="result-metric-row">
                <span style="color:var(--text-secondary)">${m.label}</span>
                <span class="mono-num" style="font-weight:700">${m.value}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
        <div class="result-science-box">
          <div class="result-science-label">REAL EMBODIED ROBOTICS · 真实杭州具身工程对照</div>
          <h3 class="result-science-title">${result.scienceCard.title}</h3>
          <div class="result-compare-block">
            <strong>你刚才在实训中的操作</strong>
            ${result.scienceCard.gameAction}
          </div>
          <div class="result-compare-block">
            <strong>真实具身机器人/四足狗的工程原理</strong>
            ${result.scienceCard.realRobotFact}
          </div>
          <div class="codex-card-param">${result.scienceCard.realData}</div>
        </div>
      </div>
    </div>
  `;

  const footer = document.createElement('div');
  footer.className = 'modal-footer';

  const codexBtn = document.createElement('button');
  codexBtn.type = 'button';
  codexBtn.className = 'btn-secondary';
  codexBtn.innerHTML = `<span class="ui-svg-icon">${UI_ICONS.codex}</span><span>查看原理档案</span>`;
  codexBtn.addEventListener('click', () => {
    audio.playClick();
    actions.onOpenCodex(result.scienceCard.codexId);
  });

  const hubBtn = document.createElement('button');
  hubBtn.type = 'button';
  hubBtn.className = 'btn-secondary';
  hubBtn.textContent = '返回钱塘中枢';
  hubBtn.addEventListener('click', () => {
    audio.playClick();
    actions.onReturnHub();
  });

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = result.won ? 'btn-secondary' : 'btn-primary';
  retryBtn.textContent = result.won ? '再战冲击 3 星' : '重新挑战';
  retryBtn.addEventListener('click', () => {
    audio.playClick();
    actions.onRetry();
  });

  footer.append(codexBtn, hubBtn, retryBtn);

  if (result.won && actions.onNextLevel) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn-gold';
    nextBtn.innerHTML = `<span>进入下一关 L${result.levelIndex + 2}</span><span class="ui-svg-icon">${UI_ICONS.arrowRight}</span>`;
    nextBtn.addEventListener('click', () => {
      audio.playClick();
      actions.onNextLevel!();
    });
    footer.appendChild(nextBtn);
  }

  panel.appendChild(footer);
  backdrop.appendChild(panel);
  return backdrop;
}
