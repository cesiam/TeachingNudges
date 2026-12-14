import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Classroom3D } from '../../engine/classroom/Classroom3D';
import { SessionLog } from '../../engine/log';
import type { Scenario } from '../../engine/scenario';
import { createSession } from '../../engine/session';
import { loadPrep } from '../prep';

export default function Classroom({ scenario, seed }: { scenario: Scenario; seed: string }) {
  const navigate = useNavigate();
  const session = useMemo(() => createSession(scenario, seed), [scenario, seed]);
  const prep = useMemo(() => loadPrep(scenario.id, seed), [scenario, seed]);
  const log = useMemo(() => {
    const l = new SessionLog(scenario.id, seed);
    if (prep) l.add({ kind: 'prep', ...prep });
    return l;
  }, [scenario, seed, prep]);
  const finish = () => {
    log.add({ kind: 'classEnded' });
    log.save();
    navigate(`/${scenario.id}/reflect/${seed}`);
  };
  return <Classroom3D scenario={scenario} session={session} log={log} prep={prep} onEnd={finish} />;
}
