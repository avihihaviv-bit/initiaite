import { describe, expect, it, afterEach } from 'vitest';
import vectors from './fixtures/schedule.json';
import { alarm, seeded, wake } from './helpers';
import { backupAlarm, findDue, GUARD_MS, GUARD_RENEW_MS, nextOccurrence, nextPre, onceDateFor, planIosNotifications, preVolume } from '../src/domain/schedule';
import { DEFAULT_PRE, NO_OPTIONS, parseOptions } from '../src/domain/options';
import { unconfirmed } from '../src/domain/ring';
import type { Alarm } from '../src/domain/types';
import { evaluate, isCorrect, mathQuestion, solve } from '../src/domain/math';
import { memoryRound } from '../src/domain/memory';
import { ShakeCounter } from '../src/domain/shake';
import { phraseMatches } from '../src/domain/speech';
import { localCustomSpec, parseChallenge, parseCustomSpec } from '../src/domain/challenges';
import { achievements, levelFor, streak, totalXp, weeklyGoals } from '../src/domain/gamify';
import { summarize } from '../src/domain/analytics';
import { parseProposal, parseTime, understand } from '../src/domain/assistant';

const tz = process.env.TZ;
afterEach(() => { process.env.TZ = tz; });

describe('schedule', () => {
  for (const v of vectors) it(v.name, () => {
    process.env.TZ = v.tz;
    const got = nextOccurrence({ ...v, enabled: true }, new Date(v.now));
    expect(got?.toISOString().replace('.000', '') ?? null).toBe(v.next);
  });
  it('disabled alarms never fire', () => expect(nextOccurrence(alarm({ enabled: false }), new Date())).toBeNull());
  it('one-time date rolls to tomorrow when passed', () => {
    expect(onceDateFor(7, 0, new Date(2026, 0, 31, 8))).toBe('2026-02-01');
    expect(onceDateFor(9, 0, new Date(2026, 0, 31, 8))).toBe('2026-01-31');
  });
  it('finds a due alarm once, and not when edited after or too old', () => {
    const now = new Date(2026, 11, 25, 7, 5), t = new Date(2026, 11, 25, 7, 0).getTime();
    const a = alarm({ days: [5] });
    expect(findDue([a], () => false, now)?.scheduledAt).toBe(t);
    expect(findDue([a], () => true, now)).toBeNull();
    expect(findDue([{ ...a, updatedAt: t + 1 }], () => false, now)).toBeNull();
    expect(findDue([a], () => false, new Date(2026, 11, 25, 7, 31))).toBeNull();
  });
  it('iOS plan stays in the 64 limit, covers every alarm and chains the soonest', () => {
    const now = new Date(2026, 11, 25, 6);
    const many = Array.from({ length: 7 }, (_, i) => alarm({ id: `a${i}`, hour: 7 + i, days: [0, 1, 2, 3, 4, 5, 6] }));
    const plan = planIosNotifications(many, now);
    expect(plan.length).toBeLessThanOrEqual(60);
    expect(new Set(plan.map(p => p.alarmId)).size).toBe(7);
    expect(plan.filter(p => p.id.startsWith('a0:c')).length).toBe(11);
    expect(new Set(plan.map(p => p.id)).size).toBe(plan.length);
    expect(planIosNotifications([alarm({ days: [5] })], now).filter(p => p.weekday === null)[0]).toMatchObject({ hour: 7, minute: 0, second: 30, day: 25 });
  });
});

describe('math', () => {
  it('honours precedence and rejects junk', () => {
    expect(evaluate('2 + 3 × 4')).toBe(14);
    expect(evaluate('(2+3)*4-6/3')).toBe(18);
    for (const bad of ['', '2+', 'alert(1)', '1/0', '2 3x', '(1']) expect(evaluate(bad)).toBeNull();
    expect(solve('3x + 5 = 20')).toBe(5);
    expect(solve('4x − 8 = 12')).toBe(5);
    expect(solve('x = 7')).toBe(7);
  });
  it('generates integer, self-consistent questions at every level', () => {
    const r = seeded(7);
    for (const d of ['easy', 'medium', 'hard'] as const) for (let i = 0; i < 500; i++) {
      const q = mathQuestion(d, r);
      expect(Number.isInteger(q.answer), q.prompt).toBe(true);
      expect(isCorrect(String(q.answer), q.answer)).toBe(true);
      expect(isCorrect(String(q.answer + 1), q.answer)).toBe(false);
    }
    expect(isCorrect('', 0)).toBe(false);
  });
});

describe('other challenges', () => {
  it('memory grows and rotates', () => {
    const r = seeded(3);
    expect([0, 1, 2, 3].map(i => memoryRound('easy', i, r).mode)).toEqual(['numbers', 'colors', 'symbols', 'cards']);
    expect(memoryRound('easy', 4, r).items.length).toBeGreaterThan(memoryRound('easy', 0, r).items.length);
    const cards = memoryRound('hard', 3, r).items;
    for (const c of cards) expect(cards.filter(x => x === c).length).toBe(2);
  });
  it('shake needs release between hits and ignores rest', () => {
    const s = new ShakeCounter();
    for (let t = 0; t < 1000; t += 50) s.push(0, 0, 1, t);
    expect(s.count).toBe(0);
    for (let t = 1000; t < 2000; t += 50) s.push(3, 0, 0, t);
    expect(s.count).toBe(1);
    for (let i = 0; i < 10; i++) { s.push(0, 0, 1, 2000 + i * 400); s.push(3, 0, 0, 2200 + i * 400); }
    expect(s.count).toBe(11);
  });
  it('phrases tolerate slips but not other sentences', () => {
    expect(phraseMatches('I am awake and ready for today', 'i am awake and ready for the day')).toBe(true);
    expect(phraseMatches('אני ער ומוכן ליום חדש', 'אני ער ומוכן ליום חדש!')).toBe(true);
    expect(phraseMatches('I am awake and ready', 'leave me alone please')).toBe(false);
    expect(phraseMatches('I am awake', '')).toBe(false);
  });
  it('validates AI specs and never trusts them blindly', () => {
    const ok = { title: 'x', steps: [{ type: 'math', expression: '3*4' }, { type: 'choice', prompt: 'p', options: ['a', 'b'], answerIndex: 1 }] };
    expect(parseCustomSpec(ok)?.steps.length).toBe(2);
    for (const steps of [[], [{ type: 'math', expression: '1/3' }], [{ type: 'math', expression: 'process.exit()' }], [{ type: 'choice', prompt: 'p', options: ['a', 'a'], answerIndex: 0 }], [{ type: 'choice', prompt: 'p', options: ['a', 'b'], answerIndex: 2 }], [{ type: 'eval' }]])
      expect(parseCustomSpec({ title: 'x', steps })).toBeNull();
    expect(parseChallenge({ kind: 'custom', spec: {} }).kind).toBe('math');
    expect(parseChallenge(null).kind).toBe('math');
  });
  it('offline custom challenges are always playable', () => {
    for (const q of ['give me a hard memory challenge', 'תן לי אתגר מתמטי של דקה', 'חידה', '2 min math'])
      expect(parseCustomSpec(localCustomSpec(q, 't', seeded(5)))).not.toBeNull();
    expect(localCustomSpec('אתגר זיכרון קשה', 't').steps[0]?.type).toBe('sequence');
  });
});

describe('progress and analytics', () => {
  const d = (n: number, h = 7) => new Date(2026, 11, n, h);
  it('streak skips alarm-free days, resets on a miss, never deducts XP', () => {
    const ws = [wake(d(1)), wake(d(2)), wake(d(5)), wake(d(6), { outcome: 'missed', dismissedAt: null }), wake(d(7))];
    expect(streak(ws)).toEqual({ current: 1, best: 3 });
    expect(totalXp(ws, [])).toBe(400);
    expect(totalXp(ws.slice(0, 3), [])).toBeLessThan(totalXp(ws, []));
  });
  it('levels are continuous', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0 });
    expect(levelFor(199).level).toBe(1);
    expect(levelFor(200)).toMatchObject({ level: 2, into: 0, need: 300 });
    expect(levelFor(500).level).toBe(3);
  });
  it('weekly goals only see this week; achievements see everything', () => {
    const ws = [wake(d(1)), wake(d(20)), wake(d(21))];
    expect(weeklyGoals(ws, [], d(25))[0]).toMatchObject({ value: 2, done: false });
    expect(achievements(ws, []).find(a => a.id === 'streak_3')?.done).toBe(true);
  });
  it('reports null, not zero, when nothing was measured', () => {
    const s = summarize([], [], 7, d(25));
    expect([s.onTimePct, s.avgUpMinutes, s.avgChallengeMs, s.successPct]).toEqual([null, null, null, null]);
    expect(s.byDay.every(x => x.delayMin === null)).toBe(true);
  });
  it('separates alarm time from the time the user was up', () => {
    const s = summarize([wake(d(24), { dismissedAt: d(24).getTime() + 600_000, snoozes: 1 }), wake(d(25), { outcome: 'missed', dismissedAt: null })], [], 7, d(25));
    expect([s.avgAlarmMinutes, s.avgUpMinutes, s.snoozes, s.onTimePct, s.completed]).toEqual([420, 430, 1, 0, 1]);
  });
});

describe('assistant', () => {
  const now = new Date(2026, 11, 25, 12);
  it('reads times in both languages', () => {
    expect(parseTime('wake me at 7:30')).toEqual({ hour: 7, minute: 30 });
    expect(parseTime('at 6 am')).toEqual({ hour: 6, minute: 0 });
    expect(parseTime('at 12 am')).toEqual({ hour: 0, minute: 0 });
    expect(parseTime('תעיר אותי מחר ב-7 וחצי')).toEqual({ hour: 7, minute: 30 });
    expect(parseTime('בשעה 6:15')).toEqual({ hour: 6, minute: 15 });
    expect(parseTime('hello')).toBeNull();
  });
  it('maps requests to proposals', () => {
    expect(understand('Wake me tomorrow at 7:30 with push-ups', [], now)).toMatchObject({ type: 'create_alarm', draft: { hour: 7, minute: 30, date: '2026-12-26', challenges: [{ kind: 'pushups', count: 10 }] } });
    expect(understand('שעון מעורר בשעה 6:45 בימי חול', [], now)).toMatchObject({ type: 'create_alarm', draft: { hour: 6, minute: 45, days: [0, 1, 2, 3, 4] } });
    expect(understand('delete the 7:00 alarm', [alarm()], now)).toEqual({ type: 'delete_alarm', alarmId: 'a1' });
    expect(understand('delete the 8:00 alarm', [alarm()], now)).toEqual({ type: 'unknown' });
    expect(understand('כבה את השעון של 7:00', [alarm()], now)).toMatchObject({ type: 'update_alarm', enabled: false });
    expect(understand('give me a 1 minute math challenge', [], now).type).toBe('custom_challenge');
    expect(understand('נתח את ההרגלים שלי', [], now).type).toBe('habits');
    for (const [q, type] of [['Why did I snooze three times this week?', 'snoozes'], ['כמה פעמים לחצתי נודניק', 'snoozes'], ['Create a different challenge for tomorrow', 'different'], ['Make my math challenges harder', 'harder'], ['Which days do I wake up latest?', 'latest_day'], ['Give me a simple morning routine', 'routine'], ['תן לי סיכום של הבוקר', 'morning']] as const) expect(understand(q, [], now).type, q).toBe(type);
  });
  it('rejects malformed or unknown-target proposals from the model', () => {
    const as = [alarm()];
    expect(parseProposal({ type: 'delete_alarm', alarmId: 'nope' }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 25, minute: 0 }, as)).toBeNull();
    expect(parseProposal({ type: 'update_alarm', alarmId: 'a1' }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 7, minute: 0, days: [1, 1] }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 7, minute: 0 }, as)).toMatchObject({ draft: { days: [], date: null } });
    expect(parseProposal({ type: 'create_alarm', hour: 7, minute: 0, challenges: [{ kind: 'pushups', count: 900 }, { kind: 'nonsense' }], preMinutes: 10 }, as)).toMatchObject({ draft: { challenges: [{ kind: 'pushups', count: 50 }], pre: { minutes: 10 } } });
  });
});

describe('skipping, exact times and the gentle alarm', () => {
  const now = new Date(2026, 11, 25, 22), at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
  const every = (o: Partial<Alarm['options']>) => alarm({ days: [0, 1, 2, 3, 4, 5, 6], options: { ...NO_OPTIONS, ...o } });
  it('skips once, then carries on, and a skipped morning is not reported as missed', () => {
    const a = every({ skipUntil: at(26, 7).getTime() });
    expect(nextOccurrence(a, now)).toEqual(at(27, 7));
    expect(findDue([a], () => false, at(26, 7, 1))).toBeNull();
    expect(unconfirmed([{ ...a, updatedAt: at(25, 20).getTime() }], () => false, at(26, 12), 1)).toEqual([]);
    expect(planIosNotifications([a], now)[0]).toMatchObject({ weekday: null, day: 27 });
  });
  it('timers ring at the exact second', () => expect(nextOccurrence(every({ exactAt: now.getTime() + 90_500 }), now)!.getTime()).toBe(now.getTime() + 90_500));
  it('gentle sound starts early and leaves the main alarm where it was', () => {
    const a = every({ pre: { ...DEFAULT_PRE, minutes: 10 } });
    expect(nextPre(a, now)).toEqual({ at: at(26, 6, 50).getTime(), main: at(26, 7).getTime() });
    expect(nextOccurrence(a, now)).toEqual(at(26, 7));
    expect(nextPre(a, at(26, 6, 55))).toEqual({ at: at(27, 6, 50).getTime(), main: at(27, 7).getTime() });
    expect(nextPre(every({ pre: { ...DEFAULT_PRE, minutes: 15, mode: 'chimes', every: 5 } }), at(26, 6, 47))?.at).toBe(at(26, 6, 50).getTime());
  });
  it('gentle volume only ever rises', () => {
    const v = Array.from({ length: 11 }, (_, i) => preVolume(0.08, 0, 10, i));
    expect(v[0]).toBeCloseTo(0.08); expect(v[10]).toBeCloseTo(0.8); expect([...v].sort((a, b) => a - b)).toEqual(v);
  });
  it('damaged extras never stop an alarm from loading', () => { for (const x of [null, 'x', { pre: 5, more: [{}], wallpaper: { zoom: 'NaN' } }]) expect(() => parseOptions(x)).not.toThrow(); });
});

describe('back-up alarm while solving', () => {
  it('never rings before the requested time, also just before midnight', () => {
    for (const start of [new Date(2026, 11, 26, 2, 35, 55), new Date(2026, 11, 26, 2, 35, 0), new Date(2026, 11, 26, 23, 59, 10)]) {
      const until = start.getTime() + GUARD_MS, at = nextOccurrence(backupAlarm(alarm({ days: [1, 3] }), 'x', until), start)!.getTime();
      expect(at).toBeGreaterThanOrEqual(until);
      expect(at - until).toBeLessThan(60_000);
    }
  });
  it('is renewed well before it is due', () => expect(GUARD_RENEW_MS * 2).toBeLessThan(GUARD_MS));
});
