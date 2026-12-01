import { isLowPerf } from './perf-profile';

/**
 * Hangzhou Cyber-Jiangnan Scene Backdrop & Material Engine
 * - Combines bespoke generated Hangzhou panoramic photography (Qiantang River, West Lake, Hero Duo)
 *   with crisp multi-layered procedural Zhejiang landscapes (Longjing, Liangzhu, Feilai Peak,
 *   Binjiang Giga-Factory, Xianghu Track).
 * - Bakes every backdrop once at 1:1 physical backing-store resolution for zero-resample blits.
 */

export type SceneBackdropId =
  | 'qiantang'
  | 'westlake'
  | 'longjing'
  | 'liangzhu'
  | 'lotus-stage'
  | 'feilai'
  | 'binjiang'
  | 'xianghu';

type PhotoAssetId = 'qiantang' | 'westlake' | 'hero-duo';

const PHOTO_PATHS: Record<PhotoAssetId, string> = {
  qiantang: './assets/hangzhou-qiantang.jpg',
  westlake: './assets/hangzhou-westlake.jpg',
  'hero-duo': './assets/robot-duo-hero.jpg',
};

const photoCache = new Map<PhotoAssetId, HTMLImageElement>();
const photoLoaded = new Set<PhotoAssetId>();
const bakedBackdropCache = new Map<string, HTMLCanvasElement>();
const glowSpriteCache = new Map<string, HTMLCanvasElement>();
const MAX_BAKED = 6;

let carbonCanvas: HTMLCanvasElement | null = null;
let hazardCanvas: HTMLCanvasElement | null = null;
let heroMaskedCanvas: HTMLCanvasElement | null = null;

export function preloadHangzhouAssets(): void {
  (Object.keys(PHOTO_PATHS) as PhotoAssetId[]).forEach((id) => {
    if (photoCache.has(id)) return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0) {
        photoLoaded.add(id);
        // Invalidate baked backdrops that depend on this photo so next frame upgrades seamlessly
        if (id === 'qiantang' || id === 'westlake') {
          for (const key of Array.from(bakedBackdropCache.keys())) {
            if (
              key.startsWith(`${id}_`) ||
              (id === 'qiantang' && key.startsWith('lotus-stage_'))
            ) {
              bakedBackdropCache.delete(key);
            }
          }
        }
        if (id === 'hero-duo') {
          heroMaskedCanvas = null;
        }
      }
    };
    img.src = PHOTO_PATHS[id];
    photoCache.set(id, img);
  });
}

preloadHangzhouAssets();

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
): void {
  const ir = img.naturalWidth / img.naturalHeight;
  const br = w / h;
  let dw = w;
  let dh = h;
  if (ir > br) {
    dw = h * ir;
  } else {
    dh = w / ir;
  }
  ctx.drawImage(img, Math.round((w - dw) * 0.5), Math.round((h - dh) * 0.5), Math.round(dw), Math.round(dh));
}

function paintProceduralScene(
  ctx: CanvasRenderingContext2D,
  id: SceneBackdropId,
  w: number,
  h: number
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);

  if (id === 'longjing') {
    // Misty Longjing Tea Hills (梅家坞明前茶山)
    sky.addColorStop(0, '#091f2a');
    sky.addColorStop(0.38, '#133a44');
    sky.addColorStop(0.7, '#0d2b2b');
    sky.addColorStop(1, '#071819');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft golden dawn sun behind mist
    const sun = ctx.createRadialGradient(w * 0.72, h * 0.24, 8, w * 0.72, h * 0.24, w * 0.34);
    sun.addColorStop(0, 'rgba(253, 224, 138, 0.34)');
    sun.addColorStop(0.45, 'rgba(56, 189, 148, 0.14)');
    sun.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Distant misty Jiangnan mountain silhouettes
    const drawHill = (baseY: number, amp: number, freq: number, phase: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 24) {
        const y = baseY + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.53) * (amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    };

    drawHill(h * 0.38, h * 0.06, 0.0042, 0.4, 'rgba(18, 56, 62, 0.75)');
    drawHill(h * 0.5, h * 0.07, 0.0055, 1.9, 'rgba(14, 52, 46, 0.85)');

    // Sculpted Longjing tea terrace rows
    for (let row = 0; row < 6; row++) {
      const y0 = h * (0.56 + row * 0.075);
      ctx.fillStyle = row % 2 === 0 ? 'rgba(17, 68, 52, 0.72)' : 'rgba(12, 54, 42, 0.8)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 20) {
        const y = y0 + Math.sin(x * 0.0065 + row * 1.1) * (16 + row * 3);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Highlight dew ridge on top of each tea terrace
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 20) {
        const y = y0 + Math.sin(x * 0.0065 + row * 1.1) * (16 + row * 3);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Jiangnan white-wall grey-tile tea pavilion silhouette
    const px = w * 0.22;
    const py = h * 0.48;
    ctx.fillStyle = 'rgba(215, 235, 230, 0.18)';
    ctx.fillRect(px - 36, py, 72, 30);
    ctx.fillStyle = 'rgba(12, 26, 32, 0.85)';
    ctx.beginPath();
    ctx.moveTo(px - 52, py + 2);
    ctx.quadraticCurveTo(px, py - 24, px + 52, py + 2);
    ctx.lineTo(px + 42, py + 8);
    ctx.lineTo(px - 42, py + 8);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'liangzhu') {
    // Liangzhu Ancient City Archaeological Glass Dome (良渚古城莫角山发掘舱)
    sky.addColorStop(0, '#0a0f1d');
    sky.addColorStop(0.5, '#131d31');
    sky.addColorStop(1, '#09111d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Architectural glass dome ribs
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const rx = w * (0.14 + i * 0.145);
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.92, rx, h * 0.82, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Warm museum spotlights + jade Cong sacred aura
    const spot1 = ctx.createRadialGradient(w * 0.3, h * 0.25, 10, w * 0.3, h * 0.55, w * 0.36);
    spot1.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
    spot1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot1;
    ctx.fillRect(0, 0, w, h);

    const spot2 = ctx.createRadialGradient(w * 0.72, h * 0.35, 10, w * 0.72, h * 0.55, w * 0.34);
    spot2.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
    spot2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot2;
    ctx.fillRect(0, 0, w, h);

    // Subtle carved Liangzhu Shenhui emblem watermark in background
    ctx.save();
    ctx.translate(w * 0.5, h * 0.45);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-140, -140, 280, 280);
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (id === 'feilai') {
    // Lingyin Feilai Peak / Baoshi Hill Danxia Limestone Cliff (灵隐飞来峰 / 宝石山)
    sky.addColorStop(0, '#071422');
    sky.addColorStop(0.42, '#10263a');
    sky.addColorStop(0.82, '#16252f');
    sky.addColorStop(1, '#0b141c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant West Lake glow & Baoshu Pagoda spire at upper left
    const mist = ctx.createRadialGradient(w * 0.18, h * 0.28, 12, w * 0.18, h * 0.35, w * 0.38);
    mist.addColorStop(0, 'rgba(56, 217, 255, 0.18)');
    mist.addColorStop(0.6, 'rgba(45, 212, 191, 0.07)');
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    // Baoshu Pagoda slender silhouette
    const bx = w * 0.14;
    const by = h * 0.24;
    ctx.fillStyle = 'rgba(15, 28, 44, 0.85)';
    ctx.beginPath();
    ctx.moveTo(bx, by - 46);
    ctx.lineTo(bx + 10, by + 32);
    ctx.lineTo(bx - 10, by + 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(bx - 4, by - 22 + i * 8, 8, 2);
    }

    // Layered rocky cliff ridges
    ctx.fillStyle = 'rgba(14, 24, 34, 0.88)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.62);
    ctx.lineTo(w * 0.18, h * 0.52);
    ctx.lineTo(w * 0.35, h * 0.66);
    ctx.lineTo(w * 0.68, h * 0.58);
    ctx.lineTo(w, h * 0.42);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'binjiang') {
    // Binjiang High-Tech Zone "China Vision Valley" Smart Robotics Factory
    sky.addColorStop(0, '#08101e');
    sky.addColorStop(0.55, '#0f1c32');
    sky.addColorStop(1, '#09111f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Overhead industrial steel truss ceiling
    ctx.strokeStyle = 'rgba(100, 165, 220, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.14);
    ctx.lineTo(w, h * 0.14);
    for (let x = 0; x < w; x += 64) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 32, h * 0.14);
      ctx.lineTo(x + 64, 0);
    }
    ctx.stroke();

    // Panoramic factory window showing Binjiang night skyline
    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.fillRect(w * 0.08, h * 0.18, w * 0.84, h * 0.24);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.strokeRect(w * 0.08, h * 0.18, w * 0.84, h * 0.24);

    // Floor perspective engineering grid
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.42);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = h * 0.42; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (id === 'xianghu') {
    // Xianghu Lake Multi-Terrain Off-Road Proving Ground (湘湖跨地形测试场)
    sky.addColorStop(0, '#071628');
    sky.addColorStop(0.45, '#112f48');
    sky.addColorStop(0.75, '#0c2334');
    sky.addColorStop(1, '#07131e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant Xianghu mountains & lake shimmer
    ctx.fillStyle = 'rgba(13, 41, 60, 0.82)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += 30) {
      const y = h * 0.42 + Math.sin(x * 0.005) * 28 + Math.cos(x * 0.011) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h * 0.56);
    ctx.closePath();
    ctx.fill();

    // Lake surface reflections
    const lake = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.68);
    lake.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
    lake.addColorStop(1, 'rgba(7, 19, 30, 0.92)');
    ctx.fillStyle = lake;
    ctx.fillRect(0, h * 0.5, w, h * 0.22);
  } else {
    // Fallback twilight Qiantang / Westlake / Lotus gradient while photo loads
    sky.addColorStop(0, '#050c1b');
    sky.addColorStop(0.55, '#0c1f3c');
    sky.addColorStop(1, '#061121');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
  }
}

export function drawBakedSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  id: SceneBackdropId,
  w: number,
  h: number,
  darken = 0.28,
  vignette = 0.36
): void {
  const targetW = ctx.canvas.width;
  const targetH = ctx.canvas.height;
  if (targetW <= 0 || targetH <= 0) return;

  const photoId: PhotoAssetId | null =
    id === 'qiantang' || id === 'lotus-stage'
      ? 'qiantang'
      : id === 'westlake'
      ? 'westlake'
      : null;

  const hasPhoto = Boolean(photoId && photoLoaded.has(photoId));
  const dk = Math.round(Math.max(0, Math.min(0.92, darken)) * 20);
  const vk = Math.round(Math.max(0, Math.min(0.9, vignette)) * 20);
  const key = `${id}_${hasPhoto ? 'p' : 'g'}_${targetW}x${targetH}_${dk}_${vk}`;

  let baked = bakedBackdropCache.get(key);
  if (!baked) {
    baked = document.createElement('canvas');
    baked.width = targetW;
    baked.height = targetH;
    const bctx = baked.getContext('2d', { alpha: false })!;
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'medium';

    if (hasPhoto && photoId) {
      const img = photoCache.get(photoId)!;
      drawCoverImage(bctx, img, targetW, targetH);
      if (id === 'lotus-stage') {
        // Add subtle stage spotlight rays over the Big Lotus stadium backdrop
        const rays = bctx.createLinearGradient(0, 0, 0, targetH);
        rays.addColorStop(0, 'rgba(45, 212, 191, 0.14)');
        rays.addColorStop(0.55, 'rgba(10, 18, 36, 0.35)');
        rays.addColorStop(1, 'rgba(4, 8, 18, 0.88)');
        bctx.fillStyle = rays;
        bctx.fillRect(0, 0, targetW, targetH);
      }
    } else {
      paintProceduralScene(bctx, id, targetW, targetH);
    }

    if (dk > 0) {
      bctx.fillStyle = `rgba(4, 10, 22, ${(dk / 20).toFixed(2)})`;
      bctx.fillRect(0, 0, targetW, targetH);
    }

    if (vk > 0) {
      const st = vk / 20;
      const vig = bctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.48,
        Math.min(targetW, targetH) * 0.25,
        targetW * 0.5,
        targetH * 0.5,
        Math.max(targetW, targetH) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.76, `rgba(3, 8, 18, ${(st * 0.48).toFixed(3)})`);
      vig.addColorStop(1, `rgba(2, 6, 15, ${st.toFixed(3)})`);
      bctx.fillStyle = vig;
      bctx.fillRect(0, 0, targetW, targetH);
    }

    if (bakedBackdropCache.size >= MAX_BAKED) {
      const oldest = bakedBackdropCache.keys().next().value;
      if (oldest !== undefined) {
        const old = bakedBackdropCache.get(oldest);
        if (old) {
          old.width = 0;
          old.height = 0;
        }
        bakedBackdropCache.delete(oldest);
      }
    }
    bakedBackdropCache.set(key, baked);
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(baked, 0, 0);
  ctx.restore();
  void w;
  void h;
}

/**
 * Draws the generated Robot Duo Hero portrait inside a feathered circular holographic showcase.
 * Returns true if the photographic artwork is ready and painted.
 */
export function drawHeroDuoPortrait(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  diameter: number
): boolean {
  const img = photoCache.get('hero-duo');
  if (!img || !photoLoaded.has('hero-duo') || img.naturalWidth === 0) return false;

  if (!heroMaskedCanvas) {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, s, s);
    // Feather outer edge smoothly into transparent circular medallion
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.34, s * 0.5, s * 0.5, s * 0.495);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.78, 'rgba(255,255,255,0.94)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = mask;
    g.fillRect(0, 0, s, s);
    heroMaskedCanvas = c;
  }

  ctx.save();
  ctx.drawImage(
    heroMaskedCanvas,
    Math.round(cx - diameter * 0.5),
    Math.round(cy - diameter * 0.5),
    Math.round(diameter),
    Math.round(diameter)
  );
  ctx.restore();
  return true;
}

// ---------------- Lightweight Glows & Surface Patterns ----------------

function getGlowSprite(colorRgb: string): HTMLCanvasElement {
  let tex = glowSpriteCache.get(colorRgb);
  if (tex) return tex;

  const s = 32;
  tex = document.createElement('canvas');
  tex.width = s;
  tex.height = s;
  const gctx = tex.getContext('2d')!;
  const g = gctx.createRadialGradient(s * 0.5, s * 0.5, 0, s * 0.5, s * 0.5, s * 0.5);
  g.addColorStop(0, `rgba(${colorRgb}, 1)`);
  g.addColorStop(0.35, `rgba(${colorRgb}, 0.44)`);
  g.addColorStop(0.72, `rgba(${colorRgb}, 0.12)`);
  g.addColorStop(1, `rgba(${colorRgb}, 0)`);
  gctx.fillStyle = g;
  gctx.fillRect(0, 0, s, s);
  glowSpriteCache.set(colorRgb, tex);
  return tex;
}

export function drawAdditiveGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorRgb: string,
  alpha = 0.65
): void {
  if (radius <= 0.5 || alpha <= 0.01) return;
  let r = radius;
  if (isLowPerf()) {
    if (alpha < 0.22 || (r > 95 && alpha < 0.5)) return;
    r = Math.min(r, 72);
  }
  const tex = getGlowSprite(colorRgb);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(0.85, alpha * 0.75));
  ctx.drawImage(tex, Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2));
  ctx.restore();
}

export function getCarbonPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!carbonCanvas) {
    const size = 20;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0d1522';
    g.fillRect(0, 0, size, size);
    const cell = 5;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 4 < 2 ? '#1c2b40' : '#101a2a';
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    carbonCanvas = c;
  }
  return ctx.createPattern(carbonCanvas, 'repeat');
}

export function getHazardPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!hazardCanvas) {
    const size = 28;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#151c28';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = '#f59e0b';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-6, 28);
    g.lineTo(28, -6);
    g.moveTo(8, 42);
    g.lineTo(42, 8);
    g.stroke();
    hazardCanvas = c;
  }
  return ctx.createPattern(hazardCanvas, 'repeat');
}
