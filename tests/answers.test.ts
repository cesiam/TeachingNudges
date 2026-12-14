import { describe, expect, it } from 'vitest';
import { linesFor, pickLine } from '../engine/answers';
import { trianglesAnswers as bank } from '../scenarios/triangles/answers';

const intents = Object.keys(bank.intents);
const betty = { type: 'lost' as const, misconceptionId: 'every-side', method: 'table' };

describe('the triangles answer bank', () => {
  it('only answers moves it knows', () => {
    for (const [state, moves] of Object.entries(bank.states)) {
      for (const move of Object.keys(moves)) expect(move === 'default' || intents.includes(move), `${state}: ${move}`).toBe(true);
    }
  });
  it('every focal student has a line for every move', () => {
    for (const state of ['doodle', 'every-side', 'words', 'finished', 'doodle-after', 'every-side-after', 'words-after', 'finished-after', 'classmate']) {
      for (const move of intents) expect(linesFor(bank, state, move, null)?.length, `${state}: ${move}`).toBeGreaterThan(0);
    }
  });
  it('a student who has been helped answers from where they got to', () => {
    expect(bank.stateOf(betty, false)).toBe('every-side');
    expect(bank.stateOf(betty, true)).toBe('every-side-after');
    expect(linesFor(bank, 'every-side-after', 'ask-answer', 'table')!.join(' ')).not.toMatch(/I got 300/);
  });
  it('a finished student explains through their own way in', () => {
    expect(linesFor(bank, 'finished', 'ask-explain', 'story')![0]).toMatch(/ant/);
    expect(linesFor(bank, 'finished', 'ask-explain', 'table')![0]).toMatch(/table/);
  });
  it('only words that contain the answer count as giving it', () => {
    expect(bank.accepts!('give-answer', 'It’s 102')).toBe(true);
    expect(bank.accepts!('give-answer', 'What if you only had two?')).toBe(false);
  });
  it('does not repeat a line while others are left', () => {
    expect(pickLine(['a', 'b'], ['a'], 0)).toBe('b');
  });
});
