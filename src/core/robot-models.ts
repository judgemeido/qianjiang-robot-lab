import { clamp } from './canvas-utils';
import { drawAdditiveGlow } from './materials';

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
    // Quadruped knees bend backward (-1) in standard X-configuration or elbow-back
    const ik = solveTwoBoneIK(hx, hipY, fx, fy, l1, l2, isFront ? -1 : -1);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Upper thigh (carbon titanium)
    ctx.strokeStyle = isFar ? '#152031' : '#31425b';
    ctx.lineWidth = isFar ? 6.5 : 8;
    ctx.beginPath();
    ctx.moveTo(hx, hipY);
    ctx.lineTo(ik.knee.x, ik.knee.y);
    ctx.stroke();

    // Lower shin
    ctx.strokeStyle = isFar ? '#1e2c42' : '#4a607f';
    ctx.lineWidth = isFar ? 4.5 : 5.5;
    ctx.beginPath();
    ctx.moveTo(ik.knee.x, ik.knee.y);
    ctx.lineTo(ik.foot.x, ik.foot.y);
    ctx.stroke();

    // Rubber foot pad
    ctx.fillStyle = isFar ? '#0f172a' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(ik.foot.x, ik.foot.y, isFar ? 3.5 : 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Joint actuator ring
    ctx.fillStyle = '#0a1220';
    ctx.beginPath();
    ctx.arc(ik.knee.x, ik.knee.y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isFar ? 'rgba(45,212,191,0.35)' : accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  // Far legs first for crisp 2.5D depth
  drawLeg(hipRearX, phases[3], true, false);
  drawLeg(hipFrontX, phases[1], true, true);

  // Chassis underbelly
  ctx.fillStyle = '#0e1624';
  ctx.beginPath();
  ctx.roundRect(-30, -4, 62, 14, 5);
  ctx.fill();

  // Main armored carbon torso (chamfered industrial Jueying/B2 silhouette)
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = 'rgba(148, 214, 255, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-34, -8);
  ctx.lineTo(-22, -16);
  ctx.lineTo(24, -16);
  ctx.lineTo(39, -6);
  ctx.lineTo(36, 7);
  ctx.lineTo(-30, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent livery stripe (Hangzhou Cyber-Jade)
  ctx.fillStyle = accent;
  ctx.fillRect(-18, -11, 36, 3.2);

  // Top 360° Solid-State LiDAR turret
  ctx.fillStyle = '#111b2b';
  ctx.strokeStyle = visorColor;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(10, -25, 16, 10, 4);
  ctx.fill();
  ctx.stroke();
  const scanX = 12 + ((Math.sin(t * 6) + 1) * 0.5) * 12;
  ctx.fillStyle = accent;
  ctx.fillRect(scanX - 2, -22, 4, 3);

  // Front depth-camera visor
  ctx.fillStyle = visorColor;
  ctx.beginPath();
  ctx.roundRect(32, -7, 6, 8, 2);
  ctx.fill();
  if (opts.showJointGlow) {
    drawAdditiveGlow(ctx, 36, -3, 14, '251, 191, 36', 0.45);
  }

  // Near legs
  drawLeg(hipRearX, phases[2], false, false);
  drawLeg(hipFrontX, phases[0], false, true);

  // Hip motor housings (QDD drums)
  for (const hx of [hipRearX, hipFrontX]) {
    ctx.fillStyle = '#0c1524';
    ctx.beginPath();
    ctx.arc(hx, hipY, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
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
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Upper segment
    ctx.strokeStyle = isFar ? '#475569' : primary;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ik.knee.x, ik.knee.y);
    ctx.stroke();

    // Lower segment
    ctx.strokeStyle = isFar ? '#334155' : '#cbd5e1';
    ctx.lineWidth = thick * 0.84;
    ctx.beginPath();
    ctx.moveTo(ik.knee.x, ik.knee.y);
    ctx.lineTo(ik.foot.x, ik.foot.y);
    ctx.stroke();

    // Joint actuator ring
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(ik.knee.x, ik.knee.y, thick * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isFar ? 'rgba(56,217,255,0.4)' : accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (isLeg) {
      // Foot plate
      ctx.fillStyle = isFar ? '#1e293b' : '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(ik.foot.x - 6, ik.foot.y - 4, 18, 6, 3);
      ctx.fill();
    } else {
      // Hand gauntlet
      ctx.fillStyle = pose.weaponGlow ?? accent;
      ctx.beginPath();
      ctx.arc(ik.foot.x, ik.foot.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Back arm & back leg
  drawLimb(shoulderX, shoulderY, backHand.x, backHand.y, 20, 20, 1, 6.2, true, false);
  drawLimb(hipX, hipY, backFoot.x, backFoot.y, 29, 29, -1, 8.2, true, true);

  // Torso core (carbon waist + pearl titanium chest plate)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(lean);
  // Carbon abdomen
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-9, -20, 18, 22, 5);
  ctx.fill();
  // Armored chest
  ctx.fillStyle = primary;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12, -38);
  ctx.lineTo(13, -38);
  ctx.lineTo(10, -14);
  ctx.lineTo(-10, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing chest arc core
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-2, -31, 10, 5, 2.5);
  ctx.fill();

  // Head & curved obsidian visor (Unitree G1 style)
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(2, -50, 9.5, 11.5, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#070e1a';
  ctx.beginPath();
  ctx.ellipse(6.5, -50, 6.2, 8.2, 0.06, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -50, 4.5, Math.PI * 0.65, Math.PI * 1.35);
  ctx.stroke();
  ctx.restore();

  // Front leg & front arm
  drawLimb(hipX, hipY, frontFoot.x, frontFoot.y, 29, 29, -1, 8.6, false, true);
  drawLimb(shoulderX, shoulderY, frontHand.x, frontHand.y, 20, 20, 1, 6.8, false, false);

  // Shoulder actuator ring
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(shoulderX, shoulderY, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.stroke();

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
  // Draw 4 IK legs
  for (let i = 0; i < 4; i++) {
    const h = hips[i];
    const f = feet[i];
    const ik = solveTwoBoneIK(h.x, h.y, f.x, f.y, l1, l2, bendDirs[i]);
    const isSel = i === activeFootIdx;

    ctx.lineCap = 'round';
    ctx.strokeStyle = isSel ? accent : '#39506e';
    ctx.lineWidth = (isSel ? 7 : 5.8) * scale;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(ik.knee.x, ik.knee.y);
    ctx.stroke();

    ctx.strokeStyle = isSel ? '#99f6e4' : '#647d9e';
    ctx.lineWidth = (isSel ? 5 : 4.2) * scale;
    ctx.beginPath();
    ctx.moveTo(ik.knee.x, ik.knee.y);
    ctx.lineTo(ik.foot.x, ik.foot.y);
    ctx.stroke();

    // Knee servo dot
    ctx.fillStyle = '#09111f';
    ctx.beginPath();
    ctx.arc(ik.knee.x, ik.knee.y, 4.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isSel ? '#fbbf24' : accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Micro-spine climbing claw pad
    ctx.fillStyle = isSel ? '#fbbf24' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(ik.foot.x, ik.foot.y, (isSel ? 6.2 : 4.8) * scale, 0, Math.PI * 2);
    ctx.fill();
    if (isSel) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ik.foot.x, ik.foot.y, 11 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Chassis body
  ctx.translate(bodyX, bodyY);
  ctx.rotate(bodyAngle);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#152236';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-20, -28, 40, 56, 12);
  ctx.fill();
  ctx.stroke();

  // Carbon center spine & amber LiDAR dome at head (-Y)
  ctx.fillStyle = '#0c1524';
  ctx.beginPath();
  ctx.roundRect(-10, -18, 20, 34, 6);
  ctx.fill();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, -21, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#09111e';
  ctx.beginPath();
  ctx.arc(0, -21, 3.2, 0, Math.PI * 2);
  ctx.fill();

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
