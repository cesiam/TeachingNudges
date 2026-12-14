import { describe, expect, it } from 'vitest';
import { fallbackReply, progressReply } from '../scenarios/triangles/persona';

const carl = { type: 'finished' as const, misconceptionId: null, method: 'equation' };

describe('scripted replies follow what the teacher said', () => {
  it('a harder shape gets that shape’s rule', () => {
    expect(fallbackReply(carl, 'Good. Now how about another shape, like a hexagon?', 0)).toMatch(/Hexagons.*4n plus 2/);
    expect(progressReply('done-early', 'Try a row of pentagons', 'x')).toMatch(/Pentagons.*3n plus 2/);
    expect(progressReply('done-early', 'Try squares', 'x')).toMatch(/2n plus 2/);
  });
  it('the way in offered shapes the step forward', () => {
    expect(progressReply('one-rep', 'Imagine an ant walking around it', 'x')).toMatch(/ant/);
    expect(progressReply('one-rep', 'Could you draw it?', 'x')).toMatch(/draw/);
    expect(progressReply('one-rep', 'Make a table', 'x')).toMatch(/table/i);
  });
  it('falls back to the written line when nothing matches', () => {
    expect(progressReply('every-side', 'anything', 'written line')).toBe('written line');
  });
});
