import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { harmonicStack } from '../stack';

function Tex({ children, block }: { children: string; block?: boolean }) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { displayMode: block }) }} />;
}

/** Four books, each with the balance point of itself plus everything on it, over the edge below. */
function BalanceDiagram() {
  const L = 250;
  const T = 34;
  const gap = 12;
  const n = 4;
  const x0 = 290;
  const stack = harmonicStack(n);
  return (
    <svg viewBox="0 0 590 240" className="balance" role="img" aria-label="Four stacked books. For each book, a dotted line drops from the balance point of that book plus everything on it to the edge below. The overhangs are L over 2, 4, 6 and 8.">
      <rect x="0" y="206" width={x0} height="34" fill="#c99a5f" />
      {stack.map((b, i) => {
        const y = 14 + i * (T + gap);
        const edge = x0 + (b.right - 1 / (2 * b.k)) * L; // edge of the support just below this book
        const bookRight = x0 + b.right * L;
        return (
          <g key={b.k}>
            <rect x={bookRight - L} y={y} width={L} height={T} rx="4" fill={['#2f6b57', '#b8473f', '#2b5f94', '#7a4d8c'][i]} />
            <line x1={edge} x2={edge} y1={y + T / 2} y2={y + T + gap} stroke="#1b2a49" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx={edge} cy={y + T / 2} r="6" fill="#f5b82e" stroke="#1b2a49" strokeWidth="2" />
            <text x={bookRight + 8} y={y + T / 2 + 6} fontSize="17" fill="#1b2a49">L/{2 * b.k}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function StackQuestion({ count, onClose }: { count: number; onClose: () => void }) {
  const [top, setTop] = useState(0);
  const aside = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Keep the card's pointer level with the top book.
  useLayoutEffect(() => {
    const hero = aside.current!.parentElement!;
    const place = () => {
      const r = hero.querySelector('[data-top] rect')!.getBoundingClientRect();
      setTop(Math.max(0, r.top + r.height / 2 - hero.getBoundingClientRect().top - 34));
    };
    // Follow the top book while the stack is still settling.
    const until = performance.now() + 2200;
    let id = 0;
    const follow = () => { place(); if (performance.now() < until) id = requestAnimationFrame(follow); };
    follow();
    const ro = new ResizeObserver(place);
    ro.observe(hero);
    return () => { ro.disconnect(); cancelAnimationFrame(id); };
  }, [count]);

  useEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);

  return (
    <aside className="question" ref={aside} style={{ top }}>
      <p>Why doesn’t the stack fall?</p>
      <div className="question-actions">
        <button onClick={() => dialog.current!.showModal()}>Show me</button>
        <button className="plain" onClick={onClose}>Let me think</button>
      </div>
      <dialog ref={dialog} aria-labelledby="why-title">
        <h2 id="why-title">Why doesn’t the stack fall?</h2>
        <p>Take any book together with everything stacked on it. Their shared center of mass sits exactly over the edge of the book below (or the table), so nothing tips.</p>
        <BalanceDiagram />
        <p>
          The <Tex>{'k'}</Tex>th book from the top can stick out <Tex>{'L/(2k)'}</Tex>, so the overhangs shrink:{' '}
          <Tex>{'L/2,\\ L/4,\\ L/6,\\ L/8'}</Tex>, and so on. Altogether:
        </p>
        <Tex block>{'\\text{overhang} = \\frac{L}{2}\\left(1 + \\frac12 + \\frac13 + \\cdots + \\frac1n\\right)'}</Tex>
        <p>
          At 4 books that is <Tex>{'\\tfrac{25}{24}L'}</Tex>, so the top book hangs completely past the table edge. Add more books and the overhang keeps growing without limit, just very slowly.
        </p>
        <button onClick={() => dialog.current!.close()}>Close</button>
      </dialog>
    </aside>
  );
}
