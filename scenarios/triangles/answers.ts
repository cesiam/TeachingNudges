import type { AnswerBank, ReplyStudent } from '../../engine/answers';
import bank from './answers.json';
import { fallbackReply, shapeReply, stateFor } from './persona';

/**
 * Precomputed student answers for the triangles class, used by the server in place of a model.
 * The server finds which kind of teacher move was said (by meaning, not exact words), then answers
 * from the student's current state.
 */
export const trianglesAnswers: AnswerBank = {
  ...(bank as Omit<AnswerBank, 'stateOf' | 'special' | 'fallback'>),
  stateOf(student, progressed) {
    if (!student) return 'classmate';
    const state = stateFor(student.type, student.misconceptionId);
    const base = state === 'barely' ? 'doodle' : state;
    if (!(base in bank.states)) return null;
    return progressed && `${base}-after` in bank.states ? `${base}-after` : base;
  },
  accepts(intent, said) {
    // Only words that actually hand over the answer count as giving it.
    return intent !== 'give-answer' || /\b102\b|\bn\s*\+\s*2\b|\bn plus (2|two)\b|\b(plus|add) (2|two)\b/i.test(said);
  },
  special(state, intent, said) {
    // A finished student offered a named shape works out that shape's rule.
    if ((state === 'finished' || state === 'finished-after') && intent === 'challenge') return shapeReply(said);
    return null;
  },
  fallback: (student: ReplyStudent | null, said, turn) => (student ? fallbackReply(student, said, turn) : 'Okay. *nods*'),
};
