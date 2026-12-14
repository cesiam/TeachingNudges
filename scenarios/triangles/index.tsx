import type { Scenario } from '../../engine/scenario';
import { drawWorksheet } from './worksheets';
import content from './content.json';
import { fallbackReply, personaNotes, progressReply } from './persona';
import situations from './situations.json';
import type { Situation } from '../../engine/scenario';

function drawFigure(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const { count, fill, stroke } = content.figure;
  const pad = width * 0.04;
  const spans = (count + 1) / 2; // the row is this many side lengths wide
  const side = Math.min((width - 2 * pad) / spans, (height - 2 * pad) / (Math.sqrt(3) / 2));
  const rise = (side * Math.sqrt(3)) / 2;
  const left = (width - side * spans) / 2;
  const bottom = (height + rise) / 2;
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.5, width / 260);
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    const x = left + (i * side) / 2;
    const base = i % 2 === 0 ? bottom : bottom - rise;
    const tip = i % 2 === 0 ? bottom - rise : bottom;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x + side, base);
    ctx.lineTo(x + side / 2, tip);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export const triangles: Scenario = {
  ...content,
  focalStudents: content.focalStudents as Scenario['focalStudents'],
  status: 'ready',
  drawFigure,
  drawWorksheet: (ctx, w, _h, page) => drawWorksheet(ctx, w, page, drawFigure),
  personaNotes,
  fallbackReply,
  progressReply,
  situations: situations as Situation[],
  givesAnswer: String.raw`\b102\b|\bn\s*\+\s*2\b|\bn plus 2\b`,
  figureAlt: content.figure.alt,
  figureAspect: 3,
  assignMisconception: (type, rng) => {
    const options: string[] = content.misconceptionsByType[type];
    return options.length ? rng.pick(options) : null;
  },
  debriefPanels: content.panels.map(({ id, title, text }) => ({ id, title, Component: () => <p>{text}</p> })),
};
