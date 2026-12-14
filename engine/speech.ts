import { useEffect, useRef, useState } from 'react';

interface Recognition {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type Ctor = new () => Recognition;
const ctor = (): Ctor | undefined => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in the browser’s address bar, or type instead.',
  'service-not-allowed': 'This browser doesn’t allow transcription here. Type instead.',
  'audio-capture': 'No microphone was found. Type instead.',
  network: 'Transcription needs an internet connection. Type instead.',
  'no-speech': 'Nothing was heard. Try again.',
};

/** Live transcription with the browser's speech recognition. No audio is stored by this site. */
export function useTranscription(onText: (text: string) => void) {
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState('');
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;
  const supported = !!ctor();

  const drop = () => {
    const r = rec.current;
    if (!r) return;
    r.onresult = r.onerror = r.onend = null;
    r.abort();
    rec.current = null;
  };
  useEffect(() => drop, []);

  const start = () => {
    const C = ctor();
    if (!C) return;
    drop();
    const r = new C();
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language || 'en-US';
    r.onresult = (e) => cb.current(Array.from(e.results, (x) => x[0].transcript.trim()).filter(Boolean).join(' '));
    r.onerror = (e) => { if (e.error !== 'aborted') setProblem(PROBLEMS[e.error] ?? 'Transcription stopped. Try again, or type instead.'); };
    r.onend = () => { setRecording(false); rec.current = null; };
    rec.current = r;
    setProblem('');
    try { r.start(); setRecording(true); } catch { setProblem('Recording could not start. Try again, or type instead.'); drop(); }
  };
  /** Stops listening and discards anything still being transcribed. */
  const cancel = () => { drop(); setRecording(false); };
  return { supported, recording, problem, start, stop: () => rec.current?.stop(), cancel };
}
