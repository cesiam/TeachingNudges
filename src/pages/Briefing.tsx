import { useNavigate } from 'react-router-dom';
import { FigureCanvas } from '../../engine/FigureCanvas';
import { newSeed } from '../../engine/rng';
import type { Scenario } from '../../engine/scenario';
import { LESSON_PREPS, PrepScreens } from '../prep/PrepScreens';

export function Briefing({ scenario }: { scenario: Scenario }) {
  const navigate = useNavigate();
  const { problem } = scenario;
  const enter = () => navigate(`/${scenario.id}/class/${newSeed()}`);
  return (
    <div className="briefing">
      <section className="board">
        <h1>{problem.title}</h1>
        <p>{problem.before}</p>
        <FigureCanvas scenario={scenario} />
        {problem.after && <p>{problem.after}</p>}
      </section>
      <section>
        {LESSON_PREPS[scenario.id] ? (
          <PrepScreens scenarioId={scenario.id} onEnter={enter} />
        ) : <button onClick={enter}>Enter the classroom</button>}
      </section>
    </div>
  );
}
