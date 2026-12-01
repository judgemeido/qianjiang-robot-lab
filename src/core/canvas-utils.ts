import { drawBakedSceneBackdrop, type SceneBackdropId } from './materials';
import { getMaxDpr, isLowPerf, subscribePerf } from './perf-profile';

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface HiDPICanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  getSize: () => { width: number; height: number };
  destroy: () => void;
}

export function setupHiDPICanvas(
  container: HTMLElement,
  onResize?: (width: number, height: number) => void
): HiDPICanvasHandle {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d', { alpha: false })!;
  let width = Math.max(320, container.clientWidth || window.innerWidth);
  let height = Math.max(240, container.clientHeight || window.innerHeight);

  const resize = () => {
    const rect = container.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, getMaxDpr());
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = isLowPerf() ? 'low' : 'medium';
    onResize?.(width, height);
  };

  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  const unsubPerf = subscribePerf(() => resize());

  return {
    canvas,
    ctx,
    getSize: () => ({ width, height }),
    destroy: () => {
      unsubPerf();
      ro.disconnect();
      canvas.width = 0;
      canvas.height = 0;
      canvas.remove();
    },
  };
}

export function drawSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  sceneId: SceneBackdropId,
  w: number,
  h: number,
  darken = 0.28,
  vignette = 0.36
): void {
  drawBakedSceneBackdrop(ctx, sceneId, w, h, darken, vignette);
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind?: 'dot' | 'ring' | 'spark' | 'text';
  text?: string;
  gravity?: number;
}

export class ParticleSystem {
  particles: Particle[] = [];

  spawn(p: Omit<Particle, 'maxLife'> & { maxLife?: number }): void {
    const cap = isLowPerf() ? 36 : 110;
    if (this.particles.length >= cap) this.particles.shift();
    this.particles.push({ ...p, maxLife: p.maxLife ?? p.life });
  }

  burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 90,
    size = 3.5,
    life = 0.55,
    gravity = 120
  ): void {
    const n = isLowPerf() ? Math.min(count, 5) : Math.min(count, 16);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life: life * (0.6 + Math.random() * 0.55),
        size: size * (0.65 + Math.random() * 0.6),
        color,
        kind: i % 3 === 0 ? 'spark' : 'dot',
        gravity,
      });
    }
  }

  popText(x: number, y: number, text: string, color = '#2dd4bf', size = 14): void {
    this.spawn({
      x,
      y,
      vx: 0,
      vy: -42,
      life: 0.85,
      size,
      color,
      kind: 'text',
      text,
      gravity: 0,
    });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'ring') {
        ctx.globalAlpha = t * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (2.1 - t * 1.1), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'text' && p.text) {
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.font = `800 ${Math.round(p.size)}px "Microsoft YaHei UI", "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(4, 10, 22, 0.82)';
        ctx.fillText(p.text, Math.round(p.x) + 1, Math.round(p.y) + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = t * 0.92;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.4, p.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
        ctx.stroke();
      } else {
        const s = Math.max(2, Math.round(p.size * (0.4 + t * 1.3)));
        ctx.globalAlpha = t * 0.9;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - s * 0.5), Math.round(p.y - s * 0.5), s, s);
      }
    }
    ctx.restore();
  }

  clear(): void {
    this.particles.length = 0;
  }
}

export function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label?: string,
  lineWidth = 2
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ang = Math.atan2(dy, dx);
  const head = Math.min(10, len * 0.35);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(ang - 0.42) * head, y2 - Math.sin(ang - 0.42) * head);
  ctx.lineTo(x2 - Math.cos(ang + 0.42) * head, y2 - Math.sin(ang + 0.42) * head);
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = '700 11px "Cascadia Mono", Consolas, "Microsoft YaHei UI", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const lx = Math.round(x2 + 5);
    const ly = Math.round(y2 - 9);
    ctx.fillStyle = 'rgba(5, 11, 24, 0.88)';
    ctx.beginPath();
    ctx.roundRect(lx, ly, tw + 10, 18, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(label, lx + 5, ly + 13);
  }
  ctx.restore();
}
