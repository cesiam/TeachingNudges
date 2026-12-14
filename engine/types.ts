/** Shared engine vocabulary. Nothing in /engine may import from /scenarios. */
export type StudentType = 'doodler' | 'lost' | 'noRule' | 'finished';
export const STUDENT_TYPES: StudentType[] = ['doodler', 'lost', 'noRule', 'finished'];

/** How each kind of student tends to show up in class, in the teacher's words. */
export const TENDENCIES: Record<StudentType, string> = {
  doodler: 'Doodled in the margins',
  lost: 'Kept erasing, counted every side',
  noRule: 'Saw the pattern in words, no rule',
  finished: 'Finished early, started chatting',
};

export type BehaviorId =
  | 'D1' | 'D2' | 'D3' | 'D4'
  | 'L1' | 'L2' | 'L3' | 'L4'
  | 'S1' | 'S2' | 'S3' | 'S4'
  | 'F1' | 'F2' | 'F3' | 'F4';

export interface Appearance {
  skin: string;
  hairColor: string;
  hairShape: 'short' | 'bob' | 'curly' | 'long' | 'bun' | 'locs';
  shirt: string;
}

export interface FocalStudent {
  id: string;
  name: string;
  type: StudentType;
  seat: number;
  appearance: Appearance;
  /** The randomized subset of this type's four behaviors shown this session. */
  behaviors: BehaviorId[];
  misconceptionId: string | null;
  /** The scenario's name for how this student approaches the problem, if it gives one. */
  method: string | null;
}

export interface Session {
  seed: string;
  scenarioId: string;
  students: FocalStudent[];
}

/** Every logged event. `t` is seconds since class started. */
export type LogEvent = { t: number } & (
  | { kind: 'classStarted' }
  | { kind: 'classEnded' }
  | { kind: 'position'; x: number; z: number }
  | { kind: 'focus'; studentId: string }
  | { kind: 'look'; studentId: string; seconds: number }
  | { kind: 'triage'; studentId: string; why: string }
  | { kind: 'turn'; studentId: string; speaker: 'teacher' | 'student'; text: string; name?: string; spoken?: boolean; nonverbal?: string; with?: string[] }
  | { kind: 'prep'; advanced: string; reflection: string }
  /** After class: what the teacher noticed about one student's tendencies. */
  | { kind: 'reflection'; studentId: string; method: string | null; tendency: StudentType | null; next: string }
  /** After class: what the teacher noticed about the class as a whole. */
  | { kind: 'classReflection'; insight: string }
  | { kind: 'behavior'; studentId: string; behavior: BehaviorId; masked: boolean }
  | { kind: 'state'; studentId: string; engagement: number; note: string }
  /** Strategy-specific events. The engine stores these without interpreting them. */
  | { kind: 'scenario'; name: string; data: unknown }
);
export type NewLogEvent = LogEvent extends infer E ? (E extends LogEvent ? Omit<E, 't'> : never) : never;
