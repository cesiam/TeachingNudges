import behaviors from '../config/behaviors.json';
import config from '../config/classroom.json';
import { createRng, type Rng } from '../rng';
import type { BehaviorId, FocalStudent, NewLogEvent, Session, StudentType } from '../types';
import { SEATS, SEAT_OFFSET, neighborSeat, type Point } from './layout';

export type MaskId = 'pretendWriting' | 'slideHomework' | 'stopTalking';
export interface FocalState {
  student: FocalStudent;
  pos: Point;
  behavior: BehaviorId;
  mask: MaskId | null;
  /** The lost student's late stage: head down on folded arms. */
  late: boolean;
  drifted: boolean;
  sinceAttended: number;
  /** Hand up, asking the teacher to come over. */
  calling: boolean;
}
interface Inner extends FocalState {
  driftAfter: number;
  /** Behaviors not shown yet. Everything dealt to a student appears at least once before anything repeats. */
  unseen: BehaviorId[];
  dwellLeft: number;
  near: boolean;
  willMask: boolean;
  timer: number;
}

const between = (rng: Rng, [a, b]: number[]) => a + rng.next() * (b - a);
const info = (type: StudentType, id: BehaviorId) => behaviors[type].find((b) => b.id === id)!;

/** Decides what each focal student does: cycling, drifting while unattended, and reacting when the teacher is close. */
export class Director {
  states: FocalState[];
  private inner: Inner[];
  private rng: Rng;

  constructor(session: Session, private log: (e: NewLogEvent) => void = () => {}) {
    this.rng = createRng(`${session.scenarioId}:${session.seed}:director`);
    this.inner = session.students.map((student) => {
      const d = config.drift[student.type];
      const s: Inner = {
        student,
        pos: { x: SEATS[student.seat].x, z: SEATS[student.seat].z + SEAT_OFFSET },
        behavior: student.behaviors[0], mask: null, late: false, drifted: false, sinceAttended: 0, calling: false,
        driftAfter: d ? between(this.rng, d.after) : Infinity,
        unseen: [], dwellLeft: 0, near: false, willMask: false, timer: 0,
      };
      // Random order, with the ones drift leads to after the others.
      const late: string[] = config.drift[student.type]?.to ?? [];
      const order = this.rng.shuffle(student.behaviors);
      s.unseen = [...order.filter((b) => !late.includes(b)), ...order.filter((b) => late.includes(b))];
      this.choose(s, true);
      return s;
    });
    this.states = this.inner;
  }

  private choose(s: Inner, first = false) {
    const late = (config.drift[s.student.type]?.to ?? []) as BehaviorId[];
    const driftTo = late.filter((b) => s.student.behaviors.includes(b));
    // Before drifting, students show their other behaviors. Drift then pulls toward the late ones.
    const early = s.student.behaviors.filter((b) => !driftTo.includes(b));
    const pool = s.drifted && driftTo.length && this.rng.next() < config.driftPull ? driftTo : early;
    const fresh = pool.filter((b) => b !== s.behavior);
    // The bag comes first, unless the student has drifted and is pulled elsewhere.
    const next = s.unseen.find((b) => !s.drifted || pool.includes(b)) ?? this.rng.pick(fresh.length ? fresh : pool);
    s.behavior = next;
    s.unseen = s.unseen.filter((b) => b !== next);
    s.dwellLeft = between(this.rng, info(s.student.type, s.behavior).dwell);
    if (first) s.dwellLeft *= 0.4 + this.rng.next() * 0.6;
    this.log({ kind: 'behavior', studentId: s.student.id, behavior: s.behavior, masked: !!s.mask });
  }

  /** Puts a student's hand up to ask for the teacher, or takes it down. */
  setCalling(studentId: string, on: boolean) {
    const s = this.inner.find((x) => x.student.id === studentId);
    if (s) s.calling = on;
  }

  /** The teacher spent real attention here (looked at work or talked). Drift starts over. */
  attend(studentId: string) {
    const s = this.inner.find((x) => x.student.id === studentId);
    if (!s) return;
    s.sinceAttended = 0;
    s.calling = false;
    if (s.drifted) {
      s.drifted = false;
      s.late = false;
      this.choose(s);
    }
  }

  update(dt: number, teacher: Point, lookingAt: string | null) {
    const { proximity } = config;
    for (const s of this.inner) {
      const looked = lookingAt === s.student.id;
      if (!looked) s.sinceAttended += dt;
      if (!s.drifted && s.sinceAttended > s.driftAfter) {
        s.drifted = true;
        this.choose(s);
      }
      s.late = s.student.type === 'lost' && s.behavior === 'L4' && s.sinceAttended > s.driftAfter + config.lateStageAfter;

      s.dwellLeft -= dt;
      if (s.dwellLeft <= 0 && !looked && !s.mask) this.choose(s);

      const dist = Math.hypot(teacher.x - s.pos.x, teacher.z - s.pos.z);
      const near = dist < (s.near ? proximity.leave : proximity.enter);
      if (near !== s.near) {
        s.near = near;
        if (near) s.willMask = this.rng.next() < proximity.maskChance;
        s.timer = between(this.rng, near ? proximity.reactDelay : proximity.lingerAfterLeaving);
      }
      s.timer -= dt;
      const masksAs = info(s.student.type, s.behavior).masksAs as MaskId | null;
      const next = s.near ? (s.willMask && s.timer <= 0 ? masksAs : s.mask) : s.timer <= 0 ? null : s.mask;
      if (next !== s.mask) {
        s.mask = next;
        this.log({ kind: 'behavior', studentId: s.student.id, behavior: s.behavior, masked: !!next });
      }
    }
  }

  /** Seats whose owner is being talked to by a focal student right now. */
  listening(seat: number): number {
    for (const s of this.inner) {
      if (!s.mask && s.behavior === 'F3' && neighborSeat(s.student.seat) === seat) return s.student.seat > seat ? 1 : -1;
    }
    return 0;
  }
}
