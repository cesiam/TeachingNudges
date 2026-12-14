import { useEffect, useRef, type FormEvent } from 'react';
import type { UserBook } from '../userBooks';

export function BookDialog({ book, onSave, onRemove, onClose }: {
  book: UserBook | null;
  onSave: (b: Omit<UserBook, 'id'>) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? '').trim();
    if (get('title')) onSave({ title: get('title'), subject: get('subject'), strategy: get('strategy') });
  };
  return (
    <dialog ref={ref} className="book-dialog" onClose={onClose} aria-labelledby="book-title">
      <form onSubmit={submit}>
        <h2 id="book-title">{book ? 'Edit scenario' : 'Add scenario'}</h2>
        <label>Title<input name="title" required maxLength={28} defaultValue={book?.title} autoFocus /></label>
        <label>Subject<input name="subject" maxLength={16} defaultValue={book?.subject} placeholder="Math" /></label>
        <label>Teaching strategy<input name="strategy" maxLength={30} defaultValue={book?.strategy} placeholder="Think-pair-share" /></label>
        <div className="actions">
          <button type="submit">{book ? 'Save' : 'Add scenario'}</button>
          <button type="button" className="plain" onClick={onClose}>Cancel</button>
          {book && <button type="button" className="plain" onClick={onRemove}>Remove</button>}
        </div>
      </form>
    </dialog>
  );
}
