import { describe, expect, it } from 'vitest';
import { headDirection, RepCounter, type Landmark } from '../src/domain/pose';

const rad = Math.PI / 180;
const body = (set: Record<number, [number, number]>, v = 0.95): Landmark[] =>
  Array.from({ length: 33 }, (_, i) => { const p = set[i]; return p ? { x: p[0], y: p[1], v } : { x: 0, y: 0, v: 0 }; });

/** Side-on plank with the given elbow angle; `sag` drops the hips. */
const plank = (elbow: number, v = 0.95, sag = 0) => {
  const half = (180 - elbow) / 2 * rad, L = 0.12;
  const wrist: [number, number] = [0.3, 0.8];
  const el: [number, number] = [wrist[0] + L * Math.sin(half), wrist[1] - L * Math.cos(half)];
  const sh: [number, number] = [el[0] - L * Math.sin(half), el[1] - L * Math.cos(half)];
  return body({ 11: sh, 13: el, 15: wrist, 23: [sh[0] + 0.25, (sh[1] + 0.8) / 2 + sag], 25: [sh[0] + 0.5, 0.8] }, v);
};
const squat = (knee: number) => {
  const h = (180 - knee) / 2 * rad, L = 0.2;
  const ankle: [number, number] = [0.5, 0.9];
  const k: [number, number] = [0.5 + L * Math.sin(h), 0.9 - L * Math.cos(h)];
  const hip: [number, number] = [k[0] - L * Math.sin(h), k[1] - L * Math.cos(h)];
  return body({ 11: [hip[0] + 0.05, hip[1] - 0.25], 23: hip, 25: k, 27: ankle });
};
const run = (c: RepCounter, make: (a: number) => Landmark[], cycles: number, lo: number, hi: number, ms = 1600, t0 = 0) => {
  let s = c.push(make(hi), t0);
  for (let t = 0; t <= cycles * ms; t += 50) s = c.push(make((hi + lo) / 2 + (hi - lo) / 2 * Math.cos(t / ms * 2 * Math.PI)), t0 + t);
  return s;
};

describe('push-ups', () => {
  it('counts full reps exactly', () => expect(run(new RepCounter('pushups'), a => plank(a), 10, 70, 172).reps).toBe(10));
  it('ignores half reps and says why', () => {
    const c = new RepCounter('pushups');
    let lower = false;
    for (let t = 0; t <= 6400; t += 50) lower = c.push(plank(145 + 27 * Math.cos(t / 1600 * 2 * Math.PI)), t).feedback === 'go_lower' || lower;
    expect(c.push(plank(172), 6500).reps).toBe(0);
    expect(lower).toBe(true);
  });
  it('does not double count jitter around the thresholds', () => {
    const c = new RepCounter('pushups');
    let s = c.push(plank(172), 0), n = 0;
    for (let t = 0; t < 3000; t += 50) s = c.push(plank(100 + (n++ % 2 ? 8 : -8)), t);
    for (let t = 3000; t < 6000; t += 50) s = c.push(plank(150 + (n++ % 2 ? 8 : -8)), t);
    expect(s.reps).toBeLessThanOrEqual(1);
  });
  it('does not count bouncing faster than a person can move', () => expect(run(new RepCounter('pushups'), a => plank(a), 10, 40, 178, 400).reps).toBe(0));
  it('does not count low-confidence frames', () => {
    const s = run(new RepCounter('pushups'), a => plank(a, 0.3), 5, 70, 172);
    expect([s.reps, s.feedback]).toEqual([0, 'not_visible']);
  });
  it('drops a rep if the body disappears in the middle', () => {
    const c = new RepCounter('pushups');
    c.push(plank(172), 0);
    for (let t = 50; t < 800; t += 50) c.push(plank(75), t);
    for (let t = 800; t < 2500; t += 50) c.push(null, t);
    expect(c.push(plank(172), 2600).reps).toBe(0);
  });
  it('flags sagging hips and refuses the rep', () => {
    const c = new RepCounter('pushups');
    let seen = false;
    for (let t = 0; t <= 4800; t += 50) seen = c.push(plank(121 + 51 * Math.cos(t / 1600 * 2 * Math.PI), 0.95, 0.12), t).feedback === 'hips_low' || seen;
    expect(seen).toBe(true);
    expect(c.push(plank(172), 5000).reps).toBe(0);
  });
  it('will not count arm bends while standing', () => expect(run(new RepCounter('pushups'), a => {
    const p = plank(a); p[23] = { x: 0.3, y: 0.99, v: 0.95 }; p[11] = { ...(p[11] as Landmark), x: 0.3 }; return p;
  }, 5, 70, 172).reps).toBe(0));
});
describe('squats', () => {
  it('counts full reps', () => expect(run(new RepCounter('squats'), squat, 8, 80, 175).reps).toBe(8));
  it('ignores shallow ones', () => expect(run(new RepCounter('squats'), squat, 8, 125, 175).reps).toBe(0));
});
it('head direction', () => {
  const f = (n: number) => headDirection(body({ 0: [n, 0.5], 7: [0.6, 0.5], 8: [0.4, 0.5] }));
  expect([f(0.5), f(0.58), f(0.42), headDirection(null)]).toEqual(['center', 'left', 'right', null]);
});
