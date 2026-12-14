import Anthropic from '@anthropic-ai/sdk';

/** What the browser sends: who the student is, what they've done so far, and what the teacher just said. */
export interface ReplyRequest {
  name: string;
  /** A paragraph about this student: personality, approach, misconception, what's on their page, what they're doing. */
  persona: string;
  problem: string;
  /** Earlier turns with this student, oldest first. */
  history: { speaker: 'teacher' | 'student'; text: string }[];
  /** What the teacher just said. */
  said: string;
  /** Other students the teacher is talking to at the same time, if any. */
  with?: string[];
  /** What the student needs help with right now, if anything. */
  need?: string;
}

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
// Server-side refusal fallback is opted into on the models that accept the "default" form.
const FALLBACK_MODELS = new Set(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-1', 'claude-fable-5-2']);

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

const system = (r: ReplyRequest) => `You are role-playing ${r.name}, a middle school student in a math class, for a teacher-training simulation. A teacher in training walks around the room and talks with you. Stay in character as ${r.name} the whole time.

The problem on everyone's worksheet:
${r.problem}

Who you are right now:
${r.persona}

How to answer:
- Always respond to what the teacher just said. If they ask you a question, answer it the way ${r.name} honestly would, from what ${r.name} knows and has on their page. If you don't know, say so in your own words.
- Sound like a real 12 or 13 year old: short, plain, sometimes unsure. Usually one to three sentences. No lists, no markdown.
- Keep your misconception and your way of working unless the teacher's words genuinely help you see something new. Change a little at a time, the way real students do.
- Never give the teacher a perfect explanation they didn't help you reach, and never mention that this is a simulation.
- You may start with a brief action in asterisks, like *looks up from the drawing*, but only when it adds something.${r.need ? `\n\nWhat you need help with right now: ${r.need}\nIf the teacher's words genuinely help with that (a useful next step or a different way to see it, without just giving you the answer), show a small step forward in your reply. Then, on its own final line, write PROGRESS: yes or PROGRESS: no.` : ''}`;

export async function studentReply(r: ReplyRequest): Promise<{ reply: string; progress?: boolean }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const turn of r.history) {
    const role = turn.speaker === 'teacher' ? 'user' : 'assistant';
    const last = messages[messages.length - 1];
    // Keep roles alternating: two teacher lines in a row become one turn.
    if (last && last.role === role && typeof last.content === 'string') last.content += `\n${turn.text}`;
    else messages.push({ role, content: turn.text });
  }
  const said = r.with?.length ? `(Talking to you and ${r.with.join(' and ')}.) ${r.said}` : r.said;
  const last = messages[messages.length - 1];
  if (last && last.role === 'user' && typeof last.content === 'string') last.content += `\n${said}`;
  else messages.push({ role: 'user', content: said });
  // The conversation must open with the teacher.
  if (messages[0]?.role === 'assistant') messages.unshift({ role: 'user', content: '(The teacher comes over to your desk.)' });

  const useFallbacks = FALLBACK_MODELS.has(MODEL);
  const response = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    system: system(r),
    messages,
    // A quick conversational reply: keep thinking light so the student answers promptly.
    output_config: { effort: 'low' },
    ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  });

  if (response.stop_reason === 'refusal') throw new Error('The model declined to answer.');
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
  const verdict = /\n?\s*PROGRESS:\s*(yes|no)\s*\.?\s*$/i.exec(text);
  const reply = (verdict ? text.slice(0, verdict.index) : text).trim();
  if (!reply) throw new Error('The model returned no text.');
  return { reply, progress: verdict ? verdict[1].toLowerCase() === 'yes' : undefined };
}

export { Anthropic };
