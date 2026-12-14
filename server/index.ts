import 'dotenv/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Anthropic, studentReply, type ReplyRequest } from './reply';

const app = express();
const production = process.env.NODE_ENV === 'production';
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));

/** A small per-visitor limit on model calls, so a public link can't run up the API bill. */
const recent = new Map<string, number[]>();
const LIMIT = Number(process.env.REPLIES_PER_MINUTE) || 30;
function allowed(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= LIMIT) return false;
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return true;
}

// Reports whether a key exists, never the key. Model routes arrive in milestone 5.
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    modelConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
  });
});

/** A student's answer to the teacher. On any failure the browser falls back to a scripted line. */
app.post('/api/reply', async (req, res) => {
  const r = req.body as Partial<ReplyRequest>;
  if (typeof r?.name !== 'string' || typeof r.said !== 'string' || !r.said.trim() || typeof r.persona !== 'string' || typeof r.problem !== 'string') {
    return res.status(400).json({ error: 'name, persona, problem and said are required.' });
  }
  // Over the limit, the browser falls back to a scripted line.
  if (!allowed(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many replies. Try again in a minute.' });
  const history = Array.isArray(r.history) ? r.history.filter((t) => t && (t.speaker === 'teacher' || t.speaker === 'student') && typeof t.text === 'string').slice(-30) : [];
  try {
    const { reply, progress } = await studentReply({ name: r.name, persona: r.persona, problem: r.problem, said: r.said.slice(0, 2000), history, with: Array.isArray(r.with) ? r.with.filter((w) => typeof w === 'string') : undefined, need: typeof r.need === 'string' ? r.need.slice(0, 300) : undefined });
    res.json({ reply, progress });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.warn('Student replies: the API key was rejected.');
    else if (e instanceof Anthropic.RateLimitError) console.warn('Student replies: rate limited.');
    else if (e instanceof Anthropic.APIConnectionError) console.warn('Student replies: could not reach the API.');
    else if (e instanceof Anthropic.APIError) console.warn(`Student replies: API error ${e.status}: ${e.message}`);
    else console.warn('Student replies:', e instanceof Error ? e.message : e);
    res.status(503).json({ error: 'No reply from the model.' });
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
