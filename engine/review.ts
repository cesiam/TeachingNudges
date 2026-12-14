import type { LogEvent, Session } from './types';

/** What the class needs from the teacher to be rewarded. */
export const GOAL = { students: 3, ways: 3 };

/** A need met in class, as logged. */
export interface MetNeed { moment: number; situationId: string; studentIds: string[]; representation: string | null; how: 'nudge' | 'class' }

export interface Award { id: string; title: string; detail: string; earned: boolean; core: boolean }

export interface Review {
  /** Focal students who moved forward at least once. */
  helped: string[];
  /** Distinct representations that moved a student forward, in the order they first did. */
  ways: string[];
  answersGiven: number;
  /** Whether the room ever boiled over with needs left waiting. */
  boiled: boolean;
  met: MetNeed[];
  awards: Award[];
  /** The teacher did a good job: enough students reached, in enough different ways, without giving the answer. */
  rewarded: boolean;
}

const data = <T>(log: LogEvent[], name: string) => log.flatMap((e) => (e.kind === 'scenario' && e.name === name ? [e.data as T] : []));

/** Reads the class back from its log. Used live in class and again in the debrief, so both always agree. */
export function reviewClass(session: Session, log: LogEvent[]): Review {
  const met = data<MetNeed>(log, 'met');
  const focal = new Set(session.students.map((s) => s.id));
  const helped = [...new Set(met.flatMap((m) => m.studentIds).filter((id) => focal.has(id)))];
  const ways = [...new Set(met.flatMap((m) => (m.representation ? [m.representation] : [])))];
  const answersGiven = data(log, 'gaveAnswer').length;
  const boiled = data(log, 'boiled').length > 0;

  const core = { reach: helped.length >= GOAL.students, ways: ways.length >= GOAL.ways, think: answersGiven === 0 };
  const awards: Award[] = [
    { id: 'ways', core: true, earned: core.ways, title: 'Many ways in', detail: `Students moved forward through ${ways.length} different representation${ways.length === 1 ? '' : 's'} (goal: ${GOAL.ways}).` },
    { id: 'reach', core: true, earned: core.reach, title: 'Reached the room', detail: `${helped.length} of ${session.students.length} students moved forward (goal: ${GOAL.students}).` },
    { id: 'think', core: true, earned: core.think, title: 'They did the thinking', detail: answersGiven ? `You gave the answer away ${answersGiven === 1 ? 'once' : `${answersGiven} times`}.` : 'You never gave the answer away.' },
    { id: 'calm', core: false, earned: !boiled, title: 'The room stayed with you', detail: boiled ? 'At one point too many needs were left waiting and the room boiled over.' : 'No need waited so long that the room boiled over.' },
  ];
  return { helped, ways, answersGiven, boiled, met, awards, rewarded: core.reach && core.ways && core.think };
}
