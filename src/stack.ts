/** Harmonic book stack. Book k counts from 1 (top) to n (bottom); lengths are in units of one book. */
export interface StackedBook { k: number; right: number; bottom: number; thickness: number }

const THICKNESS = [0.17, 0.2, 0.155, 0.185, 0.165];

export function harmonicStack(n: number): StackedBook[] {
  const books: StackedBook[] = [];
  let right = 0;
  let bottom = 0;
  for (let k = n; k >= 1; k--) {
    right += 1 / (2 * k); // sticks out L/(2k) past whatever is directly beneath it
    const thickness = THICKNESS[(k - 1) % THICKNESS.length];
    books.unshift({ k, right, bottom, thickness });
    bottom += thickness;
  }
  return books;
}
