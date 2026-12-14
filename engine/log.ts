import type { LogEvent, NewLogEvent } from './types';

const key = (scenarioId: string, seed: string) => `tn:${scenarioId}:${seed}`;

export function loadLog(scenarioId: string, seed: string): LogEvent[] {
  try {
    return JSON.parse(sessionStorage.getItem(key(scenarioId, seed)) ?? '[]');
  } catch {
    return [];
  }
}

/** Append-only session log. Kept for this tab so a refreshed debrief still works. */
export class SessionLog {
  events: LogEvent[] = [{ kind: 'classStarted', t: 0 }];
  private start = performance.now();
  constructor(private scenarioId: string, private seed: string) {}

  add(event: NewLogEvent) {
    const t = Math.round((performance.now() - this.start) / 100) / 10;
    this.events.push({ ...event, t } as LogEvent);
  }

  save() {
    try {
      sessionStorage.setItem(key(this.scenarioId, this.seed), JSON.stringify(this.events));
    } catch {
      console.warn('Session log could not be saved in this browser.');
    }
  }
}

/** Adds events to a class already saved in this tab, such as the reflection after class. */
export function appendToLog(scenarioId: string, seed: string, events: LogEvent[]) {
  try {
    sessionStorage.setItem(key(scenarioId, seed), JSON.stringify([...loadLog(scenarioId, seed), ...events]));
  } catch {
    console.warn('Session log could not be saved in this browser.');
  }
}
