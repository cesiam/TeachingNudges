import { describe, expect, it } from 'vitest';
import { CLASS_SECONDS, MOMENT_COUNT, createMoments, judgeNudge, nudgeLands, representationsIn } from '../engine/moments';
import { createSession } from '../engine/session';
import { triangles } from '../scenarios/triangles';

const seeds = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const s = (id: string) => triangles.situations!.find((x) => x.id === id)!;
const answer = new RegExp(triangles.givesAnswer!, 'i');
const reps = triangles.representations!;

describe('needs in class', () => {
  it('are the same for the same class, and differ between classes', () => {
    const one = createMoments(triangles, createSession(triangles, 'a')).map((m) => m.situation.id);
    expect(createMoments(triangles, createSession(triangles, 'a')).map((m) => m.situation.id)).toEqual(one);
    expect(seeds.filter((x) => createMoments(triangles, createSession(triangles, x)).map((m) => m.situation.id).join() !== one.join()).length).toBeGreaterThan(0);
  });
  it.each(seeds)('class %s: distinct needs, one for every focal student, real seats, in time order', (seed) => {
    const session = createSession(triangles, seed);
    const moments = createMoments(triangles, session);
    expect(moments).toHaveLength(MOMENT_COUNT);
    expect(new Set(moments.map((m) => m.situation.id)).size).toBe(MOMENT_COUNT);
    for (const student of session.students) expect(moments.some((m) => m.seat === student.seat)).toBe(true);
    expect(moments.map((m) => m.at)).toEqual([...moments.map((m) => m.at)].sort((a, b) => a - b));
    for (const m of moments) {
      expect(m.at).toBeGreaterThan(0);
      // Every need shows with at least a minute of class left to meet it.
      expect(m.at).toBeLessThanOrEqual(CLASS_SECONDS - 60);
      if (Array.isArray(m.situation.who)) expect(m.situation.who).toContain(session.students.find((x) => x.seat === m.seat)!.type);
      if (m.situation.who === 'class') expect(m.seat).toBeNull();
    }
  });
  it.each(seeds)('class %s: each of the four brings their own need, and all four come up within the first minute', (seed) => {
    const session = createSession(triangles, seed);
    const moments = createMoments(triangles, session);
    for (const f of triangles.focalStudents!) {
      const seat = session.students.find((x) => x.name === f.name)!.seat;
      const m = moments.find((x) => x.situation.id === f.need)!;
      expect(m.seat).toBe(seat);
      expect(m.at).toBeLessThan(60);
    }
    // Dave's neighbor chat follows soon after.
    const talk = moments.find((x) => x.situation.id === 'talking')!;
    expect(talk.seat).toBe(session.students.find((x) => x.name === 'Dave')!.seat);
  });
});

describe('nudges', () => {
  it('count when they address the need', () => {
    expect(nudgeLands(s('every-side'), 'What if you only count the outside edges?', answer)).toBe(true);
    expect(nudgeLands(s('done-early'), 'Try a row of squares instead.', answer)).toBe(true);
    expect(nudgeLands(s('cant-explain'), 'How do you know it works?', answer)).toBe(true);
  });
  it('do not count when they miss it or give the answer away', () => {
    expect(nudgeLands(s('every-side'), 'Keep going, you got this.', answer)).toBe(false);
    expect(nudgeLands(s('every-side'), 'Count the outside: it is 102.', answer)).toBe(false);
    expect(nudgeLands(s('words-no-rule'), 'The rule is n + 2.', answer)).toBe(false);
  });
  it('name the representations they offer', () => {
    expect(representationsIn('Could you make a table?', reps)).toEqual(['table']);
    expect(representationsIn('Draw it, then write an equation', reps)).toEqual(['drawing', 'equation']);
    expect(representationsIn('Keep going', reps)).toEqual([]);
  });
});

describe('one way in is not enough', () => {
  const stuck = s('one-rep');
  it('a student stuck in a table is not helped by another table', () => {
    const j = judgeNudge({ situation: stuck, text: 'Try making a table', method: 'table', reps, givesAnswer: answer });
    expect(j).toMatchObject({ lands: false, blocked: 'sameOld', offered: ['table'] });
  });
  it('but a different representation helps', () => {
    expect(judgeNudge({ situation: stuck, text: 'Could you draw a picture of it?', method: 'table', reps, givesAnswer: answer }).lands).toBe(true);
  });
  it('giving the answer never counts', () => {
    expect(judgeNudge({ situation: s('words-no-rule'), text: 'Write the rule: n + 2', method: null, reps, givesAnswer: answer }).blocked).toBe('answer');
  });
});
