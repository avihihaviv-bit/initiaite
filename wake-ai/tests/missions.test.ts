import { describe, expect, it, afterEach } from 'vitest';
import vectors from './fixtures/focus.json';
import { seeded } from './helpers';
import { CHALLENGE_KINDS } from '../src/domain/types';
import { ACTIVE, DEFAULT_COUNT, MAX_COUNT, parseChallenge } from '../src/domain/challenges';
import { activeUntil, blockedNow, focusForAlarm, focusWindow, NEVER_BLOCK, SOCIAL_PACKAGES, type FocusRule } from '../src/domain/focus';
import { operate, operatorQuestion, OPS, seriesQuestion, slide, slideBoard, slideMoves, slideSolved, StepCounter, stroopQuestion, typedRight, typedUpTo } from '../src/domain/games';
import { features, matchFeatures, MIN_DETAIL, NEEDED, toGray } from '../src/domain/photo';
import { logicQuestion } from '../src/domain/logic';

const tz = process.env.TZ;
afterEach(() => { process.env.TZ = tz; });
const levels = ['easy', 'medium', 'hard'] as const;

describe('photo matching', () => {
  /** A made-up cluttered scene: overlapping shaded boxes and discs. */
  const scene = (seed: number) => {
    const r = seeded(seed), shapes = Array.from({ length: 70 }, () => ({ x: r() * 300 - 20, y: r() * 300 - 20, s: 8 + r() * 45, v: 20 + r() * 220, round: r() < 0.5, g: r() * 40 }));
    return (x: number, y: number) => { let v = 120; for (const s of shapes) if (s.round ? Math.hypot(x - s.x, y - s.y) < s.s / 2 : Math.abs(x - s.x) < s.s / 2 && Math.abs(y - s.y) < s.s / 2.6) v = s.v + (x - s.x) / s.s * s.g; return v; };
  };
  /** Photographs it turned, closer or farther, tilted, with other light and sensor noise. */
  const shoot = (f: (x: number, y: number) => number, { turn = 0, zoom = 1, tilt = 0, light = 1, noise = 0, seed = 5 } = {}) => {
    const w = 320, h = 240, px = new Uint8Array(w * h * 4), r = seeded(seed), c = Math.cos(turn), s = Math.sin(turn);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = 1 + tilt * (x - w / 2) / w, u = (x - w / 2) / zoom / d, v = (y - h / 2) / zoom / d;
      const g = Math.max(0, Math.min(255, f(130 + c * u - s * v, 130 + s * u + c * v) * light + (r() - 0.5) * noise));
      px.set([g, g, g, 255], (y * w + x) * 4);
    }
    return features(toGray(px, w, h));
  };
  const mug = scene(3), sink = scene(8), ref = shoot(mug);
  it('accepts the same thing from another angle, distance and light', () => {
    expect(ref.length).toBeGreaterThan(MIN_DETAIL);
    for (const view of [{}, { turn: 0.2, light: 0.6, noise: 30 }, { zoom: 1.3, tilt: 0.2, noise: 20 }, { zoom: 0.75, turn: -0.15, light: 1.2 }]) expect(matchFeatures(ref, shoot(mug, view)), JSON.stringify(view)).toMatchObject({ ok: true });
  });
  it('refuses something else, a wall and darkness', () => {
    expect(matchFeatures(ref, shoot(sink)).inliers).toBeLessThan(NEEDED - 3);
    expect(matchFeatures(ref, shoot(() => 128, { noise: 25 })).ok).toBe(false);
    expect(matchFeatures(ref, shoot(mug, { light: 0.01, noise: 12 })).ok).toBe(false);
  });
  it('a plain wall is refused as a reference', () => expect(shoot(() => 180, { noise: 8 }).length).toBeLessThan(MIN_DETAIL));
});

describe('questions', () => {
  it('missing sign has exactly one right answer', () => { const r = seeded(4); for (const d of levels) for (let i = 0; i < 300; i++) { const q = operatorQuestion(d, r); expect(OPS.filter(o => operate(q.a, o, q.b) === q.result)).toEqual([q.answer]); } });
  it('series offer four different options including the answer', () => { const r = seeded(5); for (const d of levels) for (let i = 0; i < 300; i++) { const q = seriesQuestion(d, r); expect(new Set(q.options).size).toBe(4); expect(q.options).toContain(q.answer); expect(q.shown.every(Number.isInteger)).toBe(true); } });
  it('logic questions have one right option in both languages', () => { const r = seeded(6); for (const lang of ['he', 'en'] as const) for (const d of levels) for (let i = 0; i < 100; i++) { const q = logicQuestion(d, lang, r); expect(new Set(q.options).size).toBe(q.options.length); expect(q.options.length).toBeGreaterThan(1); expect(q.options[q.answer]).toBeTruthy(); } });
  it('colour game mostly disagrees with the word', () => { const r = seeded(7), q = Array.from({ length: 200 }, () => stroopQuestion(['a', 'b', 'c'], r)); expect(q.filter(x => x.word !== x.ink).length).toBeGreaterThan(120); });
  it('typing forgives case and quotes, not letters', () => { expect(typedRight('I am “awake”', 'i am "awake" ')).toBe(true); expect(typedRight('I am awake', 'I am awak')).toBe(false); expect(typedUpTo('abcd', 'abx')).toBe(0.5); });
});

describe('sliding puzzle', () => {
  it('starts unsolved, only accepts legal moves and is solvable', () => {
    for (const d of levels) {
      const b = slideBoard(d, seeded(9));
      expect(slideSolved(b)).toBe(false);
      expect([...b].sort((x, y) => x - y)).toEqual(b.map((_, i) => i));
      const far = b.findIndex((_, i) => !slideMoves(b).includes(i));
      expect(slide(b, far)).toBe(b);
    }
    // Breadth-first proof for the easy board.
    const start = slideBoard('easy', seeded(9)), seen = new Set([start.join()]);
    let layer = [start], solved = false;
    for (let n = 0; n < 16 && !solved; n++) layer = layer.flatMap(b => slideMoves(b).map(m => slide(b, m))).filter(b => { if (slideSolved(b)) solved = true; const k = b.join(); return !seen.has(k) && !!seen.add(k); });
    expect(solved).toBe(true);
  });
});

describe('steps', () => {
  const walk = (hz: number, amp: number, s: number) => { const c = new StepCounter(); for (let t = 0; t < s * 1000; t += 20) c.push(0, 0, 1 + amp * Math.sin(2 * Math.PI * hz * t / 1000), t); return c.count; };
  it('counts a walk, not a table or a single jolt', () => {
    expect(walk(1.8, 0.35, 20)).toBeGreaterThanOrEqual(33); expect(walk(1.8, 0.35, 20)).toBeLessThanOrEqual(37);
    expect(walk(1.8, 0.03, 20)).toBe(0); expect(walk(1.8, 0.35, 1.2)).toBe(0);
  });
});

describe('challenge settings', () => {
  it('every kind has a default within its limits', () => { for (const k of CHALLENGE_KINDS) if (MAX_COUNT[k]) expect(DEFAULT_COUNT[k], k).toBeLessThanOrEqual(MAX_COUNT[k] as number); expect(ACTIVE).toContain('photo'); });
  it('impossible amounts are brought down', () => expect(parseChallenge({ kind: 'pullups', count: 900 }).count).toBe(MAX_COUNT.pullups));
});

describe('focus', () => {
  for (const v of vectors) it(v.name, () => {
    process.env.TZ = v.tz;
    const w = focusWindow({ enabled: true, days: v.days, from: v.from, to: v.to, start: null, end: null }, new Date(v.now));
    expect(w && [new Date(w.start).toISOString(), new Date(w.end).toISOString()]).toEqual(v.start && v.end ? [v.start.replace('Z', '.000Z'), v.end.replace('Z', '.000Z')] : null);
  });
  const rule = (p: Partial<FocusRule>): FocusRule => ({ id: '1', name: '', apps: ['a'], enabled: true, days: [], from: 0, to: 0, start: null, end: null, ...p });
  it('a session ends by itself, and overlapping rules keep the later end', () => {
    const now = new Date(2026, 11, 25, 12), t = now.getTime();
    expect(activeUntil(rule({ start: t - 1, end: t + 1000 }), now)).toBe(t + 1000);
    expect(activeUntil(rule({ start: t - 1000, end: t }), now)).toBeNull();
    expect(activeUntil(rule({ start: t + 5, end: t + 1000 }), now)).toBeNull();
    expect(activeUntil(rule({ start: t - 1, end: t + 1000, enabled: false }), now)).toBeNull();
    expect(blockedNow([rule({ start: t, end: t + 10 }), rule({ start: t, end: t + 99, apps: ['a', 'b'] })], now)).toEqual(new Map([['a', t + 99], ['b', t + 99]]));
  });
  it('"until 8" after an alarm', () => { const ring = new Date(2026, 11, 26, 7).getTime(); expect(focusForAlarm({ ring, untilHour: 8, untilMinute: 0 }).end - ring).toBe(3_600_000); expect(focusForAlarm({ ring, untilHour: 6, untilMinute: 0 }).end - ring).toBe(23 * 3_600_000); });
  it('phone, settings and launcher can never be blocked', () => { for (const p of ['com.android.phone', 'com.google.android.dialer', 'com.android.settings', 'com.google.android.apps.nexuslauncher', 'ai.wake.app']) expect(NEVER_BLOCK.test(p) || /launcher/.test(p), p).toBe(true); expect(SOCIAL_PACKAGES.some(p => NEVER_BLOCK.test(p))).toBe(false); });
});
