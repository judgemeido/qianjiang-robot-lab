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
  | 'huanglong'
  | 'hubin'
  | 'qiantang-factory'
  | 'feilai'
  | 'yunhe-pong'
  | 'xianghu';

type PhotoAssetId = 'qiantang' | 'westlake' | 'hero-duo' | 'factory-800v' | 'hubin-street';

const PHOTO_PATHS: Record<PhotoAssetId, string> = {
  qiantang: './assets/hangzhou-qiantang.jpg',
  westlake: './assets/hangzhou-westlake.jpg',
  'hero-duo': './assets/robot-duo-hero.jpg',
  'factory-800v': './assets/hangzhou-factory-800v.jpg',
  'hubin-street': './assets/hangzhou-hubin-street.jpg',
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
        if (id !== 'hero-duo') {
          const prefix =
            id === 'factory-800v'
              ? 'qiantang-factory_'
              : id === 'hubin-street'
              ? 'hubin_'
              : `${id}_`;
          for (const key of Array.from(bakedBackdropCache.keys())) {
            if (key.startsWith(prefix)) {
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

  if (id === 'huanglong') {
    // Hangzhou Huanglong Sports Center Floodlit RoboCup Arena (杭州黄龙体育场亚运绿茵)
    sky.addColorStop(0, '#04121b');
    sky.addColorStop(0.5, '#07222b');
    sky.addColorStop(1, '#041418');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Dual Huanglong stadium suspended cable-stayed floodlight halos
    for (const [fx, fy, col] of [
      [w * 0.14, h * 0.12, 'rgba(56, 217, 255, 0.22)'],
      [w * 0.72, h * 0.12, 'rgba(52, 211, 153, 0.22)'],
      [w * 0.43, h * 0.88, 'rgba(251, 191, 36, 0.12)'],
    ] as [number, number, string][]) {
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, w * 0.34);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Stadium structural bowl ribs around outer edges
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.11)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w * 0.44, h * 0.5, w * 0.48, h * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'hubin') {
    // Hangzhou Hubin Pedestrian Street & West Lake Lakeside Promenade (湖滨步行街 · 龙翔桥)
    sky.addColorStop(0, '#071320');
    sky.addColorStop(0.5, '#0d2232');
    sky.addColorStop(1, '#081822');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm Jiangnan lantern shopfront glow on left & cool West Lake water shimmer on right
    const leftGlow = ctx.createRadialGradient(w * 0.08, h * 0.48, 20, w * 0.08, h * 0.48, w * 0.34);
    leftGlow.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
    leftGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, w, h);

    const lakeGlow = ctx.createRadialGradient(w * 0.84, h * 0.52, 20, w * 0.84, h * 0.52, w * 0.36);
    lakeGlow.addColorStop(0, 'rgba(45, 212, 191, 0.15)');
    lakeGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lakeGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (id === 'qiantang-factory') {
    // Hangzhou Qiantang New Area 800V EV Battery Thermal-Runaway Disassembly Blast Bay (钱塘新能源800V电池防爆拆解车间)
    sky.addColorStop(0, '#070c16');
    sky.addColorStop(0.46, '#101829');
    sky.addColorStop(0.84, '#0c1321');
    sky.addColorStop(1, '#060a12');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Armored blast-bay ribbed wall grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.075)';
    ctx.lineWidth = 1.5;
    const stepX = Math.max(64, Math.round(w / 14));
    for (let x = stepX; x < w; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const stepY = Math.max(56, Math.round(h / 9));
    for (let y = stepY; y < h; y += stepY) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Bottom-left frosty LN2 quench glow + Right thermal 800V amber-crimson glow
    const cryoGlow = ctx.createRadialGradient(w * 0.24, h * 0.78, 18, w * 0.24, h * 0.78, w * 0.34);
    cryoGlow.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    cryoGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cryoGlow;
    ctx.fillRect(0, 0, w, h);

    const thermalGlow = ctx.createRadialGradient(w * 0.66, h * 0.44, 24, w * 0.66, h * 0.44, w * 0.38);
    thermalGlow.addColorStop(0, 'rgba(249, 115, 22, 0.16)');
    thermalGlow.addColorStop(0.55, 'rgba(244, 114, 182, 0.06)');
    thermalGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = thermalGlow;
    ctx.fillRect(0, 0, w, h);

    // Subtle overhead robotic gantry steel beam silhouette
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(0, 0, w, h * 0.14);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.14);
    ctx.lineTo(w, h * 0.14);
    ctx.stroke();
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
  } else if (id === 'yunhe-pong') {
    // Hangzhou Grand Canal Sports Park "Yucong" Asian Games Table Tennis Center (拱墅运河国球中心)
    sky.addColorStop(0, '#060c1d');
    sky.addColorStop(0.45, '#0d1a38');
    sky.addColorStop(0.76, '#101830');
    sky.addColorStop(1, '#080e1c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Iconic "Yucong" rounded-square arena ceiling light ring!
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w * 0.44, h * 0.12, w * 0.28, h * 0.06, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Arena center spotlight beam onto table
    const beam = ctx.createRadialGradient(w * 0.44, h * 0.44, 24, w * 0.44, h * 0.48, w * 0.38);
    beam.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    beam.addColorStop(0.55, 'rgba(249, 115, 22, 0.07)');
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);

    // Distant tiered spectator stands with subtle Asian Games LED ribbon
    ctx.fillStyle = 'rgba(12, 22, 46, 0.84)';
    ctx.fillRect(0, h * 0.24, w, h * 0.20);
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.34);
    ctx.lineTo(w, h * 0.34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.43);
    ctx.lineTo(w, h * 0.43);
    ctx.stroke();
    ctx.restore();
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
    id === 'qiantang'
      ? 'qiantang'
      : id === 'westlake'
      ? 'westlake'
      : id === 'qiantang-factory'
      ? 'factory-800v'
      : id === 'hubin'
      ? 'hubin-street'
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
