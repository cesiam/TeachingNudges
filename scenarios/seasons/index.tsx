import type { Scenario } from '../../engine/scenario';
import content from './content.json';

function drawFigure(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const cy = height / 2;
  const sunX = width * 0.22;
  const sunR = height * 0.24;
  const earthX = width * 0.76;
  const earthR = height * 0.15;
  ctx.lineWidth = Math.max(1.5, width / 260);
  ctx.strokeStyle = '#111111';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#f5c542';
  ctx.beginPath();
  ctx.arc(sunX, cy, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9cc7e6';
  ctx.beginPath();
  ctx.arc(earthX, cy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const tilt = (content.figure.tiltDegrees * Math.PI) / 180;
  const reach = earthR * 1.7;
  ctx.beginPath();
  ctx.moveTo(earthX - Math.sin(tilt) * reach, cy - Math.cos(tilt) * reach);
  ctx.lineTo(earthX + Math.sin(tilt) * reach, cy + Math.cos(tilt) * reach);
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.font = `${height * 0.085}px Andika, sans-serif`;
  ctx.fillText('Sun', sunX, cy + sunR + height * 0.13);
  ctx.fillText('Earth', earthX + earthR * 2.1, cy + height * 0.03);
  ctx.fillText('Not to scale', width * 0.5, height * 0.95);
}

export const seasons: Scenario = {
  ...content,
  status: 'comingSoon',
  drawFigure,
  // Worksheets arrive when this scenario is built. Its book stays closed until then.
  drawWorksheet: () => undefined,
  figureAlt: content.figure.alt,
  figureAspect: 2.4,
  assignMisconception: (type, rng) => {
    const options: string[] = content.misconceptionsByType[type];
    return options.length ? rng.pick(options) : null;
  },
  debriefPanels: content.panels.map(({ id, title, text }) => ({ id, title, Component: () => <p>{text}</p> })),
};
