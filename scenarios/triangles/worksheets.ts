import type { WorksheetPage } from '../../engine/scenario';
import { wrapText } from '../../engine/classroom/textures';
import content from './content.json';
import { stateFor } from './persona';

type Ctx = CanvasRenderingContext2D;
type DrawFigure = (ctx: Ctx, w: number, h: number) => void;
const PENCIL = '#39404f';

function hand(ctx: Ctx, text: string, x: number, y: number, size = 62, tilt = -0.015, color = PENCIL) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.font = `${size}px "Patrick Hand"`;
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
function pencil(ctx: Ctx, width = 5) {
  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
}
function smudge(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(90,96,110,${0.05 + (i % 4) * 0.025})`;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo((i * 37) % w, (i * 23) % h);
    ctx.lineTo(((i * 37) % w) + 90, ((i * 23) % h) - 22);
    ctx.stroke();
  }
  ctx.restore();
}
function star(ctx: Ctx, x: number, y: number, r: number) {
  pencil(ctx);
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.stroke();
}
function cat(ctx: Ctx, x: number, y: number, s: number) {
  pencil(ctx);
  ctx.beginPath();
  ctx.arc(x, y, s, 0, 7);
  ctx.moveTo(x - s * 0.9, y - s * 0.45); ctx.lineTo(x - s * 0.75, y - s * 1.45); ctx.lineTo(x - s * 0.2, y - s);
  ctx.moveTo(x + s * 0.9, y - s * 0.45); ctx.lineTo(x + s * 0.75, y - s * 1.45); ctx.lineTo(x + s * 0.2, y - s);
  ctx.moveTo(x - s * 0.1, y + s * 0.1); ctx.lineTo(x + s * 0.1, y + s * 0.1); ctx.lineTo(x, y + s * 0.22); ctx.closePath();
  for (const d of [-1, 1]) for (const k of [0.1, 0.3]) { ctx.moveTo(x + d * s * 0.4, y + s * k); ctx.lineTo(x + d * s * 1.3, y + s * (k * 1.6 - 0.1)); }
  ctx.stroke();
  ctx.fillStyle = PENCIL;
  for (const d of [-0.35, 0.35]) { ctx.beginPath(); ctx.arc(x + d * s, y - s * 0.15, s * 0.1, 0, 7); ctx.fill(); }
}
function rocket(ctx: Ctx, x: number, y: number, s: number) {
  pencil(ctx);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.4, y + s); ctx.lineTo(x - s * 0.4, y - s * 0.2); ctx.quadraticCurveTo(x, y - s * 1.6, x + s * 0.4, y - s * 0.2); ctx.lineTo(x + s * 0.4, y + s); ctx.closePath();
  ctx.moveTo(x - s * 0.4, y + s * 0.3); ctx.lineTo(x - s * 0.9, y + s * 1.1); ctx.lineTo(x - s * 0.4, y + s);
  ctx.moveTo(x + s * 0.4, y + s * 0.3); ctx.lineTo(x + s * 0.9, y + s * 1.1); ctx.lineTo(x + s * 0.4, y + s);
  ctx.moveTo(x + s * 0.2, y - s * 0.1); ctx.arc(x, y - s * 0.1, s * 0.2, 0, 7);
  ctx.moveTo(x - s * 0.25, y + s * 1.1); ctx.lineTo(x, y + s * 1.9); ctx.lineTo(x + s * 0.25, y + s * 1.1);
  ctx.stroke();
}

/** Printed part, shared by every student. Returns where writing can start. */
function printed(ctx: Ctx, w: number, name: string, drawFigure: DrawFigure) {
  const { problem } = content;
  ctx.fillStyle = '#151515';
  ctx.font = '40px Andika';
  ctx.fillText('Name', 70, 92);
  ctx.fillRect(190, 98, 400, 2);
  hand(ctx, name, 205, 90, 58);
  ctx.fillStyle = '#151515';
  ctx.font = '700 58px Andika';
  ctx.fillText(problem.title, 70, 190);
  ctx.font = '40px Andika';
  let y = wrapText(ctx, problem.before, 70, 262, w - 140, 54);
  const figTop = y - 20;
  const fw = w * 0.78;
  const fh = fw / 3;
  ctx.save();
  ctx.translate((w - fw) / 2, y - 20);
  drawFigure(ctx, fw, fh);
  ctx.restore();
  y += fh + 24;
  ctx.fillStyle = '#151515';
  ctx.font = '40px Andika';
  y = wrapText(ctx, problem.after, 70, y, w - 140, 54);
  return { y: y + 40, figTop };
}

export function drawWorksheet(ctx: Ctx, w: number, page: WorksheetPage, drawFigure: DrawFigure) {
  if (page.side === 'back') {
    if (page.type === 'finished') {
      rocket(ctx, 300, 420, 190);
      for (const [x, y, r] of [[640, 220, 60], [800, 430, 44], [560, 560, 36], [760, 720, 70]]) star(ctx, x, y, r);
      cat(ctx, 560, 1040, 170);
      hand(ctx, 'captain whiskers', 330, 1320, 90);
    }
    return;
  }
  const { y, figTop } = printed(ctx, w, page.studentName, drawFigure);
  pencil(ctx);

  if (page.type === 'background') {
    BACKGROUND[page.variant % BACKGROUND.length](ctx, y);
    return;
  }
  if (page.type === 'doodler') {
    // A face on each printed triangle, and doodles down the right side.
    for (let i = 0; i < 5; i++) {
      const fx = 279 + i * 116.5;
      const fy = figTop + (i % 2 ? 92 : 160);
      ctx.fillStyle = '#111';
      for (const d of [-16, 16]) { ctx.beginPath(); ctx.arc(fx + d, fy, 6, 0, 7); ctx.fill(); }
      ctx.beginPath(); ctx.arc(fx, fy + 12, 17, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    cat(ctx, 860, y + 470, 70);
    star(ctx, 700, y + 560, 40);
    star(ctx, 900, y + 300, 30);
  }
  if (page.type === 'lost') { smudge(ctx, 80, y + 10, 600, 120); smudge(ctx, 120, y + 330, 420, 90); }

  const state = stateFor(page.type, page.misconceptionId) as State;
  const draw = METHODS[page.method ?? 'table'] ?? METHODS.table;
  draw(ctx, y, state, page.misconceptionId);
  if (page.type === 'lost') hand(ctx, '?', 700, y + 420, 110);
}

type State = 'finished' | 'recursive' | 'off-by-one' | 'every-side' | 'barely' | 'words';
type Method = (ctx: Ctx, y: number, state: State, misconception: string | null) => void;

/** A row of n outline triangles, with the outside edges numbered (skipping the right end if `missEnd`). */
function triangleRow(ctx: Ctx, x: number, bottom: number, side: number, n: number, numbers: boolean, missEnd = false) {
  const rise = (side * Math.sqrt(3)) / 2;
  const top = bottom - rise;
  pencil(ctx, 4);
  for (let i = 0; i < n; i++) {
    const tx = x + (i * side) / 2;
    const base = i % 2 ? top : bottom;
    const tip = i % 2 ? bottom : top;
    ctx.beginPath(); ctx.moveTo(tx, base); ctx.lineTo(tx + side, base); ctx.lineTo(tx + side / 2, tip); ctx.closePath(); ctx.stroke();
  }
  if (!numbers) return;
  const mid = (top + bottom) / 2;
  const spots: [number, number][] = [[x + side / 4 - 34, mid + 8]];
  for (let i = 0; i < n; i += 2) spots.push([x + (i * side) / 2 + side / 2 - 8, bottom + 44]);
  if (!missEnd) spots.push([x + ((n - 1) * side) / 2 + (3 * side) / 4 + 14, mid + 8]);
  for (let i = n % 2 ? n - 2 : n - 1; i >= 1; i -= 2) spots.push([x + (i * side) / 2 + side / 2 - 8, top - 12]);
  spots.forEach(([sx, sy], k) => hand(ctx, String(k + 1), sx, sy, 40, 0, '#1f5fb0'));
}

const METHODS: Record<string, Method> = {
  /** Abigail: redraws the row and numbers each outside edge. */
  drawing(ctx, y, state, m) {
    if (state === 'every-side') {
      for (let i = 0; i < 3; i++) { triangleRow(ctx, 90 + i * 170, y + 150, 130, 1, false); hand(ctx, '3', 140 + i * 170, y + 200, 44); }
      hand(ctx, '3 + 3 + 3 ...', 90, y + 290, 56);
      hand(ctx, '3 × 100 = 300', 90, y + 380, 72);
      return;
    }
    if (state === 'barely') {
      // Two triangles and no numbers: the drawing took over.
      triangleRow(ctx, 90, y + 150, 130, m ? 1 : 2, !!m);
      if (m === 'proportional') hand(ctx, '5 = 7', 330, y + 120, 56, 0.02);
      else if (m === 'off-by-one') hand(ctx, '103?', 330, y + 120, 56, 0.02);
      return;
    }
    if (state === 'recursive') {
      triangleRow(ctx, 90, y + 170, 120, 7, true);
      hand(ctx, '7 triangles: 9', 90, y + 290, 56);
      hand(ctx, 'I can’t draw 100!', 90, y + 370, 60, -0.03);
      return;
    }
    if (state === 'off-by-one') {
      triangleRow(ctx, 90, y + 170, 120, 4, true, true);
      hand(ctx, '4 triangles: 5 sides', 90, y + 290, 56);
      hand(ctx, '100 triangles: 101', 90, y + 370, 64);
      return;
    }
    triangleRow(ctx, 90, y + 170, 130, 4, true);
    hand(ctx, 'each new one adds 1', 520, y + 110, 48);
    hand(ctx, 'outside side', 520, y + 160, 48);
    hand(ctx, '4 → 6,  100 → 102', 90, y + 300, 64);
    hand(ctx, 'rule: n + 2', 90, y + 400, 80);
  },

  /** Betty: a table of triangles and perimeters. */
  table(ctx, y, state, m) {
    const rows: [string, string][] =
      state === 'every-side' ? [['1', '3'], ['2', '6'], ['3', '9'], ['100', '300']]
      : state === 'barely' ? (m === 'proportional' ? [['5', '7'], ['100', '140']] : m === 'off-by-one' ? [['1', '3'], ['100', '103?']] : [['1', '3']])
      : state === 'recursive' ? [['1', '3'], ['2', '4'], ['3', '5'], ['4', '6'], ['5', '7'], ['6', '8']]
      : state === 'off-by-one' ? [['1', '3'], ['2', '4'], ['3', '5'], ['100', '101']]
      : [['1', '3'], ['2', '4'], ['3', '5'], ['4', '6'], ['100', '102']];
    hand(ctx, 'triangles    perimeter', 80, y + 50, 52);
    pencil(ctx);
    ctx.beginPath(); ctx.moveTo(80, y + 70); ctx.lineTo(560, y + 70); ctx.moveTo(310, y + 10); ctx.lineTo(310, y + 90 + rows.length * 62); ctx.stroke();
    rows.forEach(([a, b], i) => { hand(ctx, a, 160, y + 130 + i * 62); hand(ctx, b, 400, y + 130 + i * 62); });
    if (state === 'finished') { hand(ctx, '+1 each time', 600, y + 190, 50); hand(ctx, 'rule: n + 2', 600, y + 300, 70); }
    if (state === 'recursive') { hand(ctx, '+1 +1 +1 ...', 600, y + 190, 50); hand(ctx, '...to 100??', 600, y + 270, 50, -0.04); }
    if (state === 'every-side') hand(ctx, '×3', 600, y + 190, 60);
    if (state === 'barely' && m === 'proportional') hand(ctx, '×20', 600, y + 160, 56);
  },

  /** Carl: starts from 3 × 100 and works with the numbers. */
  equation(ctx, y, state, m) {
    if (state === 'every-side') { hand(ctx, 'P = 3 × n', 90, y + 70, 64); hand(ctx, '3 × 100 = 300', 90, y + 200, 82); return; }
    if (state === 'barely') {
      if (m === 'proportional') { hand(ctx, '7 ÷ 5 = 1.4', 90, y + 70, 56, 0.02); hand(ctx, '1.4 × 100 =', 90, y + 140, 56, 0.02); }
      else if (m === 'off-by-one') hand(ctx, '100 + 3 = 103?', 90, y + 70, 56, 0.02);
      else hand(ctx, '3 ×', 90, y + 70, 56, 0.02);
      return;
    }
    if (state === 'recursive') {
      hand(ctx, '3 + 1 + 1 + 1 + 1 + 1 ...', 90, y + 70, 60);
      hand(ctx, 'that’s a lot of 1s', 90, y + 160, 52, -0.03);
      return;
    }
    if (state === 'off-by-one') {
      hand(ctx, '3 × 100 = 300', 90, y + 70, 64);
      hand(ctx, 'shared: 100 sides', 90, y + 160, 56);
      hand(ctx, '300 − 200 = 100?', 90, y + 250, 64);
      hand(ctx, 'or 101?', 90, y + 340, 56, -0.03);
      return;
    }
    hand(ctx, '3 × 100 = 300', 90, y + 70, 64);
    hand(ctx, '99 shared sides, each counted twice', 90, y + 150, 46);
    hand(ctx, '300 − 2 × 99 = 102', 90, y + 240, 66);
    hand(ctx, 'P = 3n − 2(n − 1) = n + 2', 90, y + 350, 62);
  },

  /** Carl: the pattern said in a sentence, and an empty line where the rule should go. */
  words(ctx, y, state, m) {
    if (state !== 'words') return METHODS.table(ctx, y, state, m);
    ['1 triangle: 3', '2 triangles: 4', '3 triangles: 5'].forEach((line, i) => hand(ctx, line, 90, y + 50 + i * 66, 52));
    hand(ctx, 'It goes up by one every time.', 90, y + 270, 54, -0.01);
    hand(ctx, 'Each new triangle adds one more side.', 90, y + 340, 50, -0.01);
    hand(ctx, 'Rule:', 90, y + 450, 60);
    pencil(ctx);
    ctx.beginPath(); ctx.moveTo(250, y + 455); ctx.lineTo(640, y + 455); ctx.stroke();
    hand(ctx, '100 → ?', 90, y + 540, 60, -0.02);
  },

  /** Dave: a story about an ant walking around the outside. */
  story(ctx, y, state, m) {
    ant(ctx, 860, y + 60, 26);
    const lines: string[] =
      state === 'every-side' ? ['The ant walks every side', 'of every triangle.', '3 × 100 = 300 steps']
      : state === 'barely' ? (m === 'proportional' ? ['5 triangles was 7 steps', 'so 100 is 140?'] : m === 'off-by-one' ? ['If an ant walks around the', 'outside... 103?'] : ['If an ant walks around the'])
      : state === 'recursive' ? ['The ant walks 3 steps.', 'Add a triangle: 4 steps.', 'Then 5, then 6, then 7 ...', 'the ant gets tired.']
      : state === 'off-by-one' ? ['The ant walks the outside.', 'Top: 50 steps. Bottom: 50.', 'Plus 1 end. 101 steps.']
      : ['The ant walks the outside.', 'Top: 50 steps. Bottom: 50.', 'Plus the 2 slanted ends.', '50 + 50 + 2 = 102', 'Any number n: n + 2'];
    lines.forEach((line, i) => hand(ctx, line, 90, y + 60 + i * 80, 56, -0.01));
  },
};

/** Background students show a few different ways of working too. */
const BACKGROUND: ((ctx: Ctx, y: number) => void)[] = [
  (ctx, y) => METHODS.table(ctx, y, 'recursive', null),
  (ctx, y) => { triangleRow(ctx, 90, y + 170, 120, 3, true); hand(ctx, '3 triangles: 5', 90, y + 290, 56); },
  (ctx, y) => { hand(ctx, '3 + 1 + 1 + 1 = 6', 90, y + 70, 60); hand(ctx, 'so 100 → ?', 90, y + 160, 56); },
];

function ant(ctx: Ctx, x: number, y: number, s: number) {
  pencil(ctx, 4);
  ctx.fillStyle = PENCIL;
  for (const [dx, r] of [[-1.6, 0.55], [0, 0.45], [1.4, 0.7]]) { ctx.beginPath(); ctx.arc(x + dx * s, y, r * s, 0, 7); ctx.fill(); }
  ctx.beginPath();
  for (const d of [-0.4, 0, 0.4]) { ctx.moveTo(x + d * s, y); ctx.lineTo(x + d * s - 0.5 * s, y + s); ctx.moveTo(x + d * s, y); ctx.lineTo(x + d * s + 0.4 * s, y - s); }
  ctx.moveTo(x - 2 * s, y - 0.3 * s); ctx.lineTo(x - 2.6 * s, y - s);
  ctx.stroke();
}
