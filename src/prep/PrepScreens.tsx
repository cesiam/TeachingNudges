import { useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { lessonPrep } from '../../scenarios/triangles/lessonPrep';
import { AnswerKey as TrianglesKey } from '../../scenarios/triangles/AnswerKey';
import './prep.css';

/** Lesson prep content by scenario. Scenarios without one go straight to the classroom button. */
export const LESSON_PREPS: Record<string, { lesson: typeof lessonPrep; AnswerKey: ComponentType }> = {
  triangles: { lesson: lessonPrep, AnswerKey: TrianglesKey },
};

/** The prep before class: the answer key, then the lesson plan. */
export function PrepScreens({ scenarioId, onEnter }: { scenarioId: string; onEnter: () => void }) {
  const { lesson, AnswerKey } = LESSON_PREPS[scenarioId];
  const [step, setStep] = useState(0);
  const top = useRef<HTMLElement>(null);
  const go = (n: number) => { setStep(n); requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('h2')?.focus()); };

  return (
    <section className="prep prep-screens" ref={top} aria-label="Before you go in">
      {step === 0 && (
        <>
          <h2 tabIndex={-1}>{lesson.intro.title}</h2>
          <p>Start with the answer key. Here is the problem solved five ways, so you can recognise each student’s thinking when you see it, or nudge them toward a different representation for a deeper understanding.</p>
          <AnswerKey />
          <div className="prep-nav"><button type="button" onClick={() => go(1)}>Next</button></div>
        </>
      )}
      {step === 1 && (
        <>
          <h2 tabIndex={-1}>{lesson.plan.title}</h2>
          <dl className="lesson-plan">
            {lesson.plan.rows.map(([k, v]) => <div key={k}><dt>{k}:</dt> <dd>{v}</dd></div>)}
          </dl>
          <div className="prep-nav">
            <button type="button" className="plain" onClick={() => go(0)}>Back</button>
            <button type="button" onClick={onEnter}>Enter the classroom</button>
          </div>
        </>
      )}
    </section>
  );
}
