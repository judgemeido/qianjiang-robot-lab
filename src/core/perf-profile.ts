/**
 * Adaptive Low-GPU Performance & Crisp-Text Profile Controller
 * Preserves sharp native physical DPI (up to 1.5x in Fluent mode, 2.0x in High mode)
 * while smoothly pacing frame intervals for quiet laptops, dual-core CPUs, and high-Hz displays.
 */

export type PerfPreference = 'auto' | 'high' | 'low';
export type EffectiveQuality = 'high' | 'low';

let preference: PerfPreference = 'auto';
let effective: EffectiveQuality = 'high';
let adaptiveSlowMode = false;
let ewmaRenderMs = 4;

const listeners = new Set<(quality: EffectiveQuality, pref: PerfPreference) => void>();

function recompute(): void {
  const next: EffectiveQuality = preference === 'low' ? 'low' : 'high';
  const changed = next !== effective;
  effective = next;

  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('perf-low', effective === 'low');
  }

  if (changed) {
    listeners.forEach((fn) => fn(effective, preference));
  }
}

export function initPerfProfile(pref: PerfPreference = 'auto'): void {
  preference = pref;
  recompute();
}

export function setPerfPreference(pref: PerfPreference): void {
  preference = pref;
  adaptiveSlowMode = false;
  ewmaRenderMs = 4;
  const prev = effective;
  recompute();
  if (effective === prev) {
    listeners.forEach((fn) => fn(effective, preference));
  }
}

export function getPerfPreference(): PerfPreference {
  return preference;
}

export function getEffectiveQuality(): EffectiveQuality {
  return effective;
}

export function isLowPerf(): boolean {
  return effective === 'low';
}

export function getMaxDpr(): number {
  return effective === 'low' ? 1.5 : 2.0;
}

export function getTargetFrameIntervalMs(isHub = false): number {
  if (effective === 'low') {
    if (isHub) return 30.5;
    return adaptiveSlowMode ? 30.5 : 22;
  }
  return isHub ? 16 : 14.5;
}

export function reportRenderCostMs(renderMs: number): void {
  ewmaRenderMs = ewmaRenderMs * 0.92 + renderMs * 0.08;
  if (effective === 'low') {
    if (!adaptiveSlowMode && ewmaRenderMs > 13.5) {
      adaptiveSlowMode = true;
    } else if (adaptiveSlowMode && ewmaRenderMs < 7.0) {
      adaptiveSlowMode = false;
    }
  }
}

export function subscribePerf(
  listener: (quality: EffectiveQuality, pref: PerfPreference) => void
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

initPerfProfile('auto');
