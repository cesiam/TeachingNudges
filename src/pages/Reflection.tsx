import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { appendToLog, loadLog } from '../../engine/log';
import type { Scenario } from '../../engine/scenario';
import { createSession } from '../../engine/session';
import { TENDENCIES, STUDENT_TYPES, type StudentType } from '../../engine/types';
import { withArticle } from '../../engine/text';

/** Stands for "I didn't see enough to say". */
const UNSURE = 'unsure';
interface Read { method: string; tendency: string; next: string }

/**
 * After class and before the debrief: the teacher says what they noticed about each student's
 * tendencies. The debrief then sets each read beside what was really going on.
 */
export function Reflection({ scenario, seed }: { scenario: Scenario; seed: string }) {
  const navigate = useNavigate();
  const session = useMemo(() => createSession(scenario, seed), [scenario, seed]);
  const log = useMemo(() => loadLog(scenario.id, seed), [scenario, seed]);
  const taught = log.some((e) => e.kind === 'classEnded');
  /** Only the students the teacher went to: there is nothing to reflect on for the ones they never saw up close. */
  const visited = useMemo(() => {
    const ids = new Set(log.flatMap((e) => (e.kind === 'focus' || (e.kind === 'turn' && e.speaker === 'teacher') ? [e.studentId] : [])));
    return session.students.filter((s) => ids.has(s.id));
  }, [log, session]);
  /** When the scenario says who is who, asking which kind each student was would only test memory. */
  const askKind = !scenario.focalStudents?.every((f) => f.type);
  const methods = useMemo(() => [...new Set(scenario.focalStudents?.map((f) => f.method) ?? [])], [scenario]);
  const reps = scenario.representations ?? [];
  const label = (id: string) => reps.find((r) => r.id === id)?.label ?? id.charAt(0).toUpperCase() + id.slice(1);
  const [reads, setReads] = useState<Record<string, Read>>(() => Object.fromEntries(session.students.map((s) => [s.id, { method: '', tendency: '', next: '' }])));
  const [insight, setInsight] = useState('');
  const set = (id: string, change: Partial<Read>) => setReads((r) => ({ ...r, [id]: { ...r[id], ...change } }));
  const left = visited.filter((s) => (askKind && !reads[s.id].tendency) || (methods.length > 0 && !reads[s.id].method)).length;

  const finish = () => {
    appendToLog(scenario.id, seed, visited.map((s) => {
      const r = reads[s.id];
      return {
        kind: 'reflection', t: 0, studentId: s.id,
        method: r.method && r.method !== UNSURE ? r.method : null,
        tendency: r.tendency && r.tendency !== UNSURE ? (r.tendency as StudentType) : null,
        next: r.next.trim(),
      } as const;
    }));
    if (insight.trim()) appendToLog(scenario.id, seed, [{ kind: 'classReflection', t: 0, insight: insight.trim() }]);
    navigate(`/${scenario.id}/debrief/${seed}`);
  };

  if (!taught) {
    return (
      <article className="debrief reflection">
        <h1>Reflect on your students</h1>
        <p className="lede">This class hasn’t been taught yet in this tab.</p>
        <div className="actions"><button onClick={() => navigate(`/${scenario.id}`)}>Start the lesson</button></div>
      </article>
    );
  }

  return (
    <article className="debrief reflection">
      <h1>Reflect on your class</h1>
      <p className="lede">{visited.length
        ? `Before you see how class went, think back over the ${visited.length === 1 ? 'student' : `${visited.length} students`} you visited. ${askKind ? 'What did they tend to do, and how' : 'How'} did they tend to see the problem? It’s fine to say you’re not sure.`
        : 'You didn’t visit any of the four students this time, so there’s no one to reflect on up close.'}</p>
      <form onSubmit={(e) => { e.preventDefault(); if (!left && insight.trim()) finish(); }}>
        {visited.map((s) => {
          const r = reads[s.id];
          return (
            <fieldset key={s.id} className="read">
              <legend>{s.name}</legend>
              {askKind && (
                <>
                  <p className="read-q">In class, {s.name} tended to…</p>
                  <div className="chips" role="radiogroup" aria-label={`What ${s.name} tended to do`}>
                    {[...STUDENT_TYPES, UNSURE].map((t) => (
                      <label key={t} className={r.tendency === t ? 'on' : undefined}>
                        <input type="radio" name={`${s.id}-tendency`} value={t} checked={r.tendency === t} onChange={() => set(s.id, { tendency: t })} />
                        {t === UNSURE ? 'I’m not sure' : TENDENCIES[t as StudentType]}
                      </label>
                    ))}
                  </div>
                </>
              )}
              {methods.length > 0 && (
                <>
                  <p className="read-q">{s.name} seemed to see the problem through…</p>
                  <div className="chips" role="radiogroup" aria-label={`How ${s.name} saw the problem`}>
                    {[...methods, UNSURE].map((m) => (
                      <label key={m} className={r.method === m ? 'on' : undefined}>
                        <input type="radio" name={`${s.id}-method`} value={m} checked={r.method === m} onChange={() => set(s.id, { method: m })} />
                        {m === UNSURE ? 'I’m not sure' : withArticle(label(m).toLowerCase())}
                      </label>
                    ))}
                  </div>
                </>
              )}
              <label className="read-next">
                <span className="read-q">Next time, what would you try with {s.name}? <span className="dim">(optional)</span></span>
                <textarea rows={2} value={r.next} onChange={(e) => set(s.id, { next: e.target.value })} />
              </label>
            </fieldset>
          );
        })}
        <fieldset className="read class-read">
          <legend>The class as a whole</legend>
          <label className="read-next">
            <span className="read-q">Across the students you talked with, did an error or behavior come up more than once? What might it suggest about the class, and what would you want to check before assuming it’s true for everyone?</span>
            <textarea rows={4} value={insight} aria-label="What you noticed about the whole class" onChange={(e) => setInsight(e.target.value)} />
          </label>
        </fieldset>
        <div className="actions">
          <button type="submit" disabled={left > 0 || !insight.trim()}>See the debrief</button>
          {left > 0 ? <span className="dim">{left} {left === 1 ? 'student' : 'students'} still to reflect on.</span> : !insight.trim() && <span className="dim">Add a note about the class as a whole.</span>}
        </div>
      </form>
    </article>
  );
}
