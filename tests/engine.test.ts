import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import behaviors from '../engine/config/behaviors.json';
import references from '../engine/references.json';
import { createSession } from '../engine/session';
import { Director } from '../engine/classroom/director';
import { SEATS, blocked, findPath } from '../engine/classroom/layout';
import { START, STOPS } from '../engine/classroom/stops';
import { POSES } from '../engine/classroom/poses';
import { scenarios } from '../scenarios';
import { harmonicStack } from '../src/stack';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));

describe('engine boundary', () => {
  it('never imports from or names a scenario', () => {
    for (const file of files('engine').filter((f) => /\.tsx?$/.test(f))) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/(from|import\()\s*['"][^'"]*scenarios/);
      for (const s of scenarios) expect(text.toLowerCase(), file).not.toContain(s.id);
    }
  });
});

describe.each(scenarios)('$id sessions', (scenario) => {
  it('has only known references', () => {
    const ids = references.map((r) => r.id);
    for (const id of scenario.referenceIds) expect(ids).toContain(id);
  });
  it('is reproducible, varied and valid', () => {
    expect(createSession(scenario, 'a')).toEqual(createSession(scenario, 'a'));
    expect(createSession(scenario, 'a')).not.toEqual(createSession(scenario, 'b'));
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const { students } = createSession(scenario, `s${i}`);
      for (const key of ['type', 'seat', 'name'] as const) expect(new Set(students.map((s) => s[key])).size).toBe(4);
      for (const s of students) {
        const own = behaviors[s.type].map((b) => b.id);
        expect(s.behaviors.length).toBeGreaterThanOrEqual(2);
        expect(new Set(s.behaviors).size).toBe(s.behaviors.length);
        for (const b of s.behaviors) { expect(own).toContain(b); seen.add(b); }
        const fixed = scenario.focalStudents?.find((f) => f.name === s.name);
        if (fixed && 'misconception' in fixed) expect(s.misconceptionId).toBe(fixed.misconception);
        else if (s.type === 'finished') expect(s.misconceptionId).toBeNull();
        else expect(scenario.misconceptions.map((m) => m.id)).toContain(s.misconceptionId);
        if (s.type === 'lost') expect(s.behaviors).toContain('L4');
        if (s.type === 'finished') expect(s.behaviors).toContain('F3');
        if (s.type === 'noRule') expect(s.behaviors).toEqual(expect.arrayContaining(['S1', 'S4']));
      }
    }
    expect(seen.size).toBe(16);
  });
});

describe('the four students in the triangles lesson', () => {
  const triangles = scenarios.find((s) => s.id === 'triangles')!;
  it('are always the same four, doing what the overview says', () => {
    for (let i = 0; i < 100; i++) {
      const by = Object.fromEntries(createSession(triangles, `f${i}`).students.map((s) => [s.name, s]));
      expect(by.Abigail).toMatchObject({ type: 'doodler', misconceptionId: null, method: 'drawing' });
      expect(by.Abigail.behaviors).toContain('D1');
      expect(by.Betty).toMatchObject({ type: 'lost', misconceptionId: 'every-side', method: 'table' });
      expect(by.Betty.behaviors).toContain('L1');
      expect(by.Carl).toMatchObject({ type: 'noRule', misconceptionId: null, method: 'words' });
      expect(by.Dave).toMatchObject({ type: 'finished', misconceptionId: null, method: 'story' });
      expect(by.Dave.behaviors).toContain('F3');
    }
  });
});

describe('seating', () => {
  it('seats the student who finished early beside another focal student', async () => {
    const { neighborSeat } = await import('../engine/classroom/layout');
    for (let i = 0; i < 200; i++) {
      const { students } = createSession(scenarios[0], `p${i}`);
      const seats = students.map((s) => s.seat);
      for (const s of students.filter((x) => x.type === 'finished')) expect(seats).toContain(neighborSeat(s.seat));
    }
  });
});

describe('book stack', () => {
  it('follows the harmonic rule for any n', () => {
    for (const n of [1, 2, 4, 9, 30]) {
      const s = harmonicStack(n);
      const h = Array.from({ length: n }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b);
      expect(s[0].right).toBeCloseTo(h / 2);
      // Balance: books 1..k have their shared center of mass over the edge beneath book k.
      for (let k = 1; k <= n; k++) {
        const com = s.slice(0, k).reduce((a, b) => a + b.right - 0.5, 0) / k;
        expect(com).toBeCloseTo(k === n ? 0 : s[k].right);
      }
    }
    expect(harmonicStack(4)[0].right).toBeCloseTo(25 / 24);
  });
});

describe('classroom', () => {
  const far = { x: 0, z: -50 };
  const make = (seed: string) => new Director(createSession(scenarios[0], seed));
  const run = (d: Director, sec: number, at = far, look: string | null = null) => { for (let t = 0; t < sec; t += 0.1) d.update(0.1, at, look); };
  const get = (d: Director, type: string) => d.states.find((s) => s.student.type === type)!;

  it('drifts the unattended students, and not the doodler', () => {
    const d = make('drift');
    run(d, 20);
    expect(d.states.some((s) => s.drifted)).toBe(false);
    run(d, 75);
    expect(d.states.filter((s) => s.drifted).map((s) => s.student.type).sort()).toEqual(['finished', 'lost', 'noRule']);
    run(d, 120);
    d.attend(get(d, 'lost').student.id);
    expect(get(d, 'lost').drifted).toBe(false);
    expect(get(d, 'lost').behavior).not.toBe('L4');
  });
  it('pulls the lost student toward head-down', () => {
    let late = 0;
    for (let i = 0; i < 20; i++) { const d = make(`late${i}`); run(d, 150); if (get(d, 'lost').late) late++; }
    expect(late).toBeGreaterThan(10);
  });
  it('has every student type once, and shows every dealt behavior at least once', () => {
    for (let i = 0; i < 60; i++) {
      const d = make(`seen${i}`);
      expect(new Set(d.states.map((s) => s.student.type)).size).toBe(4);
      const seen = new Map(d.states.map((s) => [s.student.id, new Set([s.behavior])]));
      for (let t = 0; t < 240; t += 0.1) {
        d.update(0.1, far, null);
        // A teacher who keeps visiting everyone still gets to see it all.
        if (i % 2 && Math.abs(t % 20) < 0.1) d.states.forEach((s) => d.attend(s.student.id));
        for (const s of d.states) seen.get(s.student.id)!.add(s.behavior);
      }
      for (const s of d.states) expect([...seen.get(s.student.id)!].sort(), `${i} ${s.student.type}`).toEqual([...s.student.behaviors].sort());
    }
  });
  it('masks near the teacher and drifts back after', () => {
    let masked = 0;
    for (let i = 0; i < 30; i++) {
      const d = make(`m${i}`);
      const s = get(d, 'lost');
      run(d, 2, { x: s.pos.x + 1, z: s.pos.z });
      if (s.mask) masked++;
      run(d, 8);
      expect(s.mask).toBeNull();
    }
    expect(masked).toBeGreaterThan(15);
    expect(masked).toBeLessThan(30);
  });
  it('walks to every aisle without crossing a desk', () => {
    const start = { x: 0, z: -4.6 };
    for (const s of SEATS) {
      const path = [start, ...findPath(start, { x: s.x + 0.87, z: s.z })];
      expect(path.length).toBeGreaterThan(1);
      for (let i = 1; i < path.length; i++) for (let k = 0; k <= 50; k++) {
        const x = path[i - 1].x + ((path[i].x - path[i - 1].x) * k) / 50;
        const z = path[i - 1].z + ((path[i].z - path[i - 1].z) * k) / 50;
        expect(blocked(x, z, 0.19)).toBe(false);
      }
      expect(Math.hypot(path.at(-1)!.x - s.x, path.at(-1)!.z - s.z)).toBeLessThan(1.1);
    }
  });
  it('has reachable, open street-view stops', () => {
    const seen = new Set([START.id]);
    for (const id of seen) for (const n of STOPS[id].next) { expect(STOPS[n].next).toContain(id); seen.add(n); }
    expect(seen.size).toBe(STOPS.length);
    for (const s of STOPS) {
      expect(blocked(s.x, s.z), JSON.stringify(s)).toBe(false);
      expect(s.next.length).toBeLessThanOrEqual(5);
      for (const n of s.next) for (let k = 0; k <= 20; k++) expect(blocked(s.x + ((STOPS[n].x - s.x) * k) / 20, s.z + ((STOPS[n].z - s.z) * k) / 20, 0.19)).toBe(false);
    }
  });
  it('has finite poses for every behavior', () => {
    for (const f of Object.values(POSES)) for (let t = 0; t < 30; t += 0.37) for (const s of [1, -1]) for (const v of Object.values(f(t, s))) expect(Number.isFinite(v)).toBe(true);
  });
});
