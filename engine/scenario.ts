import type { ComponentType } from 'react';
import type { LogEvent, Session, StudentType } from './types';
import type { Rng } from './rng';

export interface Misconception {
  id: string;
  label: string;
  description: string;
}

export interface Phase {
  id: string;
  title: string;
  instruction: string;
}

export interface DebriefProps {
  session: Session;
  log: LogEvent[];
}

export interface DebriefPanel {
  id: string;
  title: string;
  Component: ComponentType<DebriefProps>;
}

export interface WorksheetPage {
  type: StudentType | 'background';
  side: 'front' | 'back';
  studentName: string;
  misconceptionId: string | null;
  /** How this student approaches the problem, from Scenario.focalStudents. */
  method: string | null;
  /** Small number for varying background pages. */
  variant: number;
}

/** Something that can happen in class: a need a student shows, which a good nudge meets. */
export interface Situation {
  id: string;
  /** The full sentence describing the need. */
  text: string;
  /** Short name for the need. */
  label: string;
  /** What a teacher notices from across the room. */
  fromAcross: string;
  /** What is on the student's page up close. */
  upClose: string;
  /** Which kind of student it belongs to, two students together, or the whole class. */
  who: StudentType[] | 'pair' | 'class';
  /** Patterns (regular expressions) in what a teacher says that address this need. */
  nudge: string[];
  /** What the student says when a nudge lands, if the model can't answer. */
  progress: string;
  /** Met only by a way in the student isn't already using (the student is stuck in their own representation). */
  freshWay?: boolean;
}

/** A way to see the problem: a drawing, a table, a story… */
export interface Representation {
  id: string;
  label: string;
  /** A pattern for words that offer it. */
  pattern: string;
}


/**
 * The only doorway between the engine and a scenario.
 * Members marked optional are filled in by the milestone named beside them.
 */
export interface Scenario {
  id: string;
  title: string;
  subject: string;
  /** One word for the book spine, e.g. "Math". */
  subjectShort: string;
  /** Books that are not ready are shown but do not open. */
  status: 'ready' | 'comingSoon';
  strategy: { name: string; summary: string };
  problem: { title: string; before: string; after?: string };
  briefing: { goal: string; steps: string[] };
  phases: Phase[];
  misconceptions: Misconception[];
  /**
   * Optional fixed focal students. Each has a name and a way into the problem, and can also fix what kind
   * of student they are, what mistake they hold (null for none), the need they bring to class, and what
   * they are doing when class starts, in a few words ("is doodling in the margins").
   */
  focalStudents?: { name: string; method: string; type?: StudentType; misconception?: string | null; need?: string; doing?: string }[];
  referenceIds: string[];

  /** Draws the problem figure. Used by the briefing, the whiteboard and worksheets. */
  drawFigure(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  figureAlt: string;
  /** width / height */
  figureAspect: number;

  /** Which misconception a student of this type holds, or null for none. */
  assignMisconception(type: StudentType, rng: Rng): string | null;

  debriefPanels: DebriefPanel[];

  /** Draws one page of work. Background students use type 'background'. */
  drawWorksheet(ctx: CanvasRenderingContext2D, width: number, height: number, page: WorksheetPage): void;
  /** Who a focal student is and what is on their page, sent to the server so they can answer the teacher. */
  personaNotes?(type: StudentType, misconceptionId: string | null, method?: string | null): string;
  /** The needs that can come up in class. Scenarios without them play without needs or rewards. */
  situations?: Situation[];
  /** The ways into the problem the strategy asks teachers to offer. */
  representations?: Representation[];
  /** A pattern for words that hand a student the answer. Those never count as a nudge. */
  givesAnswer?: string;
  /** What a student says if the model can't answer: a reply to what the teacher said, in that student's voice. */
  /** When a nudge lands and the model can't answer: the student's step forward, following what the teacher said. */
  progressReply?(situationId: string, said: string, fallback: string): string;
  fallbackReply?(student: { type: StudentType; misconceptionId: string | null; method: string | null }, said: string, turn: number): string;
  /** Milestone 5: the strategy's own teacher moves, shown beside talking. */
  TeacherMoves?: ComponentType<DebriefProps & { studentId: string }>;
}
