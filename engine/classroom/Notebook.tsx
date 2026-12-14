import { useEffect, useRef, type ReactNode } from 'react';

/** The student's notebook, open and large on screen. It is theirs: the teacher reads it but never writes on it. */
export function Notebook({ page, name, action }: { page: HTMLCanvasElement; name: string; action?: ReactNode }) {
  const view = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    view.current?.getContext('2d')!.drawImage(page, 0, 0, view.current.width, view.current.height);
  }, [page]);

  return (
    <div className="notebook-view">
      <div className="notebook">
        <div className="rings" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <span key={i} />)}</div>
        <canvas ref={view} width={page.width} height={page.height} role="img" aria-label={`${name}’s notebook`} />
      </div>
      <p className="read-only">This is {name}’s page. You can read it, not write on it.</p>
      {action}
    </div>
  );
}
