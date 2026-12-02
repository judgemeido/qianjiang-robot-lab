import { clamp } from './canvas-utils';
import { drawAdditiveGlow } from './materials';
import {
  drawActuatorDrum,
  drawHumanoidTorsoSprite,
  drawMechaLink,
  drawMechaPaw,
  drawQuadrupedChassisSprite,
  drawQuadrupedTopChassisSprite,
} from './mecha-sprites';

/**
 * Analytic 2-Bone Inverse Kinematics & Articulated Embodied Robot Renderer Library
 * Renders realistic Hangzhou-inspired Humanoid Robots (G1/H1 silhouette),
 * Industrial Quadruped Robot Dogs (B2/Jueying silhouette), and 5-Finger Visuotactile Hands.
 */

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Analytic 2-bone IK solver in 2D space.
 * bendDir = 1 or -1 controls knee/elbow flexion direction.
 */
export function solveTwoBoneIK(
  hipX: number,
  hipY: number,
  targetX: number,
  targetY: number,
  l1: number,
  l2: number,
  bendDir: 1 | -1 = 1
): { knee: Vec2; foot: Vec2 } {
  const dx = targetX - hipX;
  const dy = targetY - hipY;
  const rawD = Math.hypot(dx, dy);
  const minD = Math.abs(l1 - l2) + 2;
  const maxD = l1 + l2 - 0.5;
  const d = clamp(rawD, minD, maxD);
  const baseAng = Math.atan2(dy, dx);

  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const angA = Math.acos(cosA);
  const kneeAng = baseAng + bendDir * angA;

  const kneeX = hipX + Math.cos(kneeAng) * l1;
  const kneeY = hipY + Math.sin(kneeAng) * l1;
  const footX = hipX + Math.cos(baseAng) * d;
  const footY = hipY + Math.sin(baseAng) * d;
  return {
    knee: { x: kneeX, y: kneeY },
    foot: { x: footX, y: footY },
  };
}

export interface QuadrupedSideOptions {
  x: number;
  y: number;
  pitch?: number;
  scale?: number;
  facing?: 1 | -1;
  /** 4 leg phases or normalized strides: [FL, FR, RL, RR] */
  legPhases?: [number, number, number, number];
  /** Optional explicit foot offsets relative to hip */
  crouch?: number; // 0..1
  strideLen?: number;
  liftHeight?: number;
  accent?: string;
  bodyColor?: string;
  visorColor?: string;
  showJointGlow?: boolean;
  time?: number;
}

export function drawQuadrupedSide(
  ctx: CanvasRenderingContext2D,
  opts: QuadrupedSideOptions
): void {
  const s = opts.scale ?? 1;
  const facing = opts.facing ?? 1;
  const pitch = opts.pitch ?? 0;
  const crouch = clamp(opts.crouch ?? 0, 0, 0.85);
  const strideLen = opts.strideLen ?? 24;
  const liftH = opts.liftHeight ?? 14;
  const accent = opts.accent ?? '#2dd4bf';
  const bodyColor = opts.bodyColor ?? '#1b2638';
  const visorColor = opts.visorColor ?? '#fbbf24';
  const phases = opts.legPhases ?? [0, Math.PI, Math.PI, 0];
  const t = opts.time ?? 0;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(facing * s, s);
  ctx.rotate(pitch);

  const hipFrontX = 24;
  const hipRearX = -24;
  const hipY = 4;
  const l1 = 22;
  const l2 = 23;
  const standH = 38 - crouch * 16;

  const drawLeg = (hx: number, phase: number, isFar: boolean, isFront: boolean) => {
    const swingX = Math.sin(phase) * strideLen;
    const lift = Math.max(0, Math.cos(phase)) * liftH;
    const fx = hx + swingX;
    const fy = hipY + standH - lift;
    const ik = solveTwoBoneIK(hx, hipY, fx, fy, l1, l2, isFront ? -1 : -1);

    // Pre-baked volumetric 2.5D armored upper thigh & lower shin (zero stick lines!)
    drawMechaLink(
      ctx,
      hx,
      hipY,
      ik.knee.x,
      ik.knee.y,
      isFar ? 4.4 : 5.6,
      isFar ? 'quad-far' : 'quad-upper',
      isFar ? undefined : accent
    );
    drawMechaLink(
      ctx,
      ik.knee.x,
      ik.knee.y,
      ik.foot.x,
      ik.foot.y,
      isFar ? 3.4 : 4.2,
      isFar ? 'quad-far' : 'quad-lower',
      isFar ? undefined : accent
    );
    drawMechaPaw(ctx, ik.foot.x, ik.foot.y, isFar ? 3.5 : 4.4, isFar, accent);
    drawActuatorDrum(ctx, ik.knee.x, ik.knee.y, isFar ? 4.2 : 5.2, accent, isFar);
  };

  // Far legs first for crisp 2.5D depth
  drawLeg(hipRearX, phases[3], true, false);
  drawLeg(hipFrontX, phases[1], true, true);

  // Sculpted 2x pre-baked Unitree B2 / Jueying volumetric armored quadruped chassis!
  drawQuadrupedChassisSprite(ctx, accent, bodyColor, visorColor, t);
  if (opts.showJointGlow) {
    drawAdditiveGlow(ctx, 36, -3, 16, '251, 191, 36', 0.48);
  }

  // Near legs
  drawLeg(hipRearX, phases[2], false, false);
  drawLeg(hipFrontX, phases[0], false, true);

  // Volumetric machined QDD hip actuator drums with 6 hex bolts!
  for (const hx of [hipRearX, hipFrontX]) {
    drawActuatorDrum(ctx, hx, hipY, 7.6, accent, false);
  }

  ctx.restore();
}

export interface HumanoidSidePose {
  x: number;
  y: number; // ground contact baseline
  scale?: number;
  facing?: 1 | -1;
  torsoLean?: number;
  crouch?: number; // 0..1
  /** Relative limb target offsets from shoulder/hip in local space */
  frontHand?: Vec2;
  backHand?: Vec2;
  frontFoot?: Vec2;
  backFoot?: Vec2;
  accent?: string;
  armorPrimary?: string;
  armorDark?: string;
  weaponGlow?: string;
  isParryFlash?: boolean;
  isOverheated?: boolean;
}

export function drawHumanoidSide(
  ctx: CanvasRenderingContext2D,
  pose: HumanoidSidePose
): void {
  const s = pose.scale ?? 1;
  const facing = pose.facing ?? 1;
  const crouch = clamp(pose.crouch ?? 0, 0, 0.7);
  const lean = pose.torsoLean ?? 0;
  const accent = pose.accent ?? '#38d9ff';
  const primary = pose.armorPrimary ?? '#e2ecf8';
  const dark = pose.armorDark ?? '#1c2b42';

  const hipX = 0;
  const hipY = -56 + crouch * 18;
  const shoulderX = Math.sin(lean) * 34;
  const shoulderY = hipY - Math.cos(lean) * 34;

  const frontFoot = pose.frontFoot ?? { x: 16, y: 0 };
  const backFoot = pose.backFoot ?? { x: -16, y: 0 };
  const frontHand = pose.frontHand ?? { x: shoulderX + 24, y: shoulderY + 12 };
  const backHand = pose.backHand ?? { x: shoulderX - 10, y: shoulderY + 16 };

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(facing * s, s);

  if (pose.isParryFlash) {
    drawAdditiveGlow(ctx, shoulderX + 18, shoulderY + 8, 52, '45, 212, 191', 0.65);
  }
  if (pose.isOverheated) {
    drawAdditiveGlow(ctx, 0, hipY - 16, 44, '251, 113, 133', 0.5);
  }

  const drawLimb = (
    ax: number,
    ay: number,
    tx: number,
    ty: number,
    l1: number,
    l2: number,
    bend: 1 | -1,
    thick: number,
    isFar: boolean,
    isLeg: boolean
  ) => {
    const ik = solveTwoBoneIK(ax, ay, tx, ty, l1, l2, bend);
    const theme = isFar ? 'titanium-far' : 'titanium-front';
    drawMechaLink(ctx, ax, ay, ik.knee.x, ik.knee.y, thick * 0.72, theme, isFar ? undefined : accent);
    drawMechaLink(
      ctx,
      ik.knee.x,
      ik.knee.y,
      ik.foot.x,
      ik.foot.y,
      thick * 0.62,
      isFar ? 'titanium-far' : 'heavy-cyan',
      isFar ? undefined : accent
    );
    drawActuatorDrum(ctx, ik.knee.x, ik.knee.y, thick * 0.58, accent, isFar);

    if (isLeg) {
      // Sculpted armored foot plate with specular bevel
      ctx.fillStyle = isFar ? '#1e293b' : '#e2e8f0';
      ctx.strokeStyle = isFar ? '#0f172a' : '#475569';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(ik.foot.x - 6, ik.foot.y - 4.5, 19, 6.5, 3);
      ctx.fill();
      ctx.stroke();
    } else {
      // Armored gauntlet with glowing energy emitter
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(ik.foot.x, ik.foot.y, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pose.weaponGlow ?? accent;
      ctx.beginPath();
      ctx.arc(ik.foot.x + 1, ik.foot.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Back arm & back leg
  drawLimb(shoulderX, shoulderY, backHand.x, backHand.y, 20, 20, 1, 6.2, true, false);
  drawLimb(hipX, hipY, backFoot.x, backFoot.y, 29, 29, -1, 8.2, true, true);

  // Pre-baked sculpted 2.5D Pearl-Titanium Humanoid Torso & Obsidian Visor Helmet!
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(lean);
  drawHumanoidTorsoSprite(ctx, accent, primary, dark);
  ctx.restore();

  // Front leg & front arm
  drawLimb(hipX, hipY, frontFoot.x, frontFoot.y, 29, 29, -1, 8.6, false, true);
  drawLimb(shoulderX, shoulderY, frontHand.x, frontHand.y, 20, 20, 1, 6.8, false, false);

  // Volumetric Shoulder QDD Actuator Drum
  drawActuatorDrum(ctx, shoulderX, shoulderY, 5.8, accent, false);

  ctx.restore();
}

/**
 * Top-down / cliff-face 4-limb articulated quadruped where each foot sits at an exact world coordinate.
 */
export function drawQuadrupedTopLimbs(
  ctx: CanvasRenderingContext2D,
  bodyX: number,
  bodyY: number,
  bodyAngle: number,
  feet: [Vec2, Vec2, Vec2, Vec2], // [FL, FR, RL, RR]
  activeFootIdx: number,
  accent = '#2dd4bf',
  scale = 1
): void {
  const cos = Math.cos(bodyAngle);
  const sin = Math.sin(bodyAngle);
  const toWorld = (lx: number, ly: number): Vec2 => ({
    x: bodyX + (lx * cos - ly * sin) * scale,
    y: bodyY + (lx * sin + ly * cos) * scale,
  });

  // Hip anchor positions on chassis (local space: -Y is head/up, +Y is tail/down)
  const hips: Vec2[] = [
    toWorld(-18, -22), // FL
    toWorld(18, -22),  // FR
    toWorld(-18, 22),  // RL
    toWorld(18, 22),   // RR
  ];
  const bendDirs: (1 | -1)[] = [-1, 1, 1, -1];
  const l1 = 36 * scale;
  const l2 = 38 * scale;

  ctx.save();
  // Draw 4 Volumetric 2.5D IK legs
  for (let i = 0; i < 4; i++) {
    const h = hips[i];
    const f = feet[i];
    const ik = solveTwoBoneIK(h.x, h.y, f.x, f.y, l1, l2, bendDirs[i]);
    const isSel = i === activeFootIdx;

    drawMechaLink(
      ctx,
      h.x,
      h.y,
      ik.knee.x,
      ik.knee.y,
      (isSel ? 5.2 : 4.4) * scale,
      isSel ? 'heavy-emerald' : 'quad-upper',
      isSel ? '#fbbf24' : accent
    );
    drawMechaLink(
      ctx,
      ik.knee.x,
      ik.knee.y,
      ik.foot.x,
      ik.foot.y,
      (isSel ? 4.2 : 3.6) * scale,
      isSel ? 'heavy-cyan' : 'quad-lower',
      isSel ? '#fbbf24' : accent
    );
    drawActuatorDrum(ctx, ik.knee.x, ik.knee.y, 4.8 * scale, isSel ? '#fbbf24' : accent, false);

    // Micro-spine climbing claw pad
    drawMechaPaw(ctx, ik.foot.x, ik.foot.y, (isSel ? 6.0 : 4.6) * scale, false, isSel ? '#fbbf24' : accent);
    if (isSel) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ik.foot.x, ik.foot.y, 11 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Sculpted 2x pre-baked top-down quadruped armored chassis!
  ctx.translate(bodyX, bodyY);
  ctx.rotate(bodyAngle);
  ctx.scale(scale, scale);
  drawQuadrupedTopChassisSprite(ctx, accent, '#18283e', '#fbbf24');

  ctx.restore();
}

/**
 * Draws an articulated 5-finger Visuotactile Dexterous Robotic Hand (for Longjing Tea Picking)
 */
export function drawDexterousHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pinchRatio: number, // 0 = open, 1 = tight pinch
  forceN: number,     // 0..2.5 N
  sweetMin = 0.55,
  sweetMax = 1.25
): void {
  const p = clamp(pinchRatio, 0, 1);
  const inSweet = forceN >= sweetMin && forceN <= sweetMax;
  const overload = forceN > sweetMax;
  const tipColor = overload ? '#fb7185' : inSweet ? '#34d399' : '#38d9ff';

  ctx.save();
  ctx.translate(x, y);

  // Robotic wrist cuff (coming from upper-right ergonomic angle)
  ctx.fillStyle = '#18263b';
  ctx.strokeStyle = 'rgba(148, 214, 255, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(18, -22, 34, 44, 10);
  ctx.fill();
  ctx.stroke();

  // Glowing force telemetry LED bar on wrist
  ctx.fillStyle = tipColor;
  ctx.fillRect(26, -12, 18, 4);

  // Articulated thumb (upper) and index+middle opposition fingers (lower)
  const spread = (1 - p) * 24 + 5;

  // Upper Thumb
  ctx.strokeStyle = '#dce7f5';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(22, -10);
  ctx.lineTo(4, -spread - 8);
  ctx.lineTo(-10, -spread * 0.48);
  ctx.stroke();

  // Lower Index + Middle fingers
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(22, 10);
  ctx.lineTo(4, spread + 8);
  ctx.lineTo(-10, spread * 0.48);
  ctx.stroke();

  // Subtle curled ring/pinky fingers for 5-finger visual fidelity
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(24, 16);
  ctx.lineTo(10, 26);
  ctx.lineTo(2, 18);
  ctx.stroke();

  // Visuotactile GelSight silicone fingertip pads (glowing with live force color!)
  for (const ty of [-spread * 0.48, spread * 0.48]) {
    ctx.fillStyle = tipColor;
    ctx.beginPath();
    ctx.arc(-11, ty, 5.2, 0, Math.PI * 2);
    ctx.fill();
    drawAdditiveGlow(ctx, -11, ty, inSweet ? 18 : 12, overload ? '251,113,133' : inSweet ? '52,211,153' : '56,217,255', 0.55);
  }

  // Knuckle servo dots
  ctx.fillStyle = '#0a1322';
  for (const [kx, ky] of [
    [4, -spread - 8],
    [4, spread + 8],
  ]) {
    ctx.beginPath();
    ctx.arc(kx, ky, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tipColor;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  ctx.restore();
}
