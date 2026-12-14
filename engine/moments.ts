import { createRng } from './rng';
import type { Representation, Scenario, Situation } from './scenario';
import type { Session } from './types';

/** One need that comes up in class: whose it is and when it starts to show. */
export interface Moment {
  situation: Situation;
  /** The seat of the student it belongs to; for two students talking, one of the pair; null for the whole class. */
  seat: number | null;
  /** Class time in seconds when it starts to show. */
  at: number;
}

/** How long a class runs, in seconds. */
export const CLASS_SECONDS = 6 * 60;
/** How many needs come up in one class. */
export const MOMENT_COUNT = 7;

/**
 * The needs this class will raise. Teachers never see them before class: the same seed always
 * gives the same moments, each tied to a student, appearing at staggered times.
 */
export function createMoments(scenario: Scenario, session: Session): Moment[] {
  const all = scenario.situations ?? [];
  if (!all.length) return [];
  const rng = createRng(`${scenario.id}:${session.seed}:moments`);
  const byType = (types: string[]) => session.students.filter((s) => types.includes(s.type));
  const chatters = byType(['finished']);
  const canHappen = (s: Situation) => (s.who === 'class' ? true : s.who === 'pair' ? chatters.length > 0 : byType(s.who).length > 0);
  const fixed = new Map((scenario.focalStudents ?? []).map((f) => [f.name, f.need]));

  // Every focal student brings one need: the scenario's, or one drawn for their kind.
  const chosen: Situation[] = [];
  const owner = new Map<Situation, number>();
  for (const student of rng.shuffle(session.students)) {
    const named = all.find((s) => s.id === fixed.get(student.name) && !chosen.includes(s));
    const options = all.filter((s) => Array.isArray(s.who) && s.who.includes(student.type) && !chosen.includes(s));
    const s = named ?? (options.length ? rng.pick(options) : null);
    if (!s) continue;
    chosen.push(s);
    owner.set(s, student.seat);
  }
  const core = [...chosen];
  // The one who finished early starts talking to a neighbor.
  const pair = all.find((s) => s.who === 'pair');
  if (pair && chatters.length) chosen.push(pair);
  for (const s of rng.shuffle(all.filter((s) => canHappen(s) && !chosen.includes(s)))) if (chosen.length < MOMENT_COUNT) chosen.push(s);

  // The four needs come up close together, so while you help one, the others are waiting.
  // The neighbor chat starts soon after; anything else comes later, and the whole-class moment near the end.
  const times = new Map<Situation, number>();
  rng.shuffle(core).forEach((s, k) => times.set(s, Math.round(10 + k * 14 + rng.next() * 6)));
  if (pair && chosen.includes(pair)) times.set(pair, Math.round(75 + rng.next() * 15));
  rng.shuffle(chosen.filter((s) => !times.has(s) && s.who !== 'class')).forEach((s, k) => times.set(s, Math.round(130 + k * 50 + rng.next() * 10)));
  for (const s of chosen) if (s.who === 'class') times.set(s, CLASS_SECONDS - 75);

  return chosen
    .map((situation) => {
      let seat: number | null = null;
      if (owner.has(situation)) seat = owner.get(situation)!;
      else if (situation.who === 'pair') seat = rng.pick(chatters).seat;
      else if (Array.isArray(situation.who)) seat = rng.pick(byType(situation.who)).seat;
      return { situation, seat, at: times.get(situation)! };
    })
    .sort((a, b) => a.at - b.at);
}

/** Whether a teacher's words address this situation. Giving away the answer never counts. */
export function nudgeLands(situation: Situation, said: string, givesAnswer: RegExp | null): boolean {
  if (givesAnswer?.test(said)) return false;
  return situation.nudge.some((p) => new RegExp(p, 'i').test(said));
}

/** The representations a teacher's words offer, in the scenario's order. */
export function representationsIn(text: string, reps: Representation[] = []): string[] {
  return reps.filter((r) => new RegExp(r.pattern, 'i').test(text)).map((r) => r.id);
}

/** What one thing the teacher says does for a student's need. */
export interface Judgement {
  /** The ways in the words name. */
  offered: string[];
  /** Whether it addresses the need, before any model has its say. */
  lands: boolean;
  /** Why it can't count at all, whatever a model thinks. */
  blocked: null | 'answer' | 'sameOld';
}

export function judgeNudge({ situation, text, method, reps = [], givesAnswer }: {
  situation: Situation | null; text: string; method: string | null; reps?: Representation[]; givesAnswer: RegExp | null;
}): Judgement {
  const offered = representationsIn(text, reps);
  // Stuck in one representation, the same one again doesn't help.
  const sameOld = !!situation?.freshWay && !!method && offered.length > 0 && offered.every((r) => r === method);
  const blocked = givesAnswer?.test(text) ? 'answer' : sameOld ? 'sameOld' : null;
  const lands = !!situation && !blocked && nudgeLands(situation, text, givesAnswer);
  return { offered, lands, blocked };
}
