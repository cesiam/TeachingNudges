import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import config from '../config/classroom.json';
import rosterConfig from '../config/roster.json';
import { createRng } from '../rng';
import type { SessionLog } from '../log';
import type { Scenario, WorksheetPage } from '../scenario';
import type { Appearance, Session } from '../types';
import { Director } from './director';
import { Notebook } from './Notebook';
import { SEATS, findPath, neighborSeat } from './layout';
import { CLASS_SECONDS, createMoments, judgeNudge, nudgeLands, representationsIn } from '../moments';
import { GOAL, reviewClass } from '../review';
import { withArticle } from '../text';
import { Player, newTeacher, type Teacher } from './Player';
import type { PageTextures, Rig } from './rig';
import { Room } from './Room';
import { SayBox, type ChatLine } from './SayBox';
import { askStudent, type Turn } from './replies';
import behaviorConfig from '../config/behaviors.json';
import { Student, type SeatedStudent } from './Student';
import { canvasTexture } from './textures';
import './classroom.css';

const PAGE_W = 1024;
const PAGE_H = 1448;

function seatEveryone(session: Session, director: Director): SeatedStudent[] {
  const rng = createRng(`${session.scenarioId}:${session.seed}:background`);
  const taken = new Set(session.students.map((s) => s.name));
  const names = rng.shuffle(rosterConfig.names.filter((n) => !taken.has(n)));
  return SEATS.map((_, seat) => {
    const focal = director.states.find((s) => s.student.seat === seat) ?? null;
    return {
      seat,
      focal,
      name: focal?.student.name ?? names[seat % names.length],
      appearance: focal?.student.appearance ?? {
        skin: rng.pick(rosterConfig.skin),
        hairColor: rng.pick(rosterConfig.hairColor),
        hairShape: rng.pick(rosterConfig.hairShape) as Appearance['hairShape'],
        shirt: rng.pick(rosterConfig.shirt),
      },
    };
  });
}

/** Focal students get their own pages. Background students share three. */
function makePages(scenario: Scenario, people: SeatedStudent[]) {
  const all: THREE.Texture[] = [];
  const keep = (t: THREE.Texture) => { all.push(t); return t; };
  const draw = (page: WorksheetPage) => keep(canvasTexture(PAGE_W, PAGE_H, (ctx, w, h) => scenario.drawWorksheet(ctx, w, h, page)));
  const blank = keep(canvasTexture(8, 8, () => undefined));
  const shared = [0, 1, 2].map((variant): PageTextures => ({
    front: draw({ type: 'background', side: 'front', studentName: '', misconceptionId: null, method: null, variant }),
    back: blank,
  }));
  const bySeat = people.map(({ seat, focal }): PageTextures => {
    if (!focal) return shared[seat % 3];
    const { type, name, misconceptionId, method } = focal.student;
    const page = { type, studentName: name, misconceptionId, method, variant: 0 };
    return {
      front: draw({ ...page, side: 'front' }),
      back: draw({ ...page, side: 'back' }),
    };
  });
  return { bySeat, dispose: () => all.forEach((t) => t.dispose()) };
}

function Simulation({ director, teacher, people, running, log, clock }: {
  director: Director; teacher: Teacher; people: SeatedStudent[]; running: boolean; log: SessionLog; clock: { t: number };
}) {
  const lastPos = useRef(0);
  const attended = useRef({ seat: -1, t: 0 });
  useFrame((_, rawDt) => {
    if (!running) return;
    const dt = Math.min(rawDt, 0.1);
    clock.t += dt;
    const focal = teacher.looking === null ? null : people[teacher.looking].focal;
    director.update(dt, teacher.pos, focal?.student.id ?? null);
    const a = attended.current;
    if (a.seat !== (teacher.looking ?? -1)) { a.seat = teacher.looking ?? -1; a.t = 0; }
    const before = a.t;
    a.t += dt;
    if (focal && before < config.attendSeconds && a.t >= config.attendSeconds) director.attend(focal.student.id);
    if (clock.t - lastPos.current >= 1) {
      lastPos.current = clock.t;
      log.add({ kind: 'position', x: +teacher.pos.x.toFixed(2), z: +teacher.pos.z.toFixed(2) });
    }
  }, -1);
  return null;
}

export interface Prep { advanced: string; reflection: string }

/** Stands for the whole class in the conversation record. */
const CLASS = -1;


/** A need whose moment has come, shown as a call until the teacher deals with it or waves it off. */
interface Demand { id: number; moment: number; text: string; again: number }


/** A short note from the room about what just happened, and what to try. */
/** Times the room can boil over before the class ends. */
const MAX_STRIKES = 3;

export function Classroom3D({ scenario, session, log, prep, onEnd }: { scenario: Scenario; session: Session; log: SessionLog; prep: Prep | null; onEnd: () => void }) {
  const director = useMemo(() => new Director(session, (e) => log.add(e)), [session, log]);
  const teacher = useMemo(newTeacher, [session]);
  const people = useMemo(() => seatEveryone(session, director), [session, director]);
  const pages = useMemo(() => makePages(scenario, people), [scenario, people]);
  const clock = useMemo(() => ({ t: 0 }), [session]);
  const [started, setStarted] = useState(false);
  /** Whether students answer with the model. Without it they fall back to scripted lines that don't read what was said. */
  const [live, setLive] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/health').then((r) => r.json()).then((h) => setLive(!!h.modelConfigured)).catch(() => setLive(false));
  }, []);
  const [focused, setFocused] = useState<number | null>(null);
  const [looking, setLooking] = useState<number | null>(null);
  const [debug, setDebug] = useState(false);
  const [locked, setLocked] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lookingAt = useRef<number | null>(null);

  useEffect(() => () => pages.dispose(), [pages]);

  const rigs = useMemo(() => new Map<number, Rig>(), [people]);

  // ── Conversation: every line said, so each student can answer in context ──
  const chat = useRef<{ id: number; seats: number[]; seat: number | null; text: string }[]>([]);
  const [, setChatVersion] = useState(0);
  const [waiting, setWaiting] = useState<number[]>([]);
  const problemText = [scenario.problem.before, scenario.problem.after].filter(Boolean).join(' ');
  const personaFor = (seat: number) => {
    const f = people[seat].focal;
    if (!f) return 'You are a classmate who is quietly working on the problem and doing fine. You are polite and brief, and a little surprised the teacher stopped at your desk.';
    const doing = behaviorConfig[f.student.type].find((b) => b.id === f.behavior)?.name;
    const notes = scenario.personaNotes?.(f.student.type, f.student.misconceptionId, f.student.method) ?? '';
    return `${notes}${doing ? `\nWhat you were doing when the teacher came over: ${doing.toLowerCase()}.` : ''}`;
  };
  const historyFor = (seat: number): Turn[] => chat.current
    .filter((l) => l.seat === seat || (l.seat === null && l.seats.includes(seat)))
    .map((l) => ({ speaker: l.seat === null ? 'teacher' : 'student', text: l.text }));
  /** Where the chat on screen starts: it clears each time the teacher goes to a different student. */
  const visit = useRef({ seat: -1, from: 0 });
  const linesFor = (seats: number[], from = 0): ChatLine[] => chat.current
    .filter((l) => l.id >= from && l.seats.some((x) => seats.includes(x)))
    .map((l) => ({ id: l.id, teacher: l.seat === null, who: l.seat === null ? 'You' : people[l.seat].name, text: l.text }));

  // ── Speaking to the whole class ──
  const [toClass, setToClass] = useState(false);
  const [classWaiting, setClassWaiting] = useState<number[]>([]);
  const sayToClass = (text: string, spoken: boolean) => {
    log.add({ kind: 'turn', studentId: 'class', name: 'the class', speaker: 'teacher', text, spoken });
    if (givesAnswer?.test(text)) gaveAnswer();
    moments.forEach((m, i) => {
      if (statusRef.current[i] !== 'active') return;
      if (m.situation.who === 'class' || (m.situation.who === 'pair' && nudgeLands(m.situation, text, givesAnswer))) {
        const studentIds = m.seat === null ? [] : [m.seat, neighborSeat(m.seat)].flatMap((seat) => (people[seat]?.focal ? [people[seat].focal!.student.id] : []));
        meet(i, 'class', studentIds, representationsIn(text, reps)[0] ?? null);
      }
    });
    chat.current.push({ id: chat.current.length, seats: [CLASS], seat: null, text });
    setChatVersion((v) => v + 1);
    // One or two students speak up; the rest just listen.
    const focal = director.states.map((x) => x.student.seat).sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.5 ? 1 : 2);
    for (const seat of focal) {
      const f = people[seat].focal!;
      setClassWaiting((w) => [...w, seat]);
      void askStudent({
        name: people[seat].name, type: f.student.type, persona: personaFor(seat), problem: problemText,
        history: historyFor(seat), said: `(The teacher says this to the whole class, not just you.) ${text}`, with: ['the whole class'],
      }, scenario.fallbackReply ? (said, turn) => scenario.fallbackReply!(f.student, said, turn) : undefined).then(({ text: reply, scripted }) => {
        chat.current.push({ id: chat.current.length, seats: [CLASS], seat, text: reply });
        log.add({ kind: 'turn', studentId: idOf(seat), name: people[seat].name, speaker: 'student', text: reply, with: ['the whole class'], ...(scripted ? { nonverbal: 'scripted' } : {}) });
        setClassWaiting((w) => w.filter((x) => x !== seat));
        setChatVersion((v) => v + 1);
      });
    }
  };


  // ── The class: needs appear, nudges meet them, waiting needs make the room restless ──
  const moments = useMemo(() => createMoments(scenario, session), [scenario, session]);
  const reps = scenario.representations ?? [];
  const repLabel = (id: string | null | undefined) => reps.find((r) => r.id === id)?.label.toLowerCase() ?? id ?? '';
  const givesAnswer = useMemo(() => (scenario.givesAnswer ? new RegExp(scenario.givesAnswer, 'i') : null), [scenario]);
  const [status, setStatus] = useState<('waiting' | 'active' | 'met')[]>(() => moments.map(() => 'waiting'));
  const statusRef = useRef(status);
  statusRef.current = status;
  const [demands, setDemands] = useState<Demand[]>([]);
  const [pressure, setPressure] = useState(0);
  const pressureRef = useRef(0);
  const [timeLeft, setTimeLeft] = useState(CLASS_SECONDS);
  const [over, setOver] = useState(false);
  const pull = useRef({ nextId: 0, snoozed: [] as (Demand & { at: number })[] });
  const [review, setReview] = useState(() => reviewClass(session, log.events));
  const rewardShown = useRef(false);
  /** Times the room has boiled over. The third ends the class. */
  const strikesRef = useRef(0);
  const [strikes, setStrikes] = useState(0);
  const [endedBy, setEndedBy] = useState<'time' | 'boiled'>('time');
  /** Stars lit right now. Ones that start lit (never gave the answer, calm room) don't celebrate. */
  const lit = useRef(new Set(review.awards.filter((a) => a.earned).map((a) => a.id)));
  const [burst, setBurst] = useState<{ id: number; title: string; big: boolean; detail?: string } | null>(null);
  const burstId = useRef(0);
  const celebrate = (title: string, big: boolean, detail?: string) => {
    const id = ++burstId.current;
    setBurst({ id, title, big, detail });
    setTimeout(() => setBurst((b) => (b?.id === id ? null : b)), big ? 4200 : 2600);
  };
  const refresh = () => {
    const r = reviewClass(session, log.events);
    setReview(r);
    const fresh = r.awards.filter((a) => a.earned && !lit.current.has(a.id));
    lit.current = new Set(r.awards.filter((a) => a.earned).map((a) => a.id));
    if (r.rewarded && !rewardShown.current) {
      rewardShown.current = true;
      log.add({ kind: 'scenario', name: 'rewarded', data: { helped: r.helped.length, ways: r.ways } });
      celebrate('Well taught', true, `${r.helped.length} students reached through ${r.ways.length} different ways in, and they did the thinking.`);
    } else if (fresh.length) celebrate(fresh[0].title, false);
    return r;
  };
  const gaveAnswer = () => {
    log.add({ kind: 'scenario', name: 'gaveAnswer', data: {} });
    refresh();
  };

  const nameAt = (seat: number | null) => (seat === null ? 'The class' : people[seat].name);
  /** What the teacher notices. Waved off, it comes back more urgently, then the student gives up. */
  const cueText = (i: number, again: number) => {
    const { situation: s, seat } = moments[i];
    if (s.who === 'class') return again ? 'The clock is almost out. Nobody has shared yet.' : s.fromAcross;
    const who = s.who === 'pair' && seat !== null ? `${nameAt(seat)} and ${nameAt(neighborSeat(seat))}` : nameAt(seat);
    return [`${who}: ${s.fromAcross}`, `${who}: still the same. Others are noticing.`, `${who} ${s.who === 'pair' ? 'have' : 'has'} given up on the problem for now.`][Math.min(again, 2)];
  };
  /** Whether the teacher is standing with the student (or the pair) this need belongs to. */
  const withTeacher = (i: number) => {
    const { situation, seat } = moments[i];
    if (seat === null || teacher.focused === null) return false;
    return seat === teacher.focused || (situation.who === 'pair' && neighborSeat(seat) === teacher.focused);
  };
  const bump = (by: number) => {
    pressureRef.current = Math.max(0, Math.min(100, pressureRef.current + by));
    setPressure(pressureRef.current);
  };
  /** A need is met. */
  const meet = (i: number, how: 'nudge' | 'class', studentIds: string[], representation: string | null) => {
    if (statusRef.current[i] !== 'active') return;
    const next = statusRef.current.map((x, k) => (k === i ? 'met' : x));
    statusRef.current = next;
    setStatus(next);
    bump(-18);
    setDemands((all) => all.filter((d) => d.moment !== i));
    pull.current.snoozed = pull.current.snoozed.filter((d) => d.moment !== i);
    const seat = moments[i].seat;
    if (seat !== null && people[seat].focal) director.setCalling(people[seat].focal!.student.id, false);
    log.add({ kind: 'scenario', name: 'met', data: { moment: i, situationId: moments[i].situation.id, studentIds, representation, how } });
    refresh();
  };
  useEffect(() => {
    if (!started || over || !moments.length) return;
    const id = setInterval(() => {
      const t = clock.t;
      setTimeLeft(Math.max(0, Math.ceil(CLASS_SECONDS - t)));
      if (t >= CLASS_SECONDS) {
        log.add({ kind: 'scenario', name: 'result', data: { result: 'time', pressure: Math.round(pressureRef.current) } });
        return setOver(true);
      }
      const add = (moment: number, again: number) => {
        const seat = moments[moment].seat;
        // No call for the student the teacher is already with: they can see it for themselves.
        if (withTeacher(moment)) return;
        // A student kept waiting puts a hand up and keeps it there.
        if (again > 0 && seat !== null && people[seat].focal) director.setCalling(people[seat].focal!.student.id, true);
        // One call per student: a newer cue replaces the one already showing for them.
        const sameStudent = (d: Demand) => seat !== null && moments[d.moment].seat === seat;
        setDemands((all) => [...all.filter((d) => !sameStudent(d)), { id: pull.current.nextId++, moment, text: cueText(moment, again), again }]);
      };
      // A need's moment arrives.
      moments.forEach((m, i) => {
        if (statusRef.current[i] !== 'waiting' || t < m.at) return;
        statusRef.current = statusRef.current.map((x, k) => (k === i ? 'active' : x));
        setStatus(statusRef.current);
        log.add({ kind: 'scenario', name: 'shown', data: { moment: i, situationId: m.situation.id } });
        add(i, 0);
      });
      // Waved off, it comes back 20 seconds later.
      const due = pull.current.snoozed.find((d) => t - d.at > 20 && !withTeacher(d.moment));
      if (due) {
        pull.current.snoozed = pull.current.snoozed.filter((d) => d !== due);
        add(due.moment, due.again + 1);
      }
      // Every waiting need makes the room more restless. Full, it boils over and settles a little; the third time, class ends.
      const open = statusRef.current.filter((x) => x === 'active').length;
      bump(open * 0.15);
      if (pressureRef.current >= 100) {
        log.add({ kind: 'scenario', name: 'boiled', data: { t: Math.round(t) } });
        strikesRef.current += 1;
        setStrikes(strikesRef.current);
        refresh();
        if (strikesRef.current >= MAX_STRIKES) {
          log.add({ kind: 'scenario', name: 'result', data: { result: 'boiled', pressure: 100 } });
          setEndedBy('boiled');
          return setOver(true);
        }
        bump(-35);
      }
    }, 500);
    return () => clearInterval(id);
  }, [started, over]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Students being talked to while the teacher faces them. They turn to the teacher. */
  const addressed = useRef<number[]>([]);
  const talkingTo = (seat: number) => (teacher.focused !== null && teacher.looking === null && (seat === teacher.focused || addressed.current.includes(seat)) ? teacher.pos : null);
  const idOf = (seat: number) => people[seat].focal?.student.id ?? `seat-${seat + 1}`;
  /** The need this student has, if any: one already showing, or else their next one, which talking to them brings out early. */
  const needOf = (seat: number) => {
    const theirs = (m: (typeof moments)[number]) => m.situation.who !== 'class' && m.seat !== null && (m.seat === seat || (m.situation.who === 'pair' && neighborSeat(m.seat) === seat));
    const active = moments.findIndex((m, i) => statusRef.current[i] === 'active' && theirs(m));
    if (active >= 0) return active;
    const next = moments.findIndex((m, i) => statusRef.current[i] === 'waiting' && theirs(m));
    if (next < 0) return -1;
    statusRef.current = statusRef.current.map((x, k) => (k === next ? 'active' : x));
    setStatus(statusRef.current);
    log.add({ kind: 'scenario', name: 'shown', data: { moment: next, situationId: moments[next].situation.id, early: true } });
    return next;
  };
  /** Says something to one student, who answers in their own voice. */
  const say = (seat: number, text: string, spoken: boolean) => {
    const history = historyFor(seat);
    log.add({ kind: 'turn', studentId: idOf(seat), name: people[seat].name, speaker: 'teacher', text, spoken });
    director.attend(idOf(seat));
    chat.current.push({ id: chat.current.length, seats: [seat], seat: null, text });
    setChatVersion((v) => v + 1);
    if (givesAnswer?.test(text)) gaveAnswer();
    setWaiting((w) => [...w, seat]);
    const f = people[seat].focal;
    const need = f ? needOf(seat) : -1;
    const situation = need >= 0 ? moments[need].situation : null;
    const method = f?.student.method ?? null;
    const { offered, lands, blocked } = judgeNudge({ situation, text, method, reps, givesAnswer });
    void askStudent({
      name: people[seat].name, type: f?.student.type ?? null, persona: personaFor(seat), problem: problemText,
      history, said: text, need: situation?.text,
    }, (said, turn) => (lands && situation?.progress ? (scenario.progressReply?.(situation.id, said, situation.progress) ?? situation.progress) : f && scenario.fallbackReply ? scenario.fallbackReply(f.student, said, turn) : 'Okay.')).then(({ text: reply, scripted, progress }) => {
      // The model judges whether the nudge helped when it can; otherwise the nudge patterns do.
      const moved = !!situation && !blocked && (scripted || progress === undefined ? lands : progress);
      if (moved) {
        const studentIds = moments[need].situation.who === 'pair' ? [moments[need].seat!, neighborSeat(moments[need].seat!)].flatMap((x) => (people[x]?.focal ? [people[x].focal!.student.id] : [])) : [idOf(seat)];
        meet(need, 'nudge', studentIds, offered[0] ?? null);
      }
      chat.current.push({ id: chat.current.length, seats: [seat], seat, text: reply });
      log.add({ kind: 'turn', studentId: idOf(seat), name: people[seat].name, speaker: 'student', text: reply, ...(scripted ? { nonverbal: 'scripted' } : {}) });
      setWaiting((w) => w.filter((x) => x !== seat));
      setChatVersion((v) => v + 1);
      refresh();
    });
  };
  const lock = () => {
    const canvas = root.current?.querySelector('canvas');
    // Browsers may refuse pointer lock; dragging to look still works.
    void Promise.resolve(canvas?.requestPointerLock()).catch(() => undefined);
  };
  useEffect(() => {
    const change = () => setLocked(!!document.pointerLockElement);
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.code === 'Backquote') setDebug((d) => !d);
      if (e.code === 'KeyM' && started && !document.pointerLockElement) lock();
    };
    document.addEventListener('pointerlockchange', change);
    addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerlockchange', change); removeEventListener('keydown', key); };
  }, [started, teacher]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // For the automated playtest only.
    Object.assign(window, { __tn: { teacher, director, people, clock, moments, seats: SEATS, met: () => statusRef.current.filter((x) => x === 'met').length, walkTo: (x: number, z: number) => { teacher.path = findPath(teacher.pos, { x, z }); } } });
  }, [teacher, director, people, moments]);

  // Debug labels that would cover each other are lifted until they don't.
  useEffect(() => {
    if (!debug) return;
    const id = setInterval(() => {
      const placed: DOMRect[] = [];
      const labels = [...root.current!.querySelectorAll<HTMLElement>('.debug-label')].map((el) => {
        el.style.transform = '';
        return { el, r: el.getBoundingClientRect() };
      });
      labels.sort((a, b) => b.r.bottom - a.r.bottom);
      for (const { el, r } of labels) {
        let y = r.top;
        for (let again = true; again; ) {
          again = false;
          for (const q of placed) if (r.left < q.right + 4 && q.left < r.right + 4 && y < q.bottom + 4 && q.top < y + r.height + 4) { y = q.top - r.height - 5; again = true; }
        }
        el.style.transform = `translateY(${y - r.top}px)`;
        placed.push(new DOMRect(r.left, y, r.width, r.height));
      }
    }, 100);
    return () => clearInterval(id);
  }, [debug]);

  const onFocus = (seat: number | null) => {
    setFocused(seat);
    addressed.current = seat === null ? [] : [seat];
    // The cursor is needed for talking and drawing.
    if (seat !== null && document.pointerLockElement) document.exitPointerLock();
    const focal = seat === null ? null : people[seat].focal;
    if (focal) log.add({ kind: 'focus', studentId: focal.student.id });
    if (seat !== null && seat !== visit.current.seat) visit.current = { seat, from: chat.current.length };
    // Going to a student closes the class conversation: one conversation at a time.
    if (seat !== null) setToClass(false);
    if (seat !== null) {
      // Arriving answers the call; the need itself is met only by a good nudge.
      if (focal) director.setCalling(focal.student.id, false);
      const here = (d: Demand) => moments[d.moment].seat === seat || (moments[d.moment].situation.who === 'pair' && neighborSeat(moments[d.moment].seat!) === seat);
      pull.current.snoozed = pull.current.snoozed.filter((d) => !here(d));
      setDemands((all) => all.filter((d) => !here(d)));
    }
  };
  const walkOver = (d: Demand) => {
    log.add({ kind: 'scenario', name: 'call', data: { moment: d.moment, answered: true } });
    const seat = moments[d.moment].seat;
    // The class is spoken to from the room: leave any student first, so the teacher can still walk and look.
    if (seat === null) { teacher.leave = true; setToClass(true); setDemands((all) => all.filter((x) => x.id !== d.id)); return; }
    teacher.walkTo = seat;
  };
  const notYet = (d: Demand) => {
    log.add({ kind: 'scenario', name: 'call', data: { moment: d.moment, answered: false, again: d.again } });
    setDemands((all) => all.filter((x) => x.id !== d.id));
    // No notice, no hand: they lower it while they wait, and raise it again when the notice comes back.
    const seat = moments[d.moment].seat;
    if (seat !== null && people[seat].focal) director.setCalling(people[seat].focal!.student.id, false);
    // The third time, they give up: it stops asking, and the room feels it.
    if (d.again >= 2) bump(10);
    else pull.current.snoozed.push({ ...d, at: clock.t });
  };
  const onLook = (seat: number | null, seconds: number) => {
    const was = lookingAt.current;
    const person = was === null ? null : people[was].focal;
    if (seat === null && person) log.add({ kind: 'look', studentId: person.student.id, seconds: +seconds.toFixed(1) });
    lookingAt.current = seat;
    setLooking(seat);
  };
  const end = () => {
    if (document.pointerLockElement) document.exitPointerLock();
    teacher.looking = null;
    onEnd();
  };

  return (
    <div className="classroom" ref={root}>
      <Canvas shadows="soft" dpr={[1, 1.75]} camera={{ fov: 62, near: 0.05, far: 30 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}>
        <color attach="background" args={['#d8ccb4']} />
        {/* Soft sky fill, warm bounce from the floor, and the ceiling panels */}
        <hemisphereLight args={['#fff4e2', '#8f7a60', 1.35]} />
        <ambientLight intensity={0.25} color="#fff1dc" />
        <pointLight position={[0, 2.9, -2]} intensity={6} distance={9} decay={1.6} color="#fff6e6" />
        <pointLight position={[0, 2.9, 3]} intensity={5} distance={9} decay={1.6} color="#fff6e6" />
        <directionalLight
          position={[9, 6.2, -1.5]} intensity={2.6} color="#ffe3b8" castShadow
          shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.02} shadow-radius={6}
          shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-camera-far={20}
        />
        <Room scenario={scenario} elapsed={() => clock.t} />
        {people.map((p) => (
          <Student key={p.seat} who={p} pages={pages.bySeat[p.seat]} isLooked={(seat) => teacher.looking === seat} listening={(seat) => director.listening(seat)} talkingTo={talkingTo} debug={debug} rigs={rigs} />
        ))}
        <Player teacher={teacher} active={started && !over} onFocus={onFocus} onLook={onLook} />
        <Simulation director={director} teacher={teacher} people={people} running={started} log={log} clock={clock} />
      </Canvas>

      {!started && (
        <div className="start">
          <div>
            <h1>{scenario.title}</h1>
            <p>{scenario.phases[0].instruction}</p>
            {moments.length > 0 && (
              <ol className="rules">
                <li><b>Meet needs.</b> Nudge students forward without giving the answer.</li>
                <li><b>One student at a time.</b> Only the student you’re with hears you. The others keep waiting.</li>
                <li><b>Earn stars.</b> {GOAL.students} students, {GOAL.ways} ways in, no answers given.</li>
                <li><b>Watch the room.</b> Three overflows of the restlessness bar end class.</li>
              </ol>
            )}
            {prep && (
              <div className="prep-recap">
                <p><b>Ready for students who finish:</b> {prep.advanced}</p>
                <p><b>If a student needs a different representation:</b> {prep.reflection}</p>
              </div>
            )}
            <dl>
              <dt>Look</dt><dd>Drag, and scroll to zoom.</dd>
              <dt>Move</dt><dd>Click the floor, or use W A S D.</dd>
              <dt>Read</dt><dd>Click a student to open their notebook.</dd>
              <dt>Talk</dt><dd>Press “Talk to”, then type or speak.</dd>
              <dt>Leave</dt><dd>Press “Back to walking”.</dd>
            </dl>
            {live === false && <p className="offline-note">No AI key is set, so students will answer with scripted lines that don’t read what you say.</p>}
            <button onClick={() => { setStarted(true); }}>Walk in</button>
          </div>
        </div>
      )}
      {started && (
        <>
          {locked && looking === null && <div className="crosshair" />}
          {focused === null && looking === null && (
            <div className="hud">
              {!locked && <button onClick={lock}>Free look (M)</button>}
              <button onClick={() => setToClass((v) => !v)} aria-pressed={toClass}>Speak to the class</button>
              <button onClick={end}>End class</button>
            </div>
          )}
          {demands.length > 0 && (
            <div className="calls" role="region" aria-label="What needs you">
              {demands.map((d) => (
                <div key={d.id} className={`call${d.again ? ' again' : ''}`} role="alert">
                  <p className="call-where">{moments[d.moment].seat === null ? 'The whole class' : 'Across the room'}</p>
                  <p>{d.text}</p>
                  <div className="call-actions">
                    <button onClick={() => walkOver(d)}>{moments[d.moment].seat === null ? 'Speak to the class' : 'Walk over'}</button>
                    <button className="plain" onClick={() => notYet(d)}>In a minute</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {moments.length > 0 && (
            <div className={`room-meter${pressure > 70 ? ' high' : ''}`} aria-label="How restless the room is">
              <span className="mono room-time">{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</span>
              <span className="room-bar">
                <span className="room-label">
                  <span className="mono">Restlessness</span>
                  <span className="strikes" aria-label={`Boiled over ${strikes} of ${MAX_STRIKES} times`}>
                    {Array.from({ length: MAX_STRIKES }, (_, i) => <i key={i} className={i < strikes ? 'on' : undefined} />)}
                  </span>
                </span>
                <span className="pressure" role="meter" aria-label="How restless the room is" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pressure)}><i style={{ transform: `scaleX(${pressure / 100})` }} /></span>
              </span>
            </div>
          )}
          {moments.length > 0 && (
            <div className="status" aria-label="How the class is going">
              <span className="stars" aria-label={`${review.awards.filter((a) => a.earned).length} of ${review.awards.length} stars`}>
                {review.awards.map((a) => <span key={a.id} className={`${a.earned ? 'on' : ''}${a.core ? ' core' : ''}${burst && burst.title === a.title ? ' pop' : ''}`} title={`${a.title}: ${a.detail}`}>★</span>)}
              </span>
              <span className="mono">{review.helped.length} of {session.students.length} focus students reached</span>
              <span className="ways" aria-label={`Ways in that worked: ${review.ways.length} of ${GOAL.ways}`}>
                <span className="mono">Ways in</span>
                {reps.map((r) => <i key={r.id} className={review.ways.includes(r.id) ? 'on' : undefined} title={r.label}>{r.label}</i>)}
              </span>
              {review.rewarded && <span className="mono ribbon">★ Well taught</span>}
            </div>
          )}
          {burst && (
            <div key={burst.id} className={`star-burst${burst.big ? ' big' : ''}`} role="status">
              <span className="burst-star" aria-hidden="true">★{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` } as React.CSSProperties} />)}</span>
              <span className="burst-text"><span className="mono">{burst.big ? 'Class rewarded' : 'Star earned'}</span>{burst.title}{burst.detail && <small>{burst.detail}</small>}</span>
            </div>
          )}
          {over && (() => {
            // Read straight from the log, so it says exactly what happened with each student.
            const visited = new Set(log.events.flatMap((e) => (e.kind === 'focus' ? [e.studentId] : [])));
            const talked = new Set(log.events.flatMap((e) => (e.kind === 'turn' && e.speaker === 'teacher' ? [e.studentId] : [])));
            return (
              <div className="start result">
                <div>
                  <h1>{endedBy === 'boiled' ? 'The room boiled over.' : 'Class is over.'}</h1>
                  <p>{endedBy === 'boiled'
                    ? `Too many students were left waiting, and the room overflowed ${MAX_STRIKES} times. Class ended early.`
                    : review.rewarded ? 'Well taught. You reached your students in more than one way and let them do the thinking.'
                    : `${review.helped.length} of ${session.students.length} focus students moved forward, through ${review.ways.length} ${review.ways.length === 1 ? 'way' : 'ways'} in.`}</p>
                  <ul className="result-students">
                    {session.students.map((st) => {
                      const helped = review.met.filter((m) => m.studentIds.includes(st.id));
                      const ways = [...new Set(helped.flatMap((m) => (m.representation ? [repLabel(m.representation)] : [])))];
                      const line = helped.length
                        ? `moved forward${ways.length ? ` with ${ways.map(withArticle).join(' and ')}` : ''}.`
                        : talked.has(st.id) ? 'you talked, but they haven’t moved forward yet. What you said didn’t reach what they needed.'
                        : visited.has(st.id) ? 'you stopped by but didn’t talk with them.'
                        : 'you didn’t get to them.';
                      return <li key={st.id} className={helped.length ? 'met' : undefined}><b>{st.name}</b> {line}</li>;
                    })}
                  </ul>
                  <p className="dim">Before the debrief, take a minute to reflect on your students and the class.</p>
                  <button onClick={end}>Reflect on your class</button>
                </div>
              </div>
            );
          })()}
          {toClass && (
            <div className="class-say">
              <SayBox key="class" name="the class" lines={linesFor([CLASS])}
                waiting={classWaiting.map((w) => people[w].name)} onSay={(text, spoken) => sayToClass(text, spoken)} />
              <button className="plain class-close" onClick={() => setToClass(false)}>Close</button>
            </div>
          )}
          {focused !== null && (() => {
            // One student at a time: the chat shows only this visit with this student.
            const name = people[focused].name;
            return (
              <>
                <div className="with-student">
                  <b>{name}</b>
                  {looking === null && <button onClick={() => { teacher.openPage = focused; }}>Open notebook</button>}
                  <button className="plain" onClick={() => { teacher.leave = true; setToClass(true); }}>Speak to the class</button>
                  <button className="plain" onClick={() => { teacher.leave = true; setToClass(false); }}>Back to walking</button>
                </div>
                {looking !== null
                  ? <Notebook key={looking} page={pages.bySeat[looking].front.image as HTMLCanvasElement} name={people[looking].name}
                      action={<button className="talk-to" onClick={() => { teacher.stepBack = true; }}>Talk to {name}</button>} />
                  : <SayBox key={`${focused}:${visit.current.from}`} name={name} lines={linesFor([focused], visit.current.from)} waiting={waiting.includes(focused) ? [name] : []} onSay={(text, spoken) => say(focused, text, spoken)} />}
              </>
            );
          })()}
        </>
      )}
    </div>
  );
}
