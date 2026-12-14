import * as THREE from 'three';

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Draws wrapped text and returns the y just below it. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  let line = '';
  for (const word of text.split(' ')) {
    if (line && ctx.measureText(`${line} ${word}`).width > maxWidth) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  ctx.fillText(line, x, y);
  return y + lineHeight;
}

/** A small repeatable random, so textures look the same on every visit. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function repeat(t: THREE.Texture, x: number, y: number) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  return t;
}

/** Light oak with long, soft grain. */
export function woodTexture(base = '#c9a06b', seed = 7) {
  const r = rand(seed);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const y = r() * h;
      ctx.strokeStyle = r() < 0.5 ? `rgba(110,70,30,${0.05 + r() * 0.12})` : `rgba(255,235,200,${0.04 + r() * 0.08})`;
      ctx.lineWidth = 0.6 + r() * 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 90 + i) * (2 + r() * 4));
      ctx.stroke();
    }
  });
}

/** Speckled vinyl tiles with faint seams, like a school corridor floor. */
export function floorTexture(tilesX: number, tilesY: number) {
  const r = rand(11);
  const t = canvasTexture(512, 512, (ctx, w, h) => {
    const tones = ['#cbbfa9', '#c7baa3', '#cec3ae', '#c4b79f'];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { ctx.fillStyle = tones[(x + y * 2) % 4]; ctx.fillRect(x * w / 2, y * h / 2, w / 2, h / 2); }
    for (let i = 0; i < 9000; i++) {
      const v = r();
      ctx.fillStyle = v < 0.33 ? 'rgba(90,75,60,.22)' : v < 0.66 ? 'rgba(255,250,240,.28)' : 'rgba(140,120,95,.18)';
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    ctx.strokeStyle = 'rgba(80,65,50,.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w / 2, h / 2); ctx.strokeRect(w / 2, 0, w / 2, h / 2); ctx.strokeRect(0, h / 2, w / 2, h / 2); ctx.strokeRect(w / 2, h / 2, w / 2, h / 2);
  });
  return repeat(t, tilesX / 2, tilesY / 2);
}

/** Painted plaster: a warm wall colour with a little unevenness. */
export function plasterTexture(base: string, rx: number, ry: number, seed = 3) {
  const r = rand(seed);
  const t = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 4 + r() * 10);
      const a = 0.008 + r() * 0.014;
      g.addColorStop(0, r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.translate(r() * w, r() * h); ctx.fillStyle = g; ctx.fillRect(-16, -16, 32, 32); ctx.restore();
    }
  });
  return repeat(t, rx, ry);
}

/** Drop-ceiling tiles on a thin grid. */
export function ceilingTexture(rx: number, ry: number) {
  const r = rand(5);
  const t = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ece8df';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { ctx.fillStyle = `rgba(120,110,95,${0.08 + r() * 0.12})`; ctx.fillRect(r() * w, r() * h, 1.5, 1.5); }
    ctx.strokeStyle = '#c9c3b6';
    ctx.lineWidth = 6;
    ctx.strokeRect(0, 0, w, h);
  });
  return repeat(t, rx, ry);
}

/** What you see through the glass: bright sky fading to a band of distant trees. */
export function skyTexture() {
  const r = rand(19);
  return canvasTexture(512, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#cfe3f0');
    g.addColorStop(0.62, '#f4f1e6');
    g.addColorStop(1, '#e9e3cf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(6px)';
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(${90 + r() * 40},${115 + r() * 40},${80 + r() * 30},${0.55 + r() * 0.3})`;
      ctx.beginPath();
      ctx.arc(r() * w, h * 0.72 + r() * h * 0.2, 20 + r() * 40, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#b9b2a0';
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    ctx.filter = 'none';
  });
}
