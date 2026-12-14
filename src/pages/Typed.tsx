import { useEffect, useState, type ReactNode } from 'react';

/** A run of text; `em` runs are set in italic gold. */
export type Run = string | { em: string };
export interface Line { as: 'h2' | 'p'; runs: Run[]; className?: string }

const MS_PER_CHAR = 24;
const PAUSE_BETWEEN_LINES = 260;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const text = (r: Run) => (typeof r === 'string' ? r : r.em);
const lineText = (l: Line) => l.runs.map(text).join('');

/**
 * Types lines out as if live. `skip` shows everything at once. Screen readers get the
 * whole text straight away; the typing itself is hidden from them.
 */
export function Typed({ lines, skip, onDone, delay = 0 }: { lines: Line[]; skip: boolean; onDone: () => void; delay?: number }) {
  const total = lines.reduce((n, l) => n + lineText(l).length, 0);
  const [shown, setShown] = useState(() => (skip || calm() ? total : 0));

  useEffect(() => {
    if (skip || calm()) { setShown(total); return; }
    if (shown >= total) return;
    // A short pause at the start of each new line, like someone lifting their hands.
    let edge = 0;
    const atLineStart = lines.some((l) => { const at = edge === shown && shown > 0; edge += lineText(l).length; return at; });
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? delay : atLineStart ? PAUSE_BETWEEN_LINES : MS_PER_CHAR);
    return () => clearTimeout(id);
  }, [shown, total, skip, lines]);

  useEffect(() => { if (shown >= total) onDone(); }, [shown, total]); // eslint-disable-line react-hooks/exhaustive-deps

  let budget = shown;
  let caretPlaced = false;
  const out: ReactNode[] = lines.map((l, i) => {
    const len = lineText(l).length;
    const visible = Math.max(0, Math.min(len, budget));
    budget -= len;
    let left = visible;
    const typingHere = !caretPlaced && visible < len;
    if (typingHere) caretPlaced = true;
    // Untyped text is laid out but invisible, so lines wrap where they will end up and nothing jumps.
    let caretInLine = false;
    const runs = l.runs.map((r, j) => {
      const full = text(r);
      const n = Math.max(0, Math.min(full.length, left));
      left -= full.length;
      // The caret sits in the first run that isn't fully typed yet.
      const caretHere = typingHere && !caretInLine && n < full.length;
      if (caretHere) caretInLine = true;
      const Wrap = typeof r === 'string' ? 'span' : 'em';
      return (
        <Wrap key={j}>
          {full.slice(0, n)}
          {caretHere && <span className="caret" />}
          <span className="ghost">{full.slice(n)}</span>
        </Wrap>
      );
    });
    const Tag = l.as;
    return (
      <Tag key={i} className={l.className} aria-hidden="true">
        {runs}
      </Tag>
    );
  });

  return (
    <div className="typed">
      <div className="visually-hidden">{lines.map((l, i) => <p key={i}>{lineText(l)}</p>)}</div>
      {out}
    </div>
  );
}
