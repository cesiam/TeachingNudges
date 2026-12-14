import { useRef, useState } from 'react';
import { useTranscription } from '../speech';

/** One line of the conversation shown in the box. */
export interface ChatLine { id: number; who: string; teacher: boolean; text: string }

const Mic = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

/** Where the teacher speaks (microphone) or types, then Enter says it to one student or the class. */
export function SayBox({ name, onSay, lines = [], waiting = [] }: {
  /** Who is being talked to. */
  name: string;
  onSay: (text: string, spoken: boolean) => void;
  /** The conversation so far on this visit, oldest first. */
  lines?: ChatLine[];
  /** Names of students who are thinking of an answer. */
  waiting?: string[];
}) {
  const [text, setText] = useState('');
  const before = useRef('');
  const spoken = useRef(false);
  const voice = useTranscription((heard) => { spoken.current = true; setText([before.current, heard].filter(Boolean).join(' ')); });

  const say = () => {
    const words = text.trim();
    if (!words) return;
    voice.cancel();
    setText('');
    onSay(words, spoken.current);
    spoken.current = false;
    // Hand the keyboard back to walking and looking.
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <form className="say" onSubmit={(e) => { e.preventDefault(); say(); }}>
      {(lines.length > 0 || waiting.length > 0) && (
        <ol className="chat" aria-live="polite">
          {lines.slice(-6).map((l) => (
            <li key={l.id} className={l.teacher ? 'me' : 'them'}><b>{l.who}</b> {l.text}</li>
          ))}
          {waiting.map((n) => <li key={`w-${n}`} className="them waiting"><b>{n}</b> <span className="dots-typing" aria-label="is thinking"><i /><i /><i /></span></li>)}
        </ol>
      )}
      {voice.problem && <p role="alert">{voice.problem}</p>}
      <div className="say-row">
        {voice.supported && (
          <button type="button" className={`icon mic${voice.recording ? ' on' : ''}`} aria-pressed={voice.recording}
            aria-label={voice.recording ? 'Stop listening' : 'Speak'} title={voice.recording ? 'Listening… click to stop' : 'Speak'}
            onClick={() => {
              if (voice.recording) return voice.stop();
              before.current = text.trim();
              voice.start();
            }}><Mic /></button>
        )}
        <textarea
          rows={2} value={text} aria-label={`What you say to ${name}`}
          placeholder={voice.recording ? 'Listening…' : `Say something to ${name}`}
          onChange={(e) => { if (voice.recording) voice.cancel(); setText(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); say(); }
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
        />
        <button type="submit" disabled={!text.trim()}>Say it</button>
      </div>
    </form>
  );
}
