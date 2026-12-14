import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import type { Scenario } from '../engine/scenario';
import { scenarios } from '../scenarios';
import { Landing } from './pages/Landing';
import { Briefing } from './pages/Briefing';
import { Debrief } from './pages/Debrief';
import { Reflection } from './pages/Reflection';

const Classroom = lazy(() => import('./pages/Classroom'));

function WithScenario({ render }: { render: (s: Scenario, seed: string) => React.ReactNode }) {
  const { scenarioId, seed = '' } = useParams();
  const scenario = scenarios.find((s) => s.id === scenarioId);
  return scenario?.status === 'ready' ? render(scenario, seed) : <Navigate to="/" replace />;
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const home = pathname === '/';
  const inClass = /\/class\//.test(pathname);
  const after = /\/(reflect|debrief)\//.test(pathname);
  return (
    <div className={home ? 'home nudge' : inClass ? undefined : 'nudge page'}>
      {!inClass && !home && (
        <header className="cover-bar page-bar mono">
          <Link className="mark" to="/" aria-label="Teaching Nudges, home">
            <img src="/favicon.svg" alt="" width={28} height={28} />
            <span>Teaching Nudges<br /><span className="dim">A classroom simulator</span></span>
          </Link>
          <span className="cover-count">{after ? 'After class' : 'Before you go in'}<br /><span className="dim">{/\/reflect\//.test(pathname) ? 'Reflection' : after ? 'Debrief' : 'Lesson prep'}</span></span>
          <span className="cover-course">CMS.594<br /><span className="dim">Final project</span></span>
        </header>
      )}
      <main className={inClass ? 'in-class' : undefined}>
        <Routes>
          <Route path="/" element={<Landing scenarios={scenarios} />} />
          <Route path="/:scenarioId" element={<WithScenario render={(s) => <Briefing scenario={s} />} />} />
          <Route path="/:scenarioId/class/:seed" element={<WithScenario render={(s, seed) => <Suspense fallback={<p className="loading">Setting up the room…</p>}><Classroom key={s.id + seed} scenario={s} seed={seed} /></Suspense>} />} />
          <Route path="/:scenarioId/reflect/:seed" element={<WithScenario render={(s, seed) => <Reflection scenario={s} seed={seed} />} />} />
          <Route path="/:scenarioId/debrief/:seed" element={<WithScenario render={(s, seed) => <Debrief scenario={s} seed={seed} />} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
