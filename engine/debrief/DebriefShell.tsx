import type { ReactNode } from 'react';
import type { DebriefProps, Scenario } from '../scenario';
import { createMoments } from '../moments';
import { GOAL, reviewClass } from '../review';
import { TENDENCIES } from '../types';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The debrief: stars, one row per student, your notes. Everything else is folded away. */
export function DebriefShell({ scenario, session, log, actions }: DebriefProps & { scenario: Scenario; actions: ReactNode }) {
  const ended = log.find((e) => e.kind === 'classEnded');
  const said = log.filter((e) => e.kind === 'turn');
  const nameOf = (id: string) => session.students.find((s) => s.id === id)?.name ?? 'a classmate';
  const whys = log.filter((e) => e.kind === 'triage');
  const moments = createMoments(scenario, session);
  const review = reviewClass(session, log);
  const reps = scenario.representations ?? [];
  const repLabel = (id: string | null) => (id ? reps.find((r) => r.id === id)?.label ?? id : '—');
  const reads = log.filter((e) => e.kind === 'reflection');
  const askedKind = !scenario.focalStudents?.every((f) => f.type);
  const insight = log.find((e) => e.kind === 'classReflection');
  const stars = review.awards.filter((a) => a.earned).length;

  if (!ended) {
    return (
      <article className="debrief">
        <h1>After class</h1>
        <p className="lede">This class hasn’t been taught yet in this tab.</p>
        <div className="actions">{actions}</div>
      </article>
    );
  }

  return (
    <article className="debrief short">
      <h1>After class</h1>
      <p className="lede">{scenario.title}, {clock(ended.t)} of teaching.</p>

      {moments.length > 0 && (
        <section className={`score${review.rewarded ? ' reward' : ''}`}>
          <p className="score-stars" aria-label={`${stars} of ${review.awards.length} stars`}>
            {review.awards.map((a) => <span key={a.id} className={a.earned ? 'on' : undefined} aria-hidden="true">★</span>)}
          </p>
          <h2>{review.rewarded ? '★ Well taught.' : 'Not quite there.'}</h2>
          <p>{review.rewarded
            ? `${review.helped.length} of ${session.students.length} focus students reached,${review.ways.length} ways in, no answers given.`
            : `Goal: ${GOAL.students} students, ${GOAL.ways} ways in, no answers given. You got ${review.helped.length} students and ${review.ways.length} ${review.ways.length === 1 ? 'way' : 'ways'}.`}</p>
          <ul className="star-list">
            {review.awards.map((a) => <li key={a.id} className={a.earned ? 'on' : undefined} title={a.detail}>{a.earned ? '★' : '☆'} {a.title}</li>)}
          </ul>
        </section>
      )}

      <section>
        <h2>Your four focus students</h2>
        <table className="students">
          <thead>
            <tr><th>Student</th><th>Needs met</th><th>Way in</th><th>How they tended to act</th></tr>
          </thead>
          <tbody>
            {session.students.map((s) => {
              const theirs = moments.map((m, i) => ({ m, i })).filter(({ m, i }) => m.seat === s.seat || review.met.some((x) => x.moment === i && x.studentIds.includes(s.id)));
              const met = theirs.filter(({ i }) => review.met.some((x) => x.moment === i)).length;
              const r = reads.find((x) => x.studentId === s.id);
              const sawMethod = !!r && r.method === s.method;
              const sawType = !!r && r.tendency === s.type;
              return (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td className={theirs.length && met === theirs.length ? 'met' : met ? undefined : 'missed'}>{met} of {theirs.length}</td>
                  <td>
                    {repLabel(s.method)}
                    {r && <span className={`guess ${sawMethod ? 'met' : 'missed'}`}>{sawMethod ? '✓ you saw it' : `✗ you said ${r.method ? repLabel(r.method).toLowerCase() : 'not sure'}`}</span>}
                    {!r && <span className="guess dim">You didn’t visit them.</span>}
                  </td>
                  <td>
                    {TENDENCIES[s.type]}
                    {r && askedKind && <span className={`guess ${sawType ? 'met' : 'missed'}`}>{sawType ? '✓ you saw it' : `✗ you said ${r.tendency ? TENDENCIES[r.tendency].toLowerCase() : 'not sure'}`}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {(insight || reads.some((r) => r.next)) && (
        <section>
          <h2>Your notes</h2>
          {insight && <blockquote>{insight.insight}</blockquote>}
          {reads.filter((r) => r.next).map((r) => <p key={r.studentId} className="note"><b>{nameOf(r.studentId)}:</b> {r.next}</p>)}
        </section>
      )}

      {(said.length > 0 || whys.length > 0) && (
        <details className="record">
          <summary>Class transcript ({said.length} lines)</summary>
          {whys.length > 0 && (
            <ol className="said-list">{whys.map((e, i) => <li key={i}>{clock(e.t)} You went to <b>{nameOf(e.studentId)}</b>: “{e.why}”</li>)}</ol>
          )}
          <ol className="said-list">{said.map((e, i) => <li key={i}>{clock(e.t)} {e.speaker === 'teacher' ? `You to ${e.name}` : <b>{e.name}</b>}: “{e.text}”</li>)}</ol>
        </details>
      )}

      <div className="actions">{actions}</div>
    </article>
  );
}
