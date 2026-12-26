import { describe, expect, it } from 'vitest';
import { headDirection, PlankTimer, RepCounter, type Landmark } from '../src/domain/pose';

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

const R = (deg: number): [number, number] => [Math.cos(deg * rad), Math.sin(deg * rad)];
/** Side view, knees bent; `lean` is the back's angle from the floor. */
const situp = (lean: number, v = 0.95) => { const hip: [number, number] = [0.5, 0.8], [c, s] = R(lean); return body({ 11: [hip[0] - 0.25 * c, hip[1] - 0.25 * s], 23: hip, 25: [0.65, 0.62], 27: [0.78, 0.8] }, v); };
/** Front view hanging from a bar at y=0.2; `elbow` closes as the body rises. */
const pullup = (elbow: number, bar = true) => {
  const half = (180 - elbow) / 2 * rad, L = 0.13, drop = 2 * L * Math.cos(half), out = L * Math.sin(half);
  const wristY = bar ? 0.2 : 0.6 - drop, sh = bar ? 0.2 + drop : 0.6;
  return body({ 0: [0.5, sh - 0.1], 11: [0.6, sh], 13: [0.6 + out, (wristY + sh) / 2], 15: [0.6, wristY], 12: [0.4, sh], 14: [0.4 - out, (wristY + sh) / 2], 16: [0.4, wristY], 23: [0.57, sh + 0.3], 24: [0.43, sh + 0.3] });
};
/** Front view; arm 0 = hanging, 180 = overhead; `feet` is half the distance between the ankles. */
const jack = (arm: number, feet: number) => { const [c, s] = R(90 - arm); return body({ 0: [0.5, 0.15], 11: [0.6, 0.3], 12: [0.4, 0.3], 15: [0.6 + 0.25 * c, 0.3 + 0.25 * s], 16: [0.4 - 0.25 * c, 0.3 + 0.25 * s], 23: [0.56, 0.55], 24: [0.44, 0.55], 27: [0.5 + feet, 0.95], 28: [0.5 - feet, 0.95] }); };
const jacks = (feet: (a: number) => number) => (a: number) => jack(180 - a, feet(180 - a));

describe('sit-ups', () => {
  it('counts full sit-ups, not crunches that stay on the floor', () => {
    expect(run(new RepCounter('situps'), a => situp(90 - a), 10, 15, 85).reps).toBe(10);
    expect(run(new RepCounter('situps'), a => situp(90 - a), 5, 55, 85).reps).toBe(0);
  });
  it('bending forward while standing is not a sit-up', () => {
    const bend = (lean: number) => { const [c, s] = R(lean); return body({ 11: [0.5 - 0.25 * c, 0.5 - 0.25 * s], 23: [0.5, 0.5], 25: [0.5, 0.72], 27: [0.5, 0.95] }); };
    expect(run(new RepCounter('situps'), a => bend(90 - a), 5, 5, 85).reps).toBe(0);
  });
});
describe('pull-ups', () => {
  it('counts chin over the bar', () => expect(run(new RepCounter('pullups'), a => pullup(a), 5, 40, 172, 2400).reps).toBe(5));
  it('half way up does not count, and says so', () => {
    const c = new RepCounter('pullups'); let said = false;
    for (let t = 0; t <= 7200; t += 50) said = c.push(pullup(140 + 32 * Math.cos(t / 2400 * 2 * Math.PI)), t).feedback === 'go_lower' || said;
    expect([c.push(pullup(172), 7300).reps, said]).toEqual([0, true]);
  });
  it('waving the arms in the air is not a pull-up', () => expect(run(new RepCounter('pullups'), a => pullup(a, false), 5, 40, 172, 2400).reps).toBe(0));
  it('needs both arms in view', () => expect(run(new RepCounter('pullups'), a => pullup(a).map((p, i) => (i === 16 ? { ...p, v: 0.1 } : p)), 3, 40, 172, 2400).feedback).toBe('not_visible'));
});
describe('jumping jacks', () => {
  it('counts arms and feet together', () => expect(run(new RepCounter('jacks'), jacks(a => 0.05 + a / 180 * 0.16), 12, 12, 165, 1000).reps).toBe(12));
  it('arms alone do not count', () => expect(run(new RepCounter('jacks'), jacks(() => 0.05), 5, 12, 165, 1000)).toMatchObject({ reps: 0 }));
});
describe('plank', () => {
  const hold = (sag = 0, lying = false): Landmark[] => body({ 11: [0.3, 0.6 + (lying ? 0.17 : 0)], 13: [0.3, 0.78], 15: [0.4, 0.78], 23: [0.55, 0.65 + sag + (lying ? 0.12 : 0)], 25: [0.75, 0.7 + (lying ? 0.07 : 0)], 27: [0.95, 0.77] });
  const time = (frames: (t: number) => Landmark[] | null, ms: number) => { const p = new PlankTimer(); let s = p.push(frames(0), 0); for (let t = 50; t <= ms; t += 50) s = p.push(frames(t), t); return s; };
  it('counts only seconds in position and keeps them after a break', () => {
    expect(time(() => hold(), 10_000).reps).toBe(10);
    expect(time(t => (t > 3000 && t < 6000 ? null : hold()), 10_000).reps).toBeGreaterThanOrEqual(6);
    expect(time(t => (t > 3000 && t < 6000 ? null : hold()), 10_000).reps).toBeLessThanOrEqual(7);
  });
  it('sagging or lying down stops the clock', () => { expect(time(() => hold(0.14), 5000)).toMatchObject({ reps: 0, feedback: 'hips_low' }); expect(time(() => hold(0, true), 5000)).toMatchObject({ reps: 0 }); });
  it('a frozen camera earns nothing', () => { const p = new PlankTimer(); p.push(hold(), 0); expect(p.push(hold(), 60_000).reps).toBe(0); });
});
describe('technique score', () => {
  it('rewards depth and control, and is absent before the first rep', () => {
    const deep = run(new RepCounter('pushups'), a => plank(a), 5, 70, 172, 2200).quality, shallow = run(new RepCounter('pushups'), a => plank(a), 5, 95, 172, 900).quality;
    expect(new RepCounter('pushups').push(plank(172), 0).quality).toBeNull();
    expect(deep).toBeGreaterThan(90); expect(shallow).toBeLessThan((deep as number) - 10);
  });
});
