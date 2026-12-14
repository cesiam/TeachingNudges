import config from '../config/classroom.json';
import { ROOM, SEATS, type Point } from './layout';

/** Street-view style stopping points: along every aisle, beside each desk, and where rows can be crossed. */
export interface Stop extends Point { id: number; next: number[] }

const { columns, rows } = config;
const colXs = SEATS.slice(0, columns).map((s) => s.x);
const gap = colXs[1] - colXs[0];
const xs = [colXs[0] - gap / 2 + 0.1, ...colXs.slice(1).map((x) => x - gap / 2), colXs[columns - 1] + gap / 2 - 0.1];
const rowZs = Array.from({ length: rows }, (_, r) => SEATS[r * columns].z);
const zs = [rowZs[0] - 1, ...rowZs.flatMap((z) => [z + 0.2, z + 1.26])];
const crossing = (zi: number) => zi % 2 === 0;

export const STOPS: Stop[] = zs.flatMap((z, zi) =>
  xs.map((x, xi) => {
    const id = zi * xs.length + xi;
    const next: number[] = [];
    if (zi > 0) next.push(id - xs.length);
    if (zi < zs.length - 1) next.push(id + xs.length);
    if (crossing(zi) && xi > 0) next.push(id - 1);
    if (crossing(zi) && xi < xs.length - 1) next.push(id + 1);
    return { id, x, z, next };
  }),
);
/** A spot in front of the board, joined to the front row. */
const front: Stop = { id: STOPS.length, x: 0, z: ROOM.minZ + 1.1, next: [2, 3] };
STOPS.push(front);
for (const n of front.next) STOPS[n].next.push(front.id);

export const START = front;
export const nearestStop = (p: Point): Stop =>
  STOPS.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));

/** The neighboring stop closest to a heading, if one is roughly that way. */
export function stopToward(from: Point, yaw: number): Stop | null {
  const here = nearestStop(from);
  let best: Stop | null = null;
  let bestDot = 0.55;
  for (const id of here.next) {
    const s = STOPS[id];
    const d = Math.hypot(s.x - from.x, s.z - from.z) || 1;
    const dot = (-Math.sin(yaw) * (s.x - from.x) - Math.cos(yaw) * (s.z - from.z)) / d;
    if (dot > bestDot) { bestDot = dot; best = s; }
  }
  return best;
}
