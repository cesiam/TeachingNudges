import { describe, expect, it } from 'vitest';
import { neighborSeat } from '../engine/classroom/layout';
import { CLASS_SECONDS, createMoments, judgeNudge } from '../engine/moments';
import { GOAL, reviewClass } from '../engine/review';
import { createSession } from '../engine/session';
import type { LogEvent, Session } from '../engine/types';
import { triangles } from '../scenarios/triangles';

const answer = new RegExp(triangles.givesAnswer!, 'i');
const reps = triangles.representations!;
const ev = (name: string, data: unknown, t = 1): LogEvent => ({ kind: 'scenario', name, data, t });

/** What a thoughtful teacher might say for each need: several tries, each through a different way in. */
const NUDGES: Record<string, string[]> = {
  'done-early': ['What if it were a row of squares? Make a table to check.', 'Draw a row of hexagons and predict the perimeter.'],
  'one-rep': ['Could you draw a picture of it?', 'Try organizing it in a table.', 'Imagine an ant walking around the outside: tell me the story.'],
  'every-side': ['Trace the outside of your drawing: which sides are shared?', 'Make a table for 1, 2 and 3 triangles. What is shared?'],
  drawing: ['Use your drawing: label each outside side.'],
  'words-no-rule': ['Can you write that as an equation, with a letter n for the number of triangles?'],
  'is-it-right': ['How could you check? Explain in words why it works for 2 triangles.'],
  blank: ['Start with one triangle: draw it, then draw two.'],
  talking: ['Compare your work and explain to each other how you counted.'],
  'cant-explain': ['Tell a story about an ant walking around the outside: why does it work?'],
  'not-math-person': ['Let’s start small: imagine one triangle as a story about an ant.'],
  'not-touching': ['Re-read the problem, then draw them so they share a side.'],
  'out-of-time': ['Let’s share: who can explain their rule in words?'],
};

/** Plays a class the way a good teacher could: every need met, in time, never giving the answer. */
function playWell(session: Session) {
  const moments = createMoments(triangles, session);
  const log: LogEvent[] = [{ kind: 'classStarted', t: 0 }];
  // Walking over and talking takes time: a need is met about 25 seconds after it shows.
  for (const [i, m] of moments.entries()) {
    const owner = session.students.find((s) => s.seat === m.seat) ?? null;
    const said = NUDGES[m.situation.id].find((text) => judgeNudge({ situation: m.situation, text, method: owner?.method ?? null, reps, givesAnswer: answer }).lands);
    expect(said, `${m.situation.id} for a ${owner?.method} student has a nudge that lands`).toBeDefined();
    const t = m.at + 25;
    expect(t).toBeLessThan(CLASS_SECONDS);
    const offered = judgeNudge({ situation: m.situation, text: said!, method: owner?.method ?? null, reps, givesAnswer: answer }).offered;
    const studentIds = m.seat === null ? [] : [m.seat, ...(m.situation.who === 'pair' ? [neighborSeat(m.seat)] : [])].flatMap((seat) => session.students.filter((s) => s.seat === seat).map((s) => s.id));
    log.push(ev('shown', { moment: i, situationId: m.situation.id }, m.at), ev('met', { moment: i, situationId: m.situation.id, studentIds, representation: offered[0] ?? null, how: 'nudge' }, t));
  }
  log.push({ kind: 'classEnded', t: CLASS_SECONDS });
  return log;
}

describe('the reward', () => {
  const session = createSession(triangles, 'a');
  const [a, b, c] = session.students;
  const met = (moment: number, studentIds: string[], representation: string | null) => ev('met', { moment, situationId: 'x', studentIds, representation, how: 'nudge' });

  it('is not given for one way in, however many students it reaches', () => {
    const r = reviewClass(session, [met(0, [a.id], 'drawing'), met(1, [b.id], 'drawing'), met(2, [c.id], 'drawing')]);
    expect(r.helped).toHaveLength(3);
    expect(r.ways).toEqual(['drawing']);
    expect(r.rewarded).toBe(false);
  });
  it('is given for enough students reached in enough different ways', () => {
    const r = reviewClass(session, [met(0, [a.id], 'drawing'), met(1, [b.id], 'table'), met(2, [c.id], 'story')]);
    expect(r.rewarded).toBe(true);
    expect(r.awards.filter((x) => x.core).every((x) => x.earned)).toBe(true);
  });
  it('is not given when the answer was given away', () => {
    const r = reviewClass(session, [met(0, [a.id], 'drawing'), met(1, [b.id], 'table'), met(2, [c.id], 'story'), ev('gaveAnswer', {})]);
    expect(r.rewarded).toBe(false);
    expect(r.awards.find((x) => x.id === 'think')!.earned).toBe(false);
  });
  it('tracks a room that boiled over', () => {
    const r = reviewClass(session, [ev('boiled', { t: 100 })]);
    expect(r.awards.find((x) => x.id === 'calm')!.earned).toBe(false);
  });
});

describe('someone can complete the game', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => `seed-${i}`);
  it.each(seeds)('class %s can be taught well enough to be rewarded', (seed) => {
    const session = createSession(triangles, seed);
    const r = reviewClass(session, playWell(session));
    expect(r.helped.length).toBeGreaterThanOrEqual(GOAL.students);
    expect(r.ways.length).toBeGreaterThanOrEqual(GOAL.ways);
    expect(r.rewarded).toBe(true);
  });
});
