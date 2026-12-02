import { clamp } from './canvas-utils';
import { drawAdditiveGlow } from './materials';

/**
 * Pre-Baked 2x Super-Sampled Volumetric 2.5D Mecha Sprite Engine
 * --------------------------------------------------------------
 * Designed specifically for crisp commercial-grade visual craft AND ultra-low CPU cost
 * on dual-core integrated-GPU laptops:
 * - Every complex shaded robotic component (chamfered armor links, QDD harmonic joints,
 *   sculpted quadruped torso, humanoid cuirass + obsidian visor, 800V EV battery cells,
 *   beveled insulated busbars) is rendered ONCE at 2x resolution onto an offscreen canvas.
 * - Per-frame game rendering uses single hardware-accelerated ctx.drawImage() blits
 *   instead of dozens of dynamic path strokes and per-frame linear gradients.
 */

const spriteCache = new Map<string, HTMLCanvasElement>();

function getOrBake(
  key: string,
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D, w: number, h: number) => void
): HTMLCanvasElement {
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  paint(g, w, h);
  spriteCache.set(key, c);
  return c;
}

export type ArmBeamTheme =
  | 'heavy-orange'
  | 'heavy-cyan'
  | 'heavy-emerald'
  | 'heavy-rose'
  | 'titanium-front'
  | 'titanium-far'
  | 'quad-upper'
  | 'quad-lower'
  | 'quad-far';

const BEAM_PALETTES: Record<
  ArmBeamTheme,
  { top: string; mid: string; bot: string; inset: string; stripe: string; rim: string }
> = {
  'heavy-orange': {
    top: '#647996',
    mid: '#2b3b52',
    bot: '#111a28',
    inset: '#0b121e',
    stripe: '#f97316',
    rim: 'rgba(255,255,255,0.42)',
  },
  'heavy-cyan': {
    top: '#8ba2bf',
    mid: '#384e6b',
    bot: '#162234',
    inset: '#0c1524',
    stripe: '#38bdf8',
    rim: 'rgba(224,242,254,0.46)',
  },
  'heavy-emerald': {
    top: '#7fa19c',
    mid: '#294a48',
    bot: '#102226',
    inset: '#091518',
    stripe: '#34d399',
    rim: 'rgba(209,250,229,0.48)',
  },
  'heavy-rose': {
    top: '#8e6b7c',
    mid: '#442636',
    bot: '#1e1018',
    inset: '#140910',
    stripe: '#fb7185',
    rim: 'rgba(255,228,230,0.44)',
  },
  'titanium-front': {
    top: '#f8fafc',
    mid: '#cbd5e1',
    bot: '#64748b',
    inset: '#1e293b',
    stripe: '#2dd4bf',
    rim: 'rgba(255,255,255,0.72)',
  },
  'titanium-far': {
    top: '#7a8ea8',
    mid: '#475569',
    bot: '#1e293b',
    inset: '#0f172a',
    stripe: 'rgba(56,189,248,0.45)',
    rim: 'rgba(203,213,225,0.28)',
  },
  'quad-upper': {
    top: '#6c829e',
    mid: '#33465f',
    bot: '#152030',
    inset: '#0c1420',
    stripe: '#2dd4bf',
    rim: 'rgba(226,232,240,0.45)',
  },
  'quad-lower': {
    top: '#8fa5c0',
    mid: '#465d7a',
    bot: '#1d2b3e',
    inset: '#0f1826',
    stripe: '#38bdf8',
    rim: 'rgba(241,245,249,0.52)',
  },
  'quad-far': {
    top: '#3b4e68',
    mid: '#202d40',
    bot: '#0d1522',
    inset: '#080e18',
    stripe: 'rgba(45,212,191,0.3)',
    rim: 'rgba(148,163,184,0.22)',
  },
};

/**
 * Draws a pre-baked 2x-supersampled volumetric 2.5D armored mechanical link between (ax, ay) and (bx, by).
 */
export function drawMechaLink(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  thickness: number,
  theme: ArmBeamTheme,
  accentOverride?: string
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ang = Math.atan2(dy, dx);
  const key = `link_${theme}_${accentOverride ?? 'd'}`;

  // Canonical 2x sprite: length span inside [24..216] (span = 192), height = 64
  const sprite = getOrBake(key, 240, 64, (g, w, h) => {
    const pal = BEAM_PALETTES[theme];
    const stripeCol = accentOverride ?? pal.stripe;
    const cy = h * 0.5;
    const x0 = 24;
    const x1 = w - 24;

    // Subtle cast drop shadow underneath the beam
    g.fillStyle = 'rgba(2, 6, 14, 0.45)';
    g.beginPath();
    g.moveTo(x0 - 8, cy - 15);
    g.lineTo(x1 + 8, cy - 11);
    g.lineTo(x1 + 8, cy + 19);
    g.lineTo(x0 - 8, cy + 23);
    g.closePath();
    g.fill();

    // Main tapered chamfered armored shell (wider near shoulder/hip, sleeker toward wrist/ankle)
    const bodyGrad = g.createLinearGradient(0, cy - 20, 0, cy + 20);
    bodyGrad.addColorStop(0, pal.top);
    bodyGrad.addColorStop(0.28, pal.mid);
    bodyGrad.addColorStop(0.75, pal.bot);
    bodyGrad.addColorStop(1, '#090e18');

    g.fillStyle = bodyGrad;
    g.beginPath();
    g.moveTo(x0 - 10, cy - 14);
    g.lineTo(x0 + 14, cy - 20);
    g.lineTo(x1 - 14, cy - 15);
    g.lineTo(x1 + 10, cy - 10);
    g.lineTo(x1 + 10, cy + 10);
    g.lineTo(x1 - 14, cy + 15);
    g.lineTo(x0 + 14, cy + 20);
    g.lineTo(x0 - 10, cy + 14);
    g.closePath();
    g.fill();

    // Recessed carbon-fiber truss channel inside the link
    g.fillStyle = pal.inset;
    g.beginPath();
    g.moveTo(x0 + 22, cy - 10);
    g.lineTo(x1 - 22, cy - 7.5);
    g.lineTo(x1 - 22, cy + 7.5);
    g.lineTo(x0 + 22, cy + 10);
    g.closePath();
    g.fill();

    // Diagonal structural carbon ribs inside channel
    g.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    g.lineWidth = 2;
    for (let rx = x0 + 34; rx < x1 - 30; rx += 22) {
      g.beginPath();
      g.moveTo(rx, cy - 8);
      g.lineTo(rx + 12, cy + 8);
      g.stroke();
    }

    // Glowing servo fiber-optic telemetry conduit strip
    g.fillStyle = stripeCol;
    g.beginPath();
    g.roundRect(x0 + 26, cy - 2.4, x1 - x0 - 52, 4.8, 2.4);
    g.fill();

    // Top specular machined bevel highlight
    g.strokeStyle = pal.rim;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0 - 6, cy - 13);
    g.lineTo(x0 + 15, cy - 18.5);
    g.lineTo(x1 - 15, cy - 13.8);
    g.lineTo(x1 + 6, cy - 9.5);
    g.stroke();

    // Bottom dark metallic rim
    g.strokeStyle = 'rgba(0, 0, 0, 0.58)';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(x0 - 6, cy + 13);
    g.lineTo(x0 + 15, cy + 18.5);
    g.lineTo(x1 - 15, cy + 13.8);
    g.lineTo(x1 + 6, cy + 9.5);
    g.stroke();

    // End clevis bolt detail at both joint hubs
    for (const bxPos of [x0 + 8, x1 - 8]) {
      g.fillStyle = 'rgba(226, 232, 240, 0.45)';
      g.beginPath();
      g.arc(bxPos, cy - 7, 2.2, 0, Math.PI * 2);
      g.arc(bxPos, cy + 7, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  });

  const drawH = thickness * 2.55;
  const pad = len * (24 / 192);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.drawImage(sprite, -pad, -drawH * 0.5, len + pad * 2, drawH);
  ctx.restore();
}

/**
 * Draws a pre-baked 2x-supersampled volumetric 2.5D QDD Planetary Harmonic Actuator Drum.
 */
export function drawActuatorDrum(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  accentHex = '#2dd4bf',
  isFar = false
): void {
  if (radius <= 0.5) return;
  const key = `drum_${accentHex}_${isFar ? 'f' : 'n'}`;
  const sprite = getOrBake(key, 96, 96, (g, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = 40;

    // Soft ambient shadow
    g.fillStyle = 'rgba(2, 6, 14, 0.55)';
    g.beginPath();
    g.arc(cx, cy + 3, r + 2, 0, Math.PI * 2);
    g.fill();

    // Outer machined metallic bevel housing
    const outerGrad = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    outerGrad.addColorStop(0, isFar ? '#475569' : '#94a3b8');
    outerGrad.addColorStop(0.45, isFar ? '#1e293b' : '#334155');
    outerGrad.addColorStop(1, '#090e18');
    g.fillStyle = outerGrad;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();

    // Inner recessed graphite rotor dish
    const innerGrad = g.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, r * 0.78);
    innerGrad.addColorStop(0, isFar ? '#243247' : '#2c3d55');
    innerGrad.addColorStop(1, '#090e18');
    g.fillStyle = innerGrad;
    g.beginPath();
    g.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    g.fill();

    // Glowing LED harmonic telemetry ring
    g.strokeStyle = accentHex;
    g.globalAlpha = isFar ? 0.42 : 0.95;
    g.lineWidth = 4.2;
    g.beginPath();
    g.arc(cx, cy, r * 0.64, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;

    // 6 machined hex bolts on the flange
    g.fillStyle = isFar ? '#475569' : '#cbd5e1';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      g.beginPath();
      g.arc(cx + Math.cos(a) * (r * 0.86), cy + Math.sin(a) * (r * 0.86), 2.8, 0, Math.PI * 2);
      g.fill();
    }

    // Center titanium axle cap with specular crescent
    const capGrad = g.createLinearGradient(cx - 12, cy - 12, cx + 12, cy + 12);
    capGrad.addColorStop(0, isFar ? '#64748b' : '#e2e8f0');
    capGrad.addColorStop(0.55, isFar ? '#273549' : '#475569');
    capGrad.addColorStop(1, '#0f172a');
    g.fillStyle = capGrad;
    g.beginPath();
    g.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
    g.fill();

    // Specular rim arc at top-left
    g.strokeStyle = isFar ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.52)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(cx, cy, r - 2.5, -Math.PI * 0.82, -Math.PI * 0.18);
    g.stroke();
  });

  const drawSize = radius * 2.4;
  ctx.drawImage(sprite, x - drawSize * 0.5, y - drawSize * 0.5, drawSize, drawSize);
}

/**
 * Draws a pre-baked sculpted 2.5D Industrial Quadruped Torso (Unitree B2 / Jueying style)
 * centered around local origin (0, 0) in side view (facing +X).
 */
export function drawQuadrupedChassisSprite(
  ctx: CanvasRenderingContext2D,
  accentHex = '#2dd4bf',
  bodyColor = '#1b2638',
  visorColor = '#fbbf24',
  time = 0
): void {
  const key = `quad_body_${accentHex}_${bodyColor}_${visorColor}`;
  const sprite = getOrBake(key, 240, 140, (g) => {
    const ox = 112;
    const oy = 84;

    // Armored dark underbelly skid plate
    const bellyGrad = g.createLinearGradient(0, oy - 6, 0, oy + 24);
    bellyGrad.addColorStop(0, '#1e293b');
    bellyGrad.addColorStop(1, '#070c14');
    g.fillStyle = bellyGrad;
    g.beginPath();
    g.roundRect(ox - 66, oy - 6, 134, 28, 10);
    g.fill();

    // Main sculpted multi-facet armored carbon chassis
    const shellGrad = g.createLinearGradient(0, oy - 38, 0, oy + 16);
    shellGrad.addColorStop(0, '#4a5f7a');
    shellGrad.addColorStop(0.24, bodyColor);
    shellGrad.addColorStop(0.72, '#0f1726');
    shellGrad.addColorStop(1, '#070b13');

    g.fillStyle = shellGrad;
    g.beginPath();
    g.moveTo(ox - 72, oy - 14);
    g.lineTo(ox - 48, oy - 34);
    g.lineTo(ox + 48, oy - 34);
    g.lineTo(ox + 82, oy - 12);
    g.lineTo(ox + 76, oy + 14);
    g.lineTo(ox - 64, oy + 14);
    g.closePath();
    g.fill();

    // Upper metallic armor bevel ridge (gives crisp 3D volume!)
    const ridgeGrad = g.createLinearGradient(ox - 46, oy - 34, ox + 52, oy - 14);
    ridgeGrad.addColorStop(0, 'rgba(226, 232, 240, 0.32)');
    ridgeGrad.addColorStop(0.55, 'rgba(148, 163, 184, 0.14)');
    ridgeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.1)');
    g.fillStyle = ridgeGrad;
    g.beginPath();
    g.moveTo(ox - 48, oy - 34);
    g.lineTo(ox + 48, oy - 34);
    g.lineTo(ox + 64, oy - 18);
    g.lineTo(ox - 54, oy - 18);
    g.closePath();
    g.fill();

    // Top specular hairline
    g.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(ox - 68, oy - 14);
    g.lineTo(ox - 48, oy - 33);
    g.lineTo(ox + 48, oy - 33);
    g.lineTo(ox + 78, oy - 12);
    g.stroke();

    // Recessed side cooling louvers + Hangzhou cyber-jade accent stripe
    g.fillStyle = '#070c14';
    g.beginPath();
    g.roundRect(ox - 34, oy - 16, 70, 20, 5);
    g.fill();
    g.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    g.lineWidth = 1.6;
    for (let lx = ox - 24; lx <= ox + 24; lx += 12) {
      g.beginPath();
      g.moveTo(lx, oy - 12);
      g.lineTo(lx - 4, oy + 1);
      g.stroke();
    }

    // Luminous cyber livery stripe
    g.fillStyle = accentHex;
    g.beginPath();
    g.roundRect(ox - 38, oy - 24, 78, 5, 2.5);
    g.fill();

    // Top 360° Solid-State LiDAR Turret Housing with glass dome specular highlight
    const turretGrad = g.createLinearGradient(0, oy - 54, 0, oy - 34);
    turretGrad.addColorStop(0, '#334155');
    turretGrad.addColorStop(0.5, '#0f172a');
    turretGrad.addColorStop(1, '#1e293b');
    g.fillStyle = turretGrad;
    g.strokeStyle = visorColor;
    g.lineWidth = 2.2;
    g.beginPath();
    g.roundRect(ox + 18, oy - 54, 34, 22, 7);
    g.fill();
    g.stroke();

    // Glassy optics lens band inside LiDAR turret
    g.fillStyle = '#030712';
    g.fillRect(ox + 21, oy - 48, 28, 10);
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    g.fillRect(ox + 23, oy - 47, 10, 3);

    // Front stereo depth-camera glass visor with bright amber optic
    g.fillStyle = '#040812';
    g.beginPath();
    g.roundRect(ox + 60, oy - 16, 18, 20, 4);
    g.fill();
    g.fillStyle = visorColor;
    g.beginPath();
    g.roundRect(ox + 66, oy - 13, 10, 14, 3);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.65)';
    g.fillRect(ox + 68, oy - 11, 3, 5);

    // Rear bumper handle & tail status LED
    g.strokeStyle = '#64748b';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(ox - 66, oy - 10);
    g.lineTo(ox - 76, oy - 10);
    g.lineTo(ox - 76, oy + 4);
    g.stroke();
    g.fillStyle = '#fb7185';
    g.fillRect(ox - 71, oy - 8, 4, 8);
  });

  // Draw at 0.5x scale so 2x supersampled sprite maps 1:1 to local logical coordinates!
  ctx.drawImage(sprite, -56, -42, 120, 70);

  // Tiny animated LiDAR scanner beam dot on top
  const scanX = 12 + ((Math.sin(time * 6) + 1) * 0.5) * 11;
  ctx.fillStyle = accentHex;
  ctx.fillRect(scanX - 2, -23, 4, 3.2);
}

/**
 * Draws a pre-baked 2x-supersampled sculpted 2.5D Humanoid Torso + Curved Obsidian Visor Helmet
 * centered around hip pivot (0, 0) in local humanoid space.
 */
export function drawHumanoidTorsoSprite(
  ctx: CanvasRenderingContext2D,
  accentHex = '#38d9ff',
  primary = '#e2ecf8',
  dark = '#1c2b42'
): void {
  const key = `hum_torso_${accentHex}_${primary}_${dark}`;
  const sprite = getOrBake(key, 120, 176, (g) => {
    const cx = 56;
    const hipY = 148;

    // Articulated carbon-titanium ribbed abdomen & pelvic block
    const waistGrad = g.createLinearGradient(cx - 22, 0, cx + 22, 0);
    waistGrad.addColorStop(0, '#0b1220');
    waistGrad.addColorStop(0.35, dark);
    waistGrad.addColorStop(0.72, '#3b4e69');
    waistGrad.addColorStop(1, '#090e18');
    g.fillStyle = waistGrad;
    g.beginPath();
    g.roundRect(cx - 20, hipY - 46, 40, 48, 10);
    g.fill();

    // Ribbed hydraulic waist seams
    g.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    g.lineWidth = 2;
    for (let wy = hipY - 36; wy <= hipY - 12; wy += 9) {
      g.beginPath();
      g.moveTo(cx - 16, wy);
      g.lineTo(cx + 16, wy);
      g.stroke();
    }

    // Sculpted Pearl-Titanium Armored Chest Cuirass
    const chestGrad = g.createLinearGradient(cx - 28, hipY - 82, cx + 30, hipY - 28);
    chestGrad.addColorStop(0, '#ffffff');
    chestGrad.addColorStop(0.32, primary);
    chestGrad.addColorStop(0.78, '#94a3b8');
    chestGrad.addColorStop(1, '#475569');
    g.fillStyle = chestGrad;
    g.beginPath();
    g.moveTo(cx - 26, hipY - 80);
    g.lineTo(cx + 28, hipY - 80);
    g.lineTo(cx + 32, hipY - 56);
    g.lineTo(cx + 20, hipY - 28);
    g.lineTo(cx - 20, hipY - 28);
    g.lineTo(cx - 26, hipY - 56);
    g.closePath();
    g.fill();

    // Chest armor bevel border & panel seam
    g.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 24, hipY - 78);
    g.lineTo(cx + 26, hipY - 78);
    g.stroke();

    // Recessed glowing chest arc core reactor
    g.fillStyle = '#070d18';
    g.beginPath();
    g.roundRect(cx - 6, hipY - 68, 26, 14, 6);
    g.fill();
    g.fillStyle = accentHex;
    g.beginPath();
    g.roundRect(cx - 2, hipY - 65, 18, 8, 4);
    g.fill();

    // Neck titanium servo column
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 8, hipY - 94, 16, 16);

    // Sculpted Aerodynamic Humanoid Head & Glossy Curved Obsidian Visor
    const headGrad = g.createLinearGradient(cx - 20, hipY - 126, cx + 22, hipY - 88);
    headGrad.addColorStop(0, '#ffffff');
    headGrad.addColorStop(0.35, primary);
    headGrad.addColorStop(0.85, '#94a3b8');
    headGrad.addColorStop(1, '#475569');
    g.fillStyle = headGrad;
    g.beginPath();
    g.ellipse(cx + 4, hipY - 104, 20, 24, 0.08, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    g.lineWidth = 1.8;
    g.stroke();

    // Curved Obsidian Glass Faceplate
    const visorGrad = g.createLinearGradient(cx + 2, hipY - 122, cx + 24, hipY - 88);
    visorGrad.addColorStop(0, '#1e293b');
    visorGrad.addColorStop(0.4, '#040812');
    visorGrad.addColorStop(1, '#0f172a');
    g.fillStyle = visorGrad;
    g.beginPath();
    g.ellipse(cx + 13, hipY - 104, 13, 17, 0.06, -Math.PI * 0.56, Math.PI * 0.56);
    g.fill();

    // Crisp glossy specular streak across the obsidian visor!
    g.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(cx + 11, hipY - 104, 10, -0.8, 0.25);
    g.stroke();

    // Side audio/IMU LED ear ring
    g.strokeStyle = accentHex;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, hipY - 104, 9, Math.PI * 0.65, Math.PI * 1.35);
    g.stroke();
  });

  ctx.drawImage(sprite, -28, -74, 60, 88);
}

/**
 * Draws a pre-baked 2x-supersampled Top-Down Industrial Quadruped Body
 * (used in 03 Huanglong Soccer, 04 Hubin Guide Dog, 06 Feilai Climb).
 */
export function drawQuadrupedTopChassisSprite(
  ctx: CanvasRenderingContext2D,
  accentHex = '#2dd4bf',
  bodyColor = '#152236',
  visorColor = '#fbbf24'
): void {
  const key = `quad_top_${accentHex}_${bodyColor}_${visorColor}`;
  const sprite = getOrBake(key, 128, 160, (g) => {
    const cx = 64;
    const cy = 80;

    // Soft cast shadow under chassis
    g.fillStyle = 'rgba(2, 6, 14, 0.55)';
    g.beginPath();
    g.roundRect(cx - 43, cy - 55, 86, 118, 24);
    g.fill();

    // Chamfered 3D metallic top armor shell
    const shellGrad = g.createLinearGradient(cx - 40, cy - 56, cx + 40, cy + 56);
    shellGrad.addColorStop(0, '#4a6280');
    shellGrad.addColorStop(0.28, bodyColor);
    shellGrad.addColorStop(0.78, '#0c1524');
    shellGrad.addColorStop(1, '#060a12');
    g.fillStyle = shellGrad;
    g.strokeStyle = accentHex;
    g.lineWidth = 3.2;
    g.beginPath();
    g.roundRect(cx - 40, cy - 56, 80, 112, 22);
    g.fill();
    g.stroke();

    // Specular beveled top edge
    g.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(cx - 24, cy - 53);
    g.lineTo(cx + 24, cy - 53);
    g.stroke();

    // Recessed carbon spine battery bay + machined heatsink fins
    g.fillStyle = '#070d18';
    g.beginPath();
    g.roundRect(cx - 20, cy - 30, 40, 68, 10);
    g.fill();
    g.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    g.lineWidth = 2;
    for (let fy = cy - 16; fy <= cy + 28; fy += 10) {
      g.beginPath();
      g.moveTo(cx - 14, fy);
      g.lineTo(cx + 14, fy);
      g.stroke();
    }

    // Accent dual racing stripes along left/right armor shoulders
    g.fillStyle = accentHex;
    g.fillRect(cx - 32, cy - 26, 4.5, 58);
    g.fillRect(cx + 27.5, cy - 26, 4.5, 58);

    // Front 360° LiDAR Glass Dome (-Y is forward head!)
    const domeGrad = g.createRadialGradient(cx - 4, cy - 44, 2, cx, cy - 40, 15);
    domeGrad.addColorStop(0, '#fef08a');
    domeGrad.addColorStop(0.45, visorColor);
    domeGrad.addColorStop(1, '#78350f');
    g.fillStyle = domeGrad;
    g.beginPath();
    g.arc(cx, cy - 40, 13.5, 0, Math.PI * 2);
    g.fill();

    // Dark center laser optic + specular glint
    g.fillStyle = '#090e18';
    g.beginPath();
    g.arc(cx, cy - 40, 6.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.beginPath();
    g.arc(cx - 3.5, cy - 44, 2.6, 0, Math.PI * 2);
    g.fill();

    // 4 Corner hip servo bolts
    g.fillStyle = '#cbd5e1';
    for (const [bx, by] of [
      [-32, -40],
      [32, -40],
      [-32, 40],
      [32, 40],
    ]) {
      g.beginPath();
      g.arc(cx + bx, cy + by, 3, 0, Math.PI * 2);
      g.fill();
    }
  });

  ctx.drawImage(sprite, -32, -40, 64, 80);
}

/**
 * Draws a pre-baked 2x-supersampled Volumetric 800V EV Battery Cell Module
 * in local coordinates starting at x = 0..length, y = -halfW..+halfW.
 */
export function drawBatteryCellSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  halfW: number,
  variant: 'hot-amber' | 'hot-red' | 'fresh-emerald' | 'bystander-warm',
  showGrabTab = false
): void {
  const key = `batt_${variant}_${showGrabTab ? 't' : 'n'}`;
  const sprite = getOrBake(key, 160, 64, (g) => {
    const cy = 32;
    const x0 = 20;
    const x1 = 148;
    const hw = 21;

    const grad = g.createLinearGradient(0, cy - hw, 0, cy + hw);
    if (variant === 'hot-red') {
      grad.addColorStop(0, '#fecaca');
      grad.addColorStop(0.22, '#ef4444');
      grad.addColorStop(0.68, '#991b1b');
      grad.addColorStop(1, '#450a0a');
    } else if (variant === 'hot-amber') {
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.24, '#f97316');
      grad.addColorStop(0.7, '#9a3412');
      grad.addColorStop(1, '#431407');
    } else if (variant === 'bystander-warm') {
      grad.addColorStop(0, '#fde68a');
      grad.addColorStop(0.26, '#d97706');
      grad.addColorStop(0.72, '#78350f');
      grad.addColorStop(1, '#3b1806');
    } else {
      grad.addColorStop(0, '#d1fae5');
      grad.addColorStop(0.24, '#10b981');
      grad.addColorStop(0.7, '#065f46');
      grad.addColorStop(1, '#022c22');
    }

    // Main cylindrical chamfered cell casing
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x0, cy - hw);
    g.lineTo(x1 - 14, cy - hw);
    g.lineTo(x1, cy - hw + 8);
    g.lineTo(x1, cy + hw - 8);
    g.lineTo(x1 - 14, cy + hw);
    g.lineTo(x0, cy + hw);
    g.closePath();
    g.fill();

    // Brushed metallic anode/cathode collar bands
    const bandGrad = g.createLinearGradient(0, cy - hw, 0, cy + hw);
    bandGrad.addColorStop(0, '#f8fafc');
    bandGrad.addColorStop(0.35, variant.startsWith('hot') ? '#fbbf24' : '#cbd5e1');
    bandGrad.addColorStop(0.8, '#475569');
    bandGrad.addColorStop(1, '#1e293b');
    g.fillStyle = bandGrad;
    g.fillRect(x0 + 24, cy - hw + 2, 13, hw * 2 - 4);
    g.fillRect(x0 + 68, cy - hw + 2, 13, hw * 2 - 4);

    // Glossy specular top light streak
    g.fillStyle = 'rgba(255, 255, 255, 0.36)';
    g.fillRect(x0 + 4, cy - hw + 4, x1 - x0 - 20, 4.5);

    // Subtle dark recessed vent ring
    g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    g.lineWidth = 2;
    g.strokeRect(x0 + 24, cy - hw + 2, 13, hw * 2 - 4);
    g.strokeRect(x0 + 68, cy - hw + 2, 13, hw * 2 - 4);

    // Protruding insulated gold-steel extraction pull-tab handle
    if (showGrabTab) {
      g.fillStyle = '#fde047';
      g.strokeStyle = '#78350f';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x0 - 15, cy - 11, 16, 22, 4);
      g.fill();
      g.stroke();
      g.fillStyle = '#1e293b';
      g.fillRect(x0 - 11, cy - 5, 6, 10);
    }
  });

  const scaleX = length / 128;
  const drawW = 160 * scaleX;
  const drawH = (halfW / 21) * 64;
  ctx.drawImage(sprite, x - 20 * scaleX, y - drawH * 0.5, drawW, drawH);
}

/**
 * Draws a pre-baked 2.5D Beveled 800V Insulated HV Busbar or Sliding Blast Shutter
 * with ceramic standoff clamps & metallic bevel highlights.
 */
export function drawBusbarPlateSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isShutter: boolean,
  label: string
): void {
  const rw = Math.max(16, Math.round(w));
  const rh = Math.max(16, Math.round(h));
  const key = `bus_${rw}_${rh}_${isShutter ? 's' : 'b'}`;

  const sprite = getOrBake(key, rw + 16, rh + 16, (g) => {
    const ox = 8;
    const oy = 8;

    // Outer ambient shadow
    g.fillStyle = 'rgba(2, 6, 14, 0.58)';
    g.beginPath();
    g.roundRect(ox - 2, oy + 4, rw + 4, rh + 2, 7);
    g.fill();

    // Beveled metallic insulated housing
    const baseGrad = g.createLinearGradient(ox, oy, ox, oy + rh);
    if (isShutter) {
      baseGrad.addColorStop(0, '#64748b');
      baseGrad.addColorStop(0.25, '#334155');
      baseGrad.addColorStop(0.8, '#1e293b');
      baseGrad.addColorStop(1, '#0f172a');
    } else {
      baseGrad.addColorStop(0, '#fb923c');
      baseGrad.addColorStop(0.22, '#c2410c');
      baseGrad.addColorStop(0.75, '#7c2d12');
      baseGrad.addColorStop(1, '#431407');
    }
    g.fillStyle = baseGrad;
    g.beginPath();
    g.roundRect(ox, oy, rw, rh, 6);
    g.fill();

    // Recessed hazard diagonal stripe band
    g.save();
    g.beginPath();
    g.roundRect(ox + 3, oy + 3, rw - 6, rh - 6, 4);
    g.clip();
    g.fillStyle = isShutter ? 'rgba(251, 191, 36, 0.24)' : 'rgba(15, 23, 42, 0.45)';
    for (let sx = -rh; sx < rw + rh; sx += 16) {
      g.beginPath();
      g.moveTo(ox + sx, oy + rh);
      g.lineTo(ox + sx + 8, oy + rh);
      g.lineTo(ox + sx + 8 + rh * 0.7, oy);
      g.lineTo(ox + sx + rh * 0.7, oy);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Specular top bevel edge
    g.strokeStyle = isShutter ? 'rgba(254, 240, 138, 0.55)' : 'rgba(255, 237, 213, 0.6)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(ox + 0.8, oy + 0.8, rw - 1.6, rh - 1.6, 5.5);
    g.stroke();

    // Ceramic standoff end-clamps with bolts
    if (rw >= 52) {
      g.fillStyle = '#1e293b';
      g.fillRect(ox + 4, oy + 4, 8, rh - 8);
      g.fillRect(ox + rw - 12, oy + 4, 8, rh - 8);
      g.fillStyle = '#cbd5e1';
      g.beginPath();
      g.arc(ox + 8, oy + rh * 0.5, 2.2, 0, Math.PI * 2);
      g.arc(ox + rw - 8, oy + rh * 0.5, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  });

  ctx.drawImage(sprite, x - 8, y - 8);

  // Crisp label nameplate inside dark centered recess
  if (w >= 54) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 18, 0.84)';
    ctx.beginPath();
    ctx.roundRect(x + 15, y + h * 0.5 - 9, w - 30, 18, 4);
    ctx.fill();
    ctx.fillStyle = isShutter ? '#fde68a' : '#ffedd5';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`⚡ ${label}`, x + w * 0.5, y + h * 0.5 + 3.5);
    ctx.textAlign = 'left';
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('闸', x + w * 0.5, y + h * 0.5 + 3.5);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

/**
 * Draws a sculpted 2.5D Robotic Foot / Shock-Absorber Paw Pad.
 */
export function drawMechaPaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  isFar = false,
  accentHex = '#2dd4bf'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = isFar ? '#0f172a' : '#1e293b';
  ctx.beginPath();
  ctx.ellipse(0, 1, radius * 1.35, radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isFar ? '#475569' : '#e2e8f0';
  ctx.beginPath();
  ctx.arc(0, -1, radius * 0.72, 0, Math.PI * 2);
  ctx.fill();
  if (!isFar) {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

export { clamp, drawAdditiveGlow };
