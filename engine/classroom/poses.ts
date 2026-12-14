import type { BehaviorId } from '../types';
import type { MaskId } from './director';

/**
 * A pose is a flat set of numbers so any two can be blended.
 * Angles in radians. +yaw = student's left, +pitch = down, +roll = tilt to student's left.
 * Hand targets are in desk space (student origin, facing -z), or torso space when *Body is 1.
 */
export interface Pose {
  lean: number; twist: number; roll: number; shrug: number; headYaw: number; headPitch: number; headRoll: number;
  rx: number; ry: number; rz: number; rBody: number; lx: number; ly: number; lz: number; lBody: number;
  elbows: number; tilt: number;
  paperX: number; paperY: number; paperZ: number; paperRot: number; paperPitch: number; paperFlip: number;
  book: number; pencil: number; eraser: number; smile: number; mouth: number; lids: number; brow: number;
}
export type PoseName = BehaviorId | MaskId | 'late' | 'work' | 'listen' | 'showWork' | 'faceTeacher' | 'handUp';

const sin = Math.sin;
const REST: Pose = {
  lean: 0.18, twist: 0, roll: 0, shrug: 0, headYaw: 0, headPitch: 0.3, headRoll: 0,
  rx: 0.1, ry: 0.765, rz: -0.4, rBody: 0, lx: -0.16, ly: 0.765, lz: -0.38, lBody: 0,
  elbows: 0, tilt: 0,
  paperX: 0, paperY: 0, paperZ: 0, paperRot: 0, paperPitch: 0, paperFlip: 0,
  book: 0, pencil: 1, eraser: 0, smile: 0, mouth: 0, lids: 0, brow: 0,
};
const pose = (p: Partial<Pose>): Pose => ({ ...REST, ...p });
/** 0..1 bump while u is inside [a, b], with soft edges. */
const bump = (u: number, a: number, b: number, soft = 0.08) => {
  const s = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
  return s((u - a) / soft) * s((b - u) / soft);
};
const cycle = (t: number, period: number) => (t % period) / period;
/** Writing: small strokes that travel right, then jump back for a new line. */
const write = (t: number, speed = 1) => {
  const line = cycle(t * speed, 3.2);
  return { rx: -0.07 + line * 0.17 + sin(t * 17 * speed) * 0.006, rz: -0.43 + sin(t * 13 * speed) * 0.012, ry: 0.765 };
};

/** s is the neighbor's side: 1 = right, -1 = left. */
export const POSES: Record<PoseName, (t: number, s: number) => Pose> = {
  work: (t) => {
    const look = bump(cycle(t, 19), 0.6, 0.72, 0.03);
    const think = bump(cycle(t, 13), 0.3, 0.5, 0.04);
    return pose({ ...write(t * (1 - think * 0.0), 0.8), lean: 0.2 - look * 0.1, headPitch: 0.42 - look * 0.5, headRoll: think * 0.12 });
  },
  listen: (t, s) => pose({ twist: -s * 0.35, headYaw: -s * 0.75, headPitch: 0.02, headRoll: sin(t * 1.4) * 0.06, smile: 0.6, lean: 0.08 }),
  /** a is the angle to the teacher (+ = student's left). Body and head share the turn; eyes up to a standing adult. */
  faceTeacher: (t, a) => {
    const turn = Math.max(-1.7, Math.min(1.7, a));
    return pose({ lean: 0.02, twist: turn * 0.45, headYaw: turn * 0.55, headPitch: -0.28 + sin(t * 1.3) * 0.02, headRoll: sin(t * 0.9) * 0.04,
      rx: 0.12, rz: -0.36, lx: -0.14, lz: -0.36, pencil: 0, smile: 0.35, mouth: 0.05 });
  },
  /** Asking for the teacher: arm straight up and held there, looking around for them. */
  handUp: (t) => pose({ lean: 0.04, headPitch: -0.12, headYaw: sin(t * 0.7) * 0.25, rx: 0.2, ry: 1.62 + sin(t * 2.2) * 0.012, rz: -0.12, pencil: 0, brow: 1, mouth: 0.05 }),
  showWork: (t) => pose({ lean: -0.12, roll: 0.55, headYaw: -0.3, headPitch: 0.1 + sin(t) * 0.02, rx: 0.3, rz: -0.3, lx: -0.32, lz: -0.3, pencil: 0 }),

  D1: (t) => pose({ lean: 0.34, roll: 0.14, headRoll: 0.5, headPitch: 0.42, shrug: -0.03, rx: 0.16 + Math.cos(t * 4.5) * 0.045, rz: -0.47 + sin(t * 4.5) * 0.045, lx: -0.25, lz: -0.3, smile: 0.6, lids: 0.3 }),
  D2: (t) => {
    const u = cycle(t, 7);
    const turn = bump(u, 0.06, 0.86, 0.12);
    const hands = Math.max(bump(u, 0.03, 0.22, 0.04), bump(u, 0.72, 0.92, 0.04));
    return pose({ lean: 0.26, roll: turn * 0.34, headRoll: turn * 0.55, headPitch: 0.42, paperRot: turn * 1.5,
      rx: 0.1 + hands * 0.1 + Math.cos(t * 5) * 0.03 * (1 - hands), rz: -0.44 + sin(t * 5) * 0.03 * (1 - hands) - hands * 0.07, lx: -0.2, lz: -0.4 + hands * 0.06, elbows: hands * 0.8, smile: 0.5 });
  },
  D3: (t) => {
    const up = bump(cycle(t, 13), 0.62, 0.86, 0.04);
    return pose({ lean: 0.3 - up * 0.24, headRoll: 0.35 * (1 - up), headPitch: 0.45 - up * 0.58, rx: 0.15 + Math.cos(t * 4) * 0.03 * (1 - up), rz: -0.46 + sin(t * 4) * 0.03 * (1 - up), lx: -0.24, lz: -0.3, smile: 0.3 });
  },
  D4: (t) => pose({ lean: 0.56, headPitch: 0.5, headRoll: -0.15, rx: -0.02 + sin(t * 11) * 0.06, rz: -0.5 + sin(t * 1.3) * 0.05, lx: -0.2, lz: -0.52, elbows: 0.8, smile: 0.5 }),

  L1: (t) => {
    const u = cycle(t, 4.2);
    const brush = bump(u, 0.66, 0.98, 0.05);
    const rub = sin(t * 19) * (1 - brush);
    return pose({ lean: 0.38, roll: rub * 0.035, headPitch: 0.5, shrug: 0.03 + rub * 0.008, rx: 0.02 + rub * 0.055 + brush * (0.05 + sin(t * 9) * 0.22), rz: -0.44 + brush * 0.04, ry: 0.765 + brush * 0.02, lx: -0.17, lz: -0.44, elbows: 0.6, pencil: 1 - brush, eraser: 1 - brush, brow: 1 });
  },
  L2: (t) => pose({ lean: 0.3, roll: 0.3, headRoll: 0.32, headPitch: -0.22 + sin(t * 0.7) * 0.015, headYaw: -0.08, lx: -0.17, ly: 0.53, lz: -0.1, lBody: 1, rx: 0.14, rz: -0.37, lids: 0.4, brow: 1 }),
  L3: (t, s) => {
    const look = bump(cycle(t, 4.4), 0.45, 0.72, 0.045);
    return pose({ lean: 0.2 + look * 0.1, roll: -s * look * 0.36, twist: -s * look * 0.25, headYaw: -s * look * 0.95, headPitch: 0.5 - look * 0.2, shrug: 0.03, rx: 0.1, lx: -0.14, brow: 1 });
  },
  /** Slumping, unsure: shoulders drop, pencil tapping, eyes on the page. No hand goes up on its own: a raised hand always comes with a notice. */
  L4: (t) => {
    const sink = bump(cycle(t, 6), 0.2, 0.8, 0.2);
    return pose({ lean: 0.3 + sink * 0.18, headPitch: 0.42 + sink * 0.15, headRoll: sin(t * 0.6) * 0.06, shrug: 0.03 + sink * 0.03,
      rx: 0.1, ry: 0.765 + Math.max(0, sin(t * 4)) * 0.03, rz: -0.42, lx: -0.17, lz: -0.42, pencil: 1, brow: 1, lids: 0.25 });
  },
  late: (t) => pose({ lean: 0.86 + sin(t * 1.1) * 0.012, headPitch: 0.45, headRoll: 0.5, rx: -0.14, rz: -0.36, lx: 0.14, lz: -0.31, elbows: 0.45, pencil: 0, lids: 1 }),

  /** Carl talking the pattern through under his breath, tapping each line he wrote. */
  S1: (t) => {
    const tap = Math.max(0, sin(t * 6)) * 0.05;
    return pose({ lean: 0.3, headPitch: 0.45, headRoll: sin(t * 0.8) * 0.06, rx: 0.08, ry: 0.765 + tap, rz: -0.44 + Math.floor(t / 1.6 % 4) * 0.03, lx: -0.2, lz: -0.4, pencil: 1, brow: 0.4, mouth: 0.1 + 0.25 * Math.abs(sin(t * 7)) });
  },
  /** Writing the pattern out in a sentence. */
  S2: (t) => pose({ ...write(t, 1.9), lean: 0.32, headPitch: 0.55, lx: -0.24, lz: -0.42, shrug: 0.015 }),
  /** Stuck where the rule should go: chin on a hand, pencil tapping the empty line. */
  S3: (t) => pose({ lean: 0.24, roll: -0.12, headRoll: -0.18, headPitch: 0.36, lx: -0.17, ly: 0.53, lz: -0.1, lBody: 1, rx: 0.12, ry: 0.765 + Math.max(0, sin(t * 5)) * 0.04, rz: -0.4, pencil: 1, brow: 1, lids: 0.2 }),
  S4: (t) => {
    const start = Math.min(1, t / 1.6);
    const push = bump(start, 0.05, 0.7, 0.2);
    const sat = Math.min(1, Math.max(0, (t - 1.3) / 0.8));
    const sigh = bump(cycle(t, 6), 0.75, 0.97, 0.1);
    return pose({ lean: push * 0.25 - sat * 0.3, headPitch: 0.15 - sigh * 0.25, headYaw: sat * 0.45, shrug: sigh * 0.06,
      paperZ: -0.11 * start, paperRot: -0.25 * start, rBody: sat, lBody: sat,
      rx: sat ? -0.15 : 0.08, ry: sat ? 0.24 : 0.765, rz: sat ? -0.2 : -0.4 - push * 0.1, lx: sat ? 0.15 : -0.08, ly: sat ? 0.19 : 0.765, lz: sat ? -0.23 : -0.4 - push * 0.1, pencil: 0, lids: 0.4, brow: -0.6, smile: -0.5 });
  },

  F1: (t) => pose({ tilt: 0.3 + sin(t * 1.5) * 0.05, lean: 0.02, headPitch: -0.12, headYaw: sin(t * 0.5) * 0.35, rx: 0.1, ry: 0.6, rz: 0.16, rBody: 1, lx: -0.1, ly: 0.6, lz: 0.16, lBody: 1, elbows: 1, pencil: 0, smile: 0.7 }),
  F2: (t) => {
    const hit = (o: number) => Math.max(0, sin(t * 15 + o)) * 0.12;
    return pose({ lean: 0.04, headYaw: sin(t * 0.9) * 0.9, headPitch: -0.02 + sin(t * 7.5) * 0.06, rx: 0.2, rz: -0.36, ry: 0.77 + hit(0), lx: -0.2, lz: -0.36, ly: 0.77 + hit(Math.PI), shrug: sin(t * 7.5) * 0.01, smile: 0.4 });
  },
  F3: (t, s) => pose({ lean: 0.16, roll: -s * 0.42, twist: -s * 0.4, headYaw: -s * 0.6, headPitch: 0.12 + sin(t * 5) * 0.05, headRoll: s * 0.18,
    paperX: s * 0.43, paperY: 0.2, paperZ: 0.04, paperPitch: 0.75, paperRot: -s * 0.35,
    ...(s > 0
      ? { rx: 0.36, ry: 0.9, rz: -0.34, lx: 0.2, ly: 0.98 + sin(t * 4) * 0.02, lz: -0.36 }
      : { lx: -0.36, ly: 0.9, lz: -0.34, rx: -0.2, ry: 0.98 + sin(t * 4) * 0.02, rz: -0.36 }),
    smile: 0.8, mouth: 0.15 + 0.35 * Math.abs(sin(t * 7)) }),
  F4: (t) => pose({ lean: 0.28, twist: 0.28, roll: 0.24, headRoll: 0.3, headPitch: 0.45, paperFlip: 1, paperRot: 0.5, rx: 0.06 + Math.cos(t * 3) * 0.09, rz: -0.46 + sin(t * 3) * 0.08, lx: -0.3, lz: -0.2, smile: 0.9, elbows: 0.4 }),

  pretendWriting: (t) => pose({ ...write(t, 1.1), lean: 0.3, headPitch: 0.5, shrug: 0.02, lx: -0.06, lz: -0.5 }),
  slideHomework: (t) => pose({ ...write(t, 1), lean: 0.26, headPitch: 0.45, book: 0, lx: -0.2 }),
  stopTalking: () => pose({ lean: 0.1, headPitch: 0.4, rx: 0.12, lx: -0.14, shrug: 0.015 }),
};

export const KEYS = Object.keys(REST) as (keyof Pose)[];
export function blend(out: Pose, a: Pose, b: Pose, k: number) {
  const e = k * k * (3 - 2 * k);
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * e;
}
export const restPose = () => ({ ...REST });
