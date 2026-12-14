import config from '../config/classroom.json';

export interface Point { x: number; z: number }
export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }

/** The board is on the -z wall. Students face -z. */
export const ROOM = { minX: -5, maxX: 5, minZ: -6, maxZ: 5.3, height: 3.1 };
export const DESK = { width: 0.76, depth: 0.56, height: 0.72 };
/** Student origin sits this far behind the desk center. */
export const SEAT_OFFSET = 0.5;
export const PAPER = { width: 0.27, height: 0.382, z: -0.46 };

const COL = 1.75;
const ROW = 1.95;

/** Desk centers, front row first. */
export const SEATS: Point[] = Array.from({ length: config.rows * config.columns }, (_, i) => ({
  x: ((i % config.columns) - (config.columns - 1) / 2) * COL,
  z: -2.6 + Math.floor(i / config.columns) * ROW,
}));

/** Which side the nearest neighbor is on: 1 = student's right (+x), -1 = left. */
export const neighborSide = (seat: number): 1 | -1 => (seat % config.columns === config.columns - 1 ? -1 : 1);
export const neighborSeat = (seat: number) => seat + neighborSide(seat);

export const TEACHER_DESK: Box = { minX: -4.5, maxX: -2.9, minZ: -5.1, maxZ: -4.3 };
export const OBSTACLES: Box[] = [
  ...SEATS.map((s) => ({ minX: s.x - 0.39, maxX: s.x + 0.39, minZ: s.z - 0.29, maxZ: s.z + 0.86 })),
  TEACHER_DESK,
  { minX: -5, maxX: -4.6, minZ: 2.2, maxZ: 4.6 }, // bookshelf
];
const RADIUS = config.teacherRadius;

export function blocked(x: number, z: number, r = RADIUS) {
  if (x < ROOM.minX + r || x > ROOM.maxX - r || z < ROOM.minZ + r || z > ROOM.maxZ - r) return true;
  return OBSTACLES.some((b) => {
    const dx = x - Math.max(b.minX, Math.min(b.maxX, x));
    const dz = z - Math.max(b.minZ, Math.min(b.maxZ, z));
    return dx * dx + dz * dz < r * r;
  });
}

/** Moves with sliding: each axis is tried on its own. */
export function slide(from: Point, dx: number, dz: number): Point {
  const x = blocked(from.x + dx, from.z) ? from.x : from.x + dx;
  const z = blocked(x, from.z + dz) ? from.z : from.z + dz;
  return { x, z };
}

function clearLine(a: Point, b: Point) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
  for (let i = 1; i <= steps; i++) if (blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
  return true;
}

const CELL = 0.175;
const W = Math.floor((ROOM.maxX - ROOM.minX) / CELL) + 1;
const H = Math.floor((ROOM.maxZ - ROOM.minZ) / CELL) + 1;
const center = (i: number): Point => ({ x: ROOM.minX + (i % W) * CELL, z: ROOM.minZ + Math.floor(i / W) * CELL });
const free = Array.from({ length: W * H }, (_, i) => { const p = center(i); return !blocked(p.x, p.z); });

function nearestFree(p: Point): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < free.length; i++) {
    if (!free[i]) continue;
    const c = center(i);
    const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** A* around the desks, then straightened. A blocked target walks to the closest open spot. */
export function findPath(from: Point, to: Point): Point[] {
  const start = nearestFree(from);
  const goal = nearestFree(to);
  const g = new Map<number, number>([[start, 0]]);
  const parent = new Map<number, number>();
  const open = new Set([start]);
  const goalP = center(goal);
  const h = (i: number) => { const c = center(i); return Math.hypot(c.x - goalP.x, c.z - goalP.z) / CELL; };
  while (open.size) {
    let cur = -1;
    let best = Infinity;
    for (const i of open) { const f = g.get(i)! + h(i); if (f < best) { best = f; cur = i; } }
    if (cur === goal) break;
    open.delete(cur);
    const cx = cur % W;
    const cz = Math.floor(cur / W);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx;
      const nz = cz + dz;
      if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ni = nz * W + nx;
      if (!free[ni] || (dx && dz && (!free[cz * W + nx] || !free[nz * W + cx]))) continue;
      const cost = g.get(cur)! + Math.hypot(dx, dz);
      if (cost < (g.get(ni) ?? Infinity)) { g.set(ni, cost); parent.set(ni, cur); open.add(ni); }
    }
  }
  if (goal !== start && !parent.has(goal)) return [];
  const cells = [goal];
  while (cells[0] !== start) cells.unshift(parent.get(cells[0])!);
  const pts = cells.map(center);
  if (!blocked(to.x, to.z)) pts.push(to);
  const out: Point[] = [];
  let at = from;
  for (let i = 0; i < pts.length; ) {
    let j = pts.length - 1;
    while (j > i && !clearLine(at, pts[j])) j--;
    out.push(pts[j]);
    at = pts[j];
    i = j + 1;
  }
  return out;
}
