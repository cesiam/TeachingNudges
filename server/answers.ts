import { fileURLToPath } from 'node:url';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { linesFor, pickLine, type AnswerBank, type ReplyStudent } from '../engine/answers';
import { trianglesAnswers } from '../scenarios/triangles/answers';

/** Each scenario's answer bank, by scenario id. */
const BANKS: Record<string, AnswerBank> = { triangles: trianglesAnswers };

/** A small sentence-embedding model that runs on this server. No API key, no outside calls once downloaded. */
export const MODEL = 'Xenova/all-MiniLM-L6-v2';
env.cacheDir = fileURLToPath(new URL('../models', import.meta.url));

/** How close (cosine, 0 to 1) what the teacher said must be to an example before it counts as that move. */
const THRESHOLD = Number(process.env.MATCH_THRESHOLD) || 0.45;

let embedder: Promise<FeatureExtractionPipeline> | null = null;
export const loadEmbedder = () => (embedder ??= pipeline('feature-extraction', MODEL, { dtype: 'q8' }));

async function embed(texts: string[]): Promise<number[][]> {
  const out = await (await loadEmbedder())(texts, { pooling: 'mean', normalize: true });
  return out.tolist() as number[][];
}

/** The examples of every bank, embedded once. */
const examples = new Map<string, Promise<{ intent: string; vec: number[] }[]>>();
function examplesOf(id: string, bank: AnswerBank) {
  let e = examples.get(id);
  if (!e) {
    const flat = Object.entries(bank.intents).flatMap(([intent, list]) => list.map((text) => ({ intent, text })));
    e = embed(flat.map((x) => x.text)).then((vecs) => flat.map((x, i) => ({ intent: x.intent, vec: vecs[i] })));
    examples.set(id, e);
  }
  return e;
}

/** Embeds every bank's examples, so the first teacher doesn't wait. */
export const warmUp = () => Promise.all(Object.entries(BANKS).map(([id, b]) => examplesOf(id, b)));

const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

/** The kind of teacher move closest in meaning to what was said, with how close it is. */
export async function matchIntent(scenario: string, said: string): Promise<{ intent: string; score: number } | null> {
  const bank = BANKS[scenario];
  if (!bank) return null;
  const [q] = await embed([said]);
  const best = new Map<string, number>();
  for (const { intent, vec } of await examplesOf(scenario, bank)) best.set(intent, Math.max(best.get(intent) ?? -1, dot(q, vec)));
  const [intent, score] = [...best].sort((a, b) => b[1] - a[1])[0];
  return { intent, score };
}

export interface AnswerRequest {
  scenario: string;
  student: ReplyStudent | null;
  /** Whether this student's need has been met, so they have moved past their first idea. */
  progressed: boolean;
  said: string;
  /** What this student has already said, so they don't repeat themselves. */
  studentSaid: string[];
}

/** A student's answer from the bank, matched by meaning. Falls back to the scenario's keyword lines. */
export async function answer(r: AnswerRequest): Promise<{ reply: string; intent: string | null; score: number }> {
  const bank = BANKS[r.scenario];
  if (!bank) throw new Error(`No answers for scenario ${r.scenario}.`);
  const turn = r.studentSaid.length;
  // Lines to the whole class open with a note in parentheses: match on the words themselves.
  const said = r.said.replace(/^\s*\([^)]*\)\s*/, '').trim();
  const state = bank.stateOf(r.student, r.progressed);
  const fallback = () => ({ reply: bank.fallback(r.student, said, turn), intent: null, score: 0 });
  if (!state || !said) return fallback();
  const match = await matchIntent(r.scenario, said);
  if (!match || match.score < THRESHOLD || bank.accepts?.(match.intent, said) === false) return { ...fallback(), score: match?.score ?? 0 };
  const special = bank.special?.(state, match.intent, said);
  if (special) return { reply: special, ...match };
  const lines = linesFor(bank, state, match.intent, r.student?.method ?? null);
  if (!lines?.length) return { ...fallback(), score: match.score };
  return { reply: pickLine(lines, r.studentSaid, turn), ...match };
}
