import type { StudentType } from '../types';

export interface Turn { speaker: 'teacher' | 'student'; text: string }

/** Asks the server for this student's answer. Falls back to a scripted line, so a student always responds. */
export async function askStudent(req: {
  name: string; type: StudentType | null; persona: string; problem: string; history: Turn[]; said: string; with?: string[];
  /** What this student needs help with right now, if anything. The model then says whether the teacher helped. */
  need?: string;
}, fallback?: (said: string, turn: number) => string): Promise<{ text: string; scripted: boolean; progress?: boolean }> {
  try {
    const res = await fetch('/api/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(25_000),
    });
    if (res.ok) {
      const { reply, progress } = await res.json();
      if (typeof reply === 'string' && reply.trim()) return { text: reply.trim(), scripted: false, progress: typeof progress === 'boolean' ? progress : undefined };
    }
  } catch { /* Server down, offline or slow: use a scripted line below. */ }
  const turn = req.history.filter((t) => t.speaker === 'student').length;
  return { text: fallback?.(req.said, turn) ?? scripted(req.type, req.said, turn), scripted: true };
}

const QUESTION = /\?\s*$|^(what|why|how|can|could|would|do|does|did|is|are|will|which|where|when|who|tell|show|explain)\b/i;

/** Lines a student falls back on when the model can't answer and the scenario has none. */
type ScriptedLines = Record<StudentType, { asked: string[]; told: string[] }>;

const GENERIC: ScriptedLines = {
  doodler: { asked: ['*looks up* Huh? Sorry, can you say that again?', 'I kind of started… then I got distracted.'], told: ['*nods* Okay.', 'Oh. Okay, I can try that.'] },
  lost: { asked: ['I don’t really get it… is mine right?', '*shrugs* I’m not sure. I keep erasing it.'], told: ['Okay… I’ll try.', '*quietly* Okay.'] },
  noRule: { asked: ['I see the pattern, I just can’t write it as a rule.', 'It goes up by one each time… but then what?'], told: ['Okay… I’ll try.', 'Hmm. Okay.'] },
  finished: { asked: ['I already finished it. I was just showing my friend.', 'I think I got it. Do you have a harder one?'], told: ['Okay! Can I try a harder one?', 'Cool.'] },
};

function scripted(type: StudentType | null, said: string, n: number) {
  const set = type ? GENERIC[type] : { asked: ['Um, I’m not sure yet.'], told: ['Okay.'] };
  const list = QUESTION.test(said.trim()) ? set.asked : set.told;
  return list[n % list.length];
}

