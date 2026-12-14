import { useState } from 'react';
import content from './content.json';

const { answers } = content;

/** A row of n triangles, alternating up and down, with the outside edges picked out. */
function Row({ n = 5 }: { n?: number }) {
  const side = 60;
  const rise = (side * Math.sqrt(3)) / 2;
  const w = ((n + 1) / 2) * side + 20;
  const pts = (i: number) => {
    const x = 10 + (i * side) / 2;
    const up = i % 2 === 0;
    const base = up ? rise + 10 : 10;
    const tip = up ? 10 : rise + 10;
    return { a: [x, base], b: [x + side, base], c: [x + side / 2, tip] };
  };
  // Outside edges: every top and bottom edge, plus the two slanted ends.
  const tops: number[][] = [];
  for (let i = 0; i < n; i++) {
    const { a, b } = pts(i);
    tops.push([a[0], a[1], b[0], b[1]]);
  }
  const first = pts(0);
  const last = pts(n - 1);
  const ends = [[first.a[0], first.a[1], first.c[0], first.c[1]], [last.b[0], last.b[1], last.c[0], last.c[1]]];
  return (
    <svg viewBox={`0 0 ${w} ${rise + 20}`} className="key-figure" role="img" aria-label={`${n} triangles in a row. The ${n} top and bottom edges and the 2 slanted ends form the outside: ${n + 2} sides.`}>
      {Array.from({ length: n }, (_, i) => { const { a, b, c } = pts(i); return <polygon key={i} points={`${a} ${b} ${c}`} className="key-tri" />; })}
      {tops.map((l, i) => <line key={`t${i}`} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} className="key-edge" />)}
      {ends.map((l, i) => <line key={`e${i}`} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} className="key-end" />)}
    </svg>
  );
}

function Graph() {
  const n = 8;
  const X = (v: number) => 30 + v * 30;
  const Y = (v: number) => 190 - v * 16;
  return (
    <svg viewBox="0 0 300 210" className="key-figure" role="img" aria-label="Perimeter against number of triangles: points (1, 3) to (8, 10) on a straight line, rising 1 each step, that would cross the vertical axis at 2.">
      <line x1={X(0)} y1={Y(0)} x2={X(n + 0.5)} y2={Y(0)} className="key-axis" />
      <line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(11)} className="key-axis" />
      <line x1={X(0)} y1={Y(2)} x2={X(n)} y2={Y(n + 2)} className="key-line" />
      {Array.from({ length: n }, (_, i) => <circle key={i} cx={X(i + 1)} cy={Y(i + 3)} r="4.5" className="key-dot" />)}
      <text x={X(n + 0.5)} y={Y(0) + 16} textAnchor="end" className="key-label">triangles (n)</text>
      <text x={X(0) + 6} y={Y(11) + 4} className="key-label">perimeter</text>
      <text x={X(0) - 6} y={Y(2) + 4} textAnchor="end" className="key-label">2</text>
    </svg>
  );
}

const VIEWS = [
  {
    id: 'drawing', label: 'Drawing',
    body: () => (
      <>
        <Row />
        <p>Only the outside counts. The tops and bottoms together give one side per triangle, and the two slanted ends add 2. Five triangles: 5 + 2 = 7.</p>
        <p className="key-answer">100 triangles: 100 + 2 = <b>{answers.at100}</b></p>
      </>
    ),
  },
  {
    id: 'table', label: 'Table',
    body: () => (
      <>
        <table className="key-table">
          <thead><tr><th>Triangles</th><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td><td>…</td><td>100</td><td>n</td></tr></thead>
          <tbody><tr><th>Perimeter</th><td>3</td><td>4</td><td>5</td><td>6</td><td>7</td><td>…</td><td>{answers.at100}</td><td>{answers.rule}</td></tr></tbody>
        </table>
        <p>Each new triangle adds exactly one side: +1 each time. The perimeter is always 2 more than the number of triangles.</p>
      </>
    ),
  },
  {
    id: 'equation', label: 'Equation',
    body: () => (
      <>
        <p className="key-math">P = 3n − 2(n − 1) = n + 2</p>
        <p>Count every side (3n), then take away the shared sides. There are n − 1 of them and each was counted twice.</p>
        <p className="key-math">P = 3(100) − 2(99) = 300 − 198 = {answers.at100}</p>
        <p>With side length s: P = {answers.ruleWithSide}.</p>
      </>
    ),
  },
  {
    id: 'graph', label: 'Graph',
    body: () => (
      <>
        <Graph />
        <p>The points sit on a straight line that rises 1 for every triangle and would cross the axis at 2: P = n + 2. It is linear but not proportional, so doubling the triangles does not double the perimeter.</p>
      </>
    ),
  },
  {
    id: 'story', label: 'Story',
    body: () => (
      <>
        <p className="key-story">An ant walks once around the outside of the row. Along the top and bottom it walks one side for every triangle, 100 steps in all. Then it walks up one slanted end and down the other: 2 more. The ant walks <b>{answers.at100}</b> steps. For any row of n triangles, it walks n + 2.</p>
      </>
    ),
  },
];

/** The answer key for the Triangles problem, one representation at a time. */
export function AnswerKey() {
  const [view, setView] = useState(VIEWS[0].id);
  const current = VIEWS.find((v) => v.id === view)!;
  return (
    <div className="answer-key">
      <p className="key-summary">Answer: <b>{answers.at100}</b>. Rule: <b>P = {answers.rule}</b>.</p>
      <div className="key-tabs" role="tablist" aria-label="Representations">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" id={`key-${v.id}`} aria-selected={v.id === view} aria-controls="key-panel" className={`chip${v.id === view ? ' on' : ''}`} onClick={() => setView(v.id)}>{v.label}</button>
        ))}
      </div>
      <div className="key-panel" id="key-panel" role="tabpanel" aria-labelledby={`key-${view}`}>{current.body()}</div>
    </div>
  );
}
