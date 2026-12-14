/** Scenario ideas a visitor adds to the stack. Kept in this browser only. */
export interface UserBook { id: string; title: string; subject: string; strategy: string }
const KEY = 'tn:books';

export function loadBooks(): UserBook[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((b): b is UserBook => ['id', 'title', 'subject', 'strategy'].every((k) => typeof b?.[k] === 'string')) : [];
  } catch {
    return [];
  }
}
export function saveBooks(books: UserBook[]) {
  try { localStorage.setItem(KEY, JSON.stringify(books)); } catch { console.warn('Books could not be saved in this browser.'); }
}
