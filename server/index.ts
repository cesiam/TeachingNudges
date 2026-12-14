import 'dotenv/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { answer, loadEmbedder, MODEL, warmUp } from './answers';

const app = express();
const production = process.env.NODE_ENV === 'production';
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));

/** A small per-visitor limit, so a public link can't tie up the server. */
const recent = new Map<string, number[]>();
const LIMIT = Number(process.env.REPLIES_PER_MINUTE) || 60;
function allowed(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= LIMIT) return false;
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return true;
}

// Students answer from precomputed lines, matched by meaning with a small model that runs here.
let ready = false;
void warmUp().then(() => { ready = true; console.log(`Answer matching ready (${MODEL}).`); })
  .catch((e) => console.warn('Answer matching could not load; students use keyword lines.', e instanceof Error ? e.message : e));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, matching: ready, model: MODEL });
});

/** A student's answer to the teacher. On any failure the browser falls back to a scripted line. */
app.post('/api/reply', async (req, res) => {
  const r = req.body as Record<string, unknown>;
  if (typeof r?.scenario !== 'string' || typeof r.said !== 'string' || !r.said.trim()) {
    return res.status(400).json({ error: 'scenario and said are required.' });
  }
  if (!allowed(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many replies. Try again in a minute.' });
  const s = r.student as Record<string, unknown> | null | undefined;
  const student = s && typeof s.type === 'string'
    ? { type: s.type as never, misconceptionId: typeof s.misconceptionId === 'string' ? s.misconceptionId : null, method: typeof s.method === 'string' ? s.method : null }
    : null;
  const studentSaid = Array.isArray(r.studentSaid) ? r.studentSaid.filter((x): x is string => typeof x === 'string').slice(-30) : [];
  try {
    await loadEmbedder();
    res.json(await answer({ scenario: r.scenario, student, progressed: r.progressed === true, said: r.said.slice(0, 2000), studentSaid }));
  } catch (e) {
    console.warn('Student replies:', e instanceof Error ? e.message : e);
    res.status(503).json({ error: 'No reply.' });
  }
});

// In production the same server hands out the built app; every other path is a page of the app.
const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (production && existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(`${dist}/index.html`));
}

const port = Number(process.env.PORT) || 8787;
// Locally only this machine can reach it; on a host it has to listen on every interface.
const host = process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1');
app.listen(port, host, () => console.log(`Teaching Nudges server on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
