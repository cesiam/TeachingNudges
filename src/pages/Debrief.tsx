import { useMemo } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { DebriefShell } from '../../engine/debrief/DebriefShell';
import { loadLog } from '../../engine/log';
import type { Scenario } from '../../engine/scenario';
import { createSession } from '../../engine/session';

export function Debrief({ scenario, seed }: { scenario: Scenario; seed: string }) {
  const navigate = useNavigate();
  const session = useMemo(() => createSession(scenario, seed), [scenario, seed]);
  const log = useMemo(() => loadLog(scenario.id, seed), [scenario, seed]);
  // Reflection comes first: a class that was taught but not yet reflected on goes back to it.
  if (log.some((e) => e.kind === 'classEnded') && !log.some((e) => e.kind === 'reflection' || e.kind === 'classReflection')) return <Navigate to={`/${scenario.id}/reflect/${seed}`} replace />;
  return (
    <DebriefShell
      scenario={scenario}
      session={session}
      log={log}
      actions={
        <button onClick={() => navigate(`/${scenario.id}`)}>Play again</button>
      }
    />
  );
}
