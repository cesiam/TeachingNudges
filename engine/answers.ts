import type { StudentType } from './types';

/** Who is answering. Null for a background classmate. */
export interface ReplyStudent { type: StudentType; misconceptionId: string | null; method: string | null }

/** A reply list, or reply lists by the student's method with an "any" default. */
export type Replies = string[] | Record<string, string[]>;

/**
 * A scenario's precomputed answers. Teacher moves ("intents") each have example phrasings; the server
 * matches what the teacher said to the closest examples by meaning, then answers from the student's state.
 */
export interface AnswerBank {
  /** Each kind of teacher move, with example phrasings. */
  intents: Record<string, string[]>;
  /** For each student state, what they say to each kind of move. "default" answers anything else. */
  states: Record<string, Record<string, Replies>>;
  /** A state that has no line for a move borrows it from this one. */
  fallsBackTo?: Record<string, string>;
  /** The state this student is in, or null when the bank has none for them. */
  stateOf(student: ReplyStudent | null, progressed: boolean): string | null;
  /** Whether the words really fit this move (e.g. "gives the answer" only if they contain it). Defaults to true. */
  accepts?(intent: string, said: string): boolean;
  /** A reply that depends on the exact words, such as a named shape. Null to use the bank. */
  special?(state: string, intent: string, said: string): string | null;
  /** The keyword-based line for when nothing in the bank is close. */
  fallback(student: ReplyStudent | null, said: string, turn: number): string;
}

/** The lines this state has for this move, following fallsBackTo. */
export function linesFor(bank: AnswerBank, state: string, intent: string, method: string | null): string[] | null {
  for (let s: string | undefined = state, hops = 0; s && hops < 5; s = bank.fallsBackTo?.[s], hops++) {
    const r = bank.states[s]?.[intent] ?? (bank.fallsBackTo?.[s] ? undefined : bank.states[s]?.default);
    if (!r) continue;
    if (Array.isArray(r)) return r;
    return r[method ?? 'any'] ?? r.any ?? Object.values(r)[0];
  }
  return null;
}

/** Picks a line the student hasn't said yet in this conversation, if there is one. */
export function pickLine(lines: string[], said: string[], turn: number): string {
  const fresh = lines.filter((l) => !said.includes(l));
  const from = fresh.length ? fresh : lines;
  return from[turn % from.length];
}
