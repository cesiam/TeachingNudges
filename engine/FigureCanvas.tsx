import { useEffect, useRef } from 'react';
import type { Scenario } from './scenario';

export function FigureCanvas({ scenario, width = 640 }: { scenario: Scenario; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round(width / scenario.figureAspect);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const ratio = 2;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    scenario.drawFigure(ctx, width, height);
  }, [scenario, width, height]);
  return <canvas ref={ref} className="figure" style={{ maxWidth: width }} role="img" aria-label={scenario.figureAlt} />;
}
