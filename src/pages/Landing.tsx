import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Scenario } from '../../engine/scenario';
import { GOAL } from '../../engine/review';
import { Typed, type Line } from './Typed';

/**
 * The orientation after Start: what the game is, how it is rewarded, then the lessons.
 * Only the heading types itself out; the rest fades in once it has.
 */
interface Section { label: string; heading: Line; body: React.ReactNode; board?: React.ReactNode; stacked?: boolean }

const STARS = [
  { title: 'Many ways in', detail: `Reach students through ${GOAL.ways} different representations.` },
  { title: 'Reached the room', detail: `Move ${GOAL.students} of the 4 students forward.` },
  { title: 'They did the thinking', detail: 'Never give the answer away.' },
  { title: 'The room stayed with you', detail: 'Never let the restlessness bar overflow.' },
];

function RewardBoard() {
  return (
    <ul className="reward-board">
      {STARS.map((s, i) => (
        <li key={s.title} className={i < 3 ? 'core' : undefined}>
          <span className="star" aria-hidden="true">★</span>
          <b>{s.title}</b>
          <span>{s.detail}</span>
        </li>
      ))}
    </ul>
  );
}

const SECTIONS: Section[] = [
  {
    label: 'Overview',
    heading: { as: 'h2', runs: ['One problem, ', { em: 'many ways in.' }] },
    body: (
      <>
        <p className="lead">You walk into a full class of 20. Four students stand for kinds you’ll meet in any classroom. Abigail is doodling in the margins. Betty is erasing over and over because she counts every side. Carl can describe the pattern in words but can’t turn it into a rule. Dave finished early and is starting to talk to his neighbor.</p>
        <p className="lead">You can only be in one place at a time, so you decide who to go to first, and while you help one student, the others want you too. Afterward, you’ll reflect on the students you visited and on the class.</p>
      </>
    ),
  },
  {
    label: 'How you earn stars',
    heading: { as: 'h2', runs: ['Stars for ', { em: 'reaching them.' }] },
    body: <p className="lead">Each star lights up in class the moment you earn it. The first three make the class <em>Well taught</em>; the fourth is a bonus. If the restlessness bar overflows three times, class ends.</p>,
    board: <RewardBoard />,
    stacked: true,
  },
  {
    label: 'Choose a lesson',
    heading: { as: 'h2', runs: ['Pick a lesson ', { em: 'to begin.' }] },
    body: null,
  },
];

function Arrow() {
  return (
    <span className="start-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </span>
  );
}

export function Landing({ scenarios }: { scenarios: Scenario[] }) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const started = hash === '#begin';
  const ready = scenarios.filter((s) => s.status === 'ready');
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState(false);
  const [skip, setSkip] = useState(false);
  // Leaving the overview starts it over next time.
  useEffect(() => { if (!started) { setAt(0); setTyped(false); setSkip(false); } }, [started]);
  const last = at === SECTIONS.length - 1;
  const goTo = (n: number) => { setAt(n); setTyped(false); setSkip(false); };
  const next = () => (typed ? goTo(at + 1) : setSkip(true));
  const back = () => (at === 0 ? navigate({ hash: '' }) : goTo(at - 1));

  return (
    <div className={`slides${started ? ' at-brief' : ''}`}>
      <section className="cover panel" aria-labelledby="cover-title" inert={started}>
        <img className="cover-photo" src="/visuals/classroom-lean.jpg" alt="" />
        <div className="cover-shade" aria-hidden="true" />

        <header className="cover-bar cover-bar-4 mono">
          <span className="mark">
            <img src="/favicon.svg" alt="" width={28} height={28} />
            <span>Teaching Nudges<br /><span className="dim">A classroom simulator</span></span>
          </span>
          <span aria-hidden="true" />
          <span className="cover-count">20 students<br /><span className="dim">4 who need you</span></span>
          <span className="cover-course">CMS.594<br /><span className="dim">Final project</span></span>
        </header>

        <div className="cover-body">
          <h1 id="cover-title" className="serif">Read the room, <em>then&nbsp;nudge.</em></h1>
          <div className="cover-lede">
            <p>A classroom simulator. Read your students and nudge each one toward a different way to see the problem. One way in won’t reach everyone.</p>
          </div>
          <button className="go pulse" onClick={() => navigate('#begin')}>
            <span className="mono">Start</span>
            <Arrow />
          </button>
        </div>

        <p className="script-mark" aria-hidden="true">Teaching</p>
        <div className="wordmark-band" aria-hidden="true">
          <p className="wordmark">Nudges</p>
        </div>
        <footer className="cover-footer">
          <div className="cover-foot mono">
            <span>Fig. 1<br /><span className="dim">A teacher leans in</span></span>
            <span aria-hidden="true" />
            <span className="cover-credit">Photograph<br /><span className="dim">Franco Solis, via Pexels</span></span>
            <span className="cover-count-foot">{ready.length} {ready.length === 1 ? 'scenario' : 'scenarios'}<br /><span className="dim">Ready to play</span></span>
          </div>
        </footer>
      </section>

      <section className="brief panel" aria-labelledby="brief-title" inert={!started}>
        <img className="cover-photo" src="/visuals/classroom-blur.jpg" alt="" />
        <div className="brief-shade" aria-hidden="true" />

        <header className="cover-bar mono">
          <button className="pill" onClick={back} aria-label={at === 0 ? 'Back to the start' : 'Previous section'}>Back</button>
          <span className="cover-count">Before you begin<br /><span className="dim">{String(at + 1).padStart(2, '0')} / {String(SECTIONS.length).padStart(2, '0')}</span></span>
          <span className="cover-course">CMS.594<br /><span className="dim">Final project</span></span>
        </header>

        <div className={`brief-body${SECTIONS[at].stacked ? ' stacked' : ''}`} onClick={() => { if (!typed) setSkip(true); }}>
          <div className="brief-text">
            <div className={`stage${at > 0 ? ' stage-in' : ''}`} key={at} aria-labelledby="brief-title">
              <p className="eyebrow mono" id="brief-title">[ {SECTIONS[at].label} ]</p>
              {started && (
                <>
                  <Typed lines={[SECTIONS[at].heading]} skip={skip} delay={at === 0 ? 600 : 150} onDone={() => setTyped(true)} />
                  {SECTIONS[at].body && <div className={`brief-copy${typed ? ' in' : ''}`}>{SECTIONS[at].body}</div>}
                  {SECTIONS[at].stacked && SECTIONS[at].board && <div className={`brief-board${typed ? ' in' : ''}`}>{SECTIONS[at].board}</div>}
                </>
              )}

              {last && (
                <ul className={`lessons${typed ? ' in' : ''}`}>
                  {scenarios.map((s) => {
                    const open = s.status === 'ready';
                    return (
                      <li key={s.id} className={open ? undefined : 'soon'}>
                        <span className="lesson-title serif">{s.title}</span>
                        <span className="mono lesson-meta">{s.subjectShort}<br /><span className="dim">{s.strategy.name}</span></span>
                        {open ? (
                          <button className="pill pill-gold" onClick={() => navigate(`/${s.id}`)} aria-label={`Begin ${s.title}`} disabled={!typed}>Begin</button>
                        ) : <span className="mono dim lesson-soon">Coming soon</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="stage-foot">
              <ol className="dots" aria-hidden="true">{SECTIONS.map((_, i) => <li key={i} className={i === at ? 'on' : i < at ? 'past' : undefined} />)}</ol>
              {!last && (
                <button className={`pill${typed ? ' pill-gold' : ''}`} onClick={(e) => { e.stopPropagation(); next(); }}>
                  {typed ? 'Next' : 'Skip'}
                </button>
              )}
            </div>
          </div>

          {SECTIONS[at].board && !SECTIONS[at].stacked && (
            <div className={`brief-board${typed ? ' in' : ''}`} onClick={(e) => e.stopPropagation()}>{SECTIONS[at].board}</div>
          )}
        </div>
      </section>
    </div>
  );
}
