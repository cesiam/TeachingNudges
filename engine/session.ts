import behaviors from './config/behaviors.json';
import classroom from './config/classroom.json';
import roster from './config/roster.json';
import { createRng } from './rng';
import type { Scenario } from './scenario';
import { STUDENT_TYPES, type Appearance, type BehaviorId, type Session, type StudentType } from './types';

function pickBehaviors(type: StudentType, rng: ReturnType<typeof createRng>): BehaviorId[] {
  const { min, max } = classroom.behaviorsPerStudent;
  const count = min + rng.int(max - min + 1);
  const essentials = (classroom.driftEssentials[type] as string[][]).map((group) => rng.pick(group));
  const rest = rng.shuffle(behaviors[type].map((b) => b.id)).filter((id) => !essentials.includes(id));
  return [...essentials, ...rest].slice(0, Math.max(count, essentials.length)) as BehaviorId[];
}

/**
 * The student who finished early sits just left of a partner who is also focal (lost or doodler), so the
 * one they start talking to is someone the teacher can talk to. The other two sit elsewhere in the room.
 */
function placeSeats(rng: ReturnType<typeof createRng>): Record<StudentType, number> {
  const { rows, columns } = classroom;
  const [rowA, rowB, rowC] = rng.shuffle(Array.from({ length: rows }, (_, r) => r));
  const [partner, other] = rng.shuffle<StudentType>(['lost', 'doodler']);
  const dave = rowA * columns + rng.int(columns - 1);
  return { finished: dave, [partner]: dave + 1, [other]: rowB * columns + rng.int(columns), noRule: rowC * columns + rng.int(columns) } as Record<StudentType, number>;
}

/** Same seed and scenario always give the same class. */
export function createSession(scenario: Scenario, seed: string): Session {
  const rng = createRng(`${scenario.id}:${seed}`);
  const seats = placeSeats(rng);
  const shuffled = rng.shuffle(roster.names);
  const fixed = scenario.focalStudents;
  const names = fixed ? fixed.map((f) => f.name) : shuffled;
  const skin = rng.shuffle(roster.skin);
  const shirt = rng.shuffle(roster.shirt);
  const hair = rng.shuffle(roster.hairShape);

  // A scenario can fix who is who; otherwise the kinds are dealt out at random.
  const types = fixed?.every((f) => f.type) ? fixed.map((f) => f.type!) : rng.shuffle(STUDENT_TYPES);
  const students = types.map((type, i) => ({
    id: `student-${i + 1}`,
    name: names[i],
    type,
    seat: seats[type],
    appearance: {
      skin: skin[i],
      shirt: shirt[i],
      hairShape: hair[i] as Appearance['hairShape'],
      hairColor: rng.pick(roster.hairColor),
    },
    behaviors: pickBehaviors(type, rng),
    misconceptionId: fixed?.[i] && 'misconception' in fixed[i] ? fixed[i].misconception ?? null : scenario.assignMisconception(type, rng),
    method: fixed?.[i].method ?? null,
  }));
  return { seed, scenarioId: scenario.id, students };
}
