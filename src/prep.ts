import type { Prep } from '../engine/classroom/Classroom3D';

const key = (scenarioId: string, seed: string) => `tn-prep:${scenarioId}:${seed}`;

export function savePrep(scenarioId: string, seed: string, prep: Prep) {
  try {
    sessionStorage.setItem(key(scenarioId, seed), JSON.stringify(prep));
    sessionStorage.setItem(key(scenarioId, 'last'), JSON.stringify(prep));
  } catch { /* The class still runs without it. */ }
}

export function loadPrep(scenarioId: string, seed: string): Prep | null {
  try {
    return JSON.parse(sessionStorage.getItem(key(scenarioId, seed)) ?? 'null');
  } catch {
    return null;
  }
}
