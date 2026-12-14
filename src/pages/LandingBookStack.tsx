/** The original landing page: scenarios as a stack of books. Not routed; kept for reference. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Scenario } from '../../engine/scenario';
import { harmonicStack } from '../stack';
import { loadBooks, saveBooks, type UserBook } from '../userBooks';
import { BookDialog } from './BookDialog';
import { StackQuestion } from './StackQuestion';

const SPINES = ['#2f6b57', '#b8473f', '#2b5f94', '#7a4d8c', '#a86414', '#37707a'];

interface Book { key: string; title: string; meta: string; id: string | null; user?: UserBook }

export function Landing({ scenarios }: { scenarios: Scenario[] }) {
  const [params] = useSearchParams();
  const wanted = Math.min(40, Math.max(scenarios.length, Math.floor(Number(params.get('books')) || 0)));
  const [mine, setMine] = useState(loadBooks);
  const [editing, setEditing] = useState<UserBook | 'new' | null>(null);
  const change = (next: UserBook[]) => { setMine(next); saveBooks(next); setEditing(null); };
  const books = useMemo<Book[]>(() => {
    const real = scenarios.map((s) => ({
      key: s.id,
      title: s.title,
      meta: `${s.subjectShort} · ${s.strategy.name}`,
      id: s.status === 'ready' ? s.id : null,
    }));
    // New books always go in at the bottom of the stack.
    const added = mine.map((b): Book => ({ key: b.id, title: b.title, meta: [b.subject, b.strategy].filter(Boolean).join(' · '), id: null, user: b }));
    const extra = Array.from({ length: Math.max(0, wanted - real.length - added.length) }, (_, i) => ({ key: `future-${i}`, title: 'Future scenario', meta: '', id: null }));
    return [...real, ...added, ...extra];
  }, [scenarios, wanted, mine]);

  const [questionOpen, setQuestionOpen] = useState(books.length >= 4);
  useEffect(() => setQuestionOpen(books.length >= 4), [books.length]);

  return (
    <section className={`hero${questionOpen ? ' with-question' : ''}`}>
      <p className="what-to-do">Walk around the classroom. Look at students’ work. Talk with a student and help them through their learning journey. Choose a scenario to start.</p>
      <button className="add-book" onClick={() => setEditing('new')} disabled={mine.length >= 30}>Add scenario</button>
      <BookStack books={books} onEdit={setEditing} />
      {editing && (
        <BookDialog
          book={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onRemove={() => change(mine.filter((b) => b !== editing))}
          onSave={(v) => change(editing === 'new' ? [...mine, { ...v, id: crypto.randomUUID() }] : mine.map((b) => (b === editing ? { ...b, ...v } : b)))}
        />
      )}
      {questionOpen && <StackQuestion count={books.length} onClose={() => setQuestionOpen(false)} />}
    </section>
  );
}

interface View { x: number; y: number; w: number; h: number }
const ZOOM_MS = 900;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Glides the drawing's frame to a new size, so adding to the stack zooms out smoothly. */
function useSmoothView(target: View): View {
  const [view, setView] = useState(target);
  const current = useRef(target);
  const { x, y, w, h } = target;
  useEffect(() => {
    const from = current.current;
    const to = { x, y, w, h };
    const set = (v: View) => { current.current = v; setView(v); };
    if (calm()) return set(to);
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const u = Math.min(1, Math.max(0, (now - start) / ZOOM_MS));
      const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      const mix = (a: number, b: number) => a + (b - a) * e;
      set({ x: mix(from.x, to.x), y: mix(from.y, to.y), w: mix(from.w, to.w), h: mix(from.h, to.h) });
      if (u < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [x, y, w, h]);
  return view;
}

/** Books present on load drop in. Later ones slide in at the bottom while the rest glide to their new places. */
function Arrive({ x, y, fall, delay, late, children }: { x: number; y: number; fall: number; delay: number; late: boolean; children: ReactNode }) {
  const first = useRef({ fall, delay, late }).current;
  return (
    <g className="place" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g className={first.late ? 'slide-in' : 'drop'} style={{ animationDelay: `${first.delay}s`, '--fall': `${first.fall}px` } as CSSProperties}>{children}</g>
    </g>
  );
}

function BookStack({ books, onEdit }: { books: Book[]; onEdit: (b: UserBook) => void }) {
  const navigate = useNavigate();
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const L = 1000;
  const stack = useMemo(() => harmonicStack(books.length), [books.length]);

  const top = stack[0];
  const height = (top.bottom + top.thickness) * L;
  const right = top.right * L;
  const left = (stack[stack.length - 1].right - 1) * L - 240;
  const tableDepth = 300;
  const pad = 60;
  const loaded = useRef(false);
  useEffect(() => { loaded.current = true; }, []);
  const view = useSmoothView({ x: left, y: -height - pad, w: right - left + pad, h: height + tableDepth + pad });

  // A tooltip about a book should not outlive a layout change.
  useLayoutEffect(() => setTip(null), [books.length]);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), 2600);
    return () => clearTimeout(id);
  }, [tip]);

  const open = (book: Book, el: SVGGElement) => {
    if (book.id) return navigate(`/${book.id}`);
    if (book.user) return onEdit(book.user);
    const r = el.getBoundingClientRect();
    setTip({ x: r.left + r.width / 2, y: r.top });
  };

  return (
    <div className="stack">
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMax meet" aria-label="Scenarios, shown as a stack of books">
        <rect x={view.x - 6000} y={0} width={6000 - view.x} height={46} fill="#c99a5f" />
        <rect x={view.x - 6000} y={46} width={6000 - view.x - 90} height={16} fill="#a97d48" />
        <rect x={-260} y={62} width={70} height={2000} fill="#b98a52" />
        {stack.map((b, i) => {
          const book = books[i];
          const h = b.thickness * L;
          const x = (b.right - 1) * L;
          const y = -(b.bottom + b.thickness) * L;
          const fromBottom = stack.length - b.k;
          const delay = stack.length > 1 ? (fromBottom / (stack.length - 1)) * 0.95 : 0;
          return (
            <Arrive key={book.key} x={x} y={y} fall={-height - 400} delay={loaded.current ? 0 : delay} late={loaded.current}>
              <g
                className={`book${book.id ? '' : ' soon'}`}
                data-top={i === 0 || undefined}
                role="link"
                tabIndex={0}
                aria-label={book.id ? `${book.title}. ${book.meta}` : book.user ? `${book.title}. Your scenario. Edit` : `${book.title}. Coming soon`}
                onClick={(e) => open(book, e.currentTarget)}
                onKeyDown={(e) => e.key === 'Enter' && open(book, e.currentTarget)}
              >
                <rect x={0} y={0} width={L} height={h} rx={14} fill="#fff" />
                <g className="spine">
                  <rect x={0} y={0} width={L} height={h} rx={14} fill={SPINES[i % SPINES.length]} />
                  <rect x={34} y={0} width={10} height={h} fill="#fff" opacity=".45" />
                  <rect x={L - 44} y={0} width={10} height={h} fill="#fff" opacity=".45" />
                  <text x={84} y={h * (book.meta ? 0.5 : 0.62)} fontSize={Math.min(h * 0.4, (book.id ? 820 : 600) / (book.title.length * 0.56))} fontWeight={700} fill="#fff">{book.title}</text>
                  {book.meta && <text x={84} y={h * 0.82} fontSize={Math.min(h * 0.22, (book.id ? 820 : 600) / (book.meta.length * 0.52))} fill="#fff">{book.meta}</text>}
                </g>
                {!book.id && (
                  <g>
                    <rect x={L - 270} y={h / 2 - 32} width={206} height={64} rx={8} fill="#fff" />
                    <text x={L - 167} y={h / 2 + 11} fontSize={31} textAnchor="middle" fill="#1b2a49">{book.user ? 'Your idea' : 'Coming soon'}</text>
                  </g>
                )}
              </g>
            </Arrive>
          );
        })}
      </svg>
      {tip && <div className="tip" role="status" style={{ left: tip.x, top: tip.y }}>This scenario isn’t ready yet.</div>}
    </div>
  );
}
