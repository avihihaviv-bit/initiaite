import { describe, expect, it, afterEach } from 'vitest';
import vectors from './fixtures/schedule.json';
import { alarm, seeded, wake } from './helpers';
import { backupAlarm, findDue, GUARD_MS, GUARD_RENEW_MS, nextOccurrence, onceDateFor, planIosNotifications } from '../src/domain/schedule';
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
    expect(understand('Wake me tomorrow at 7:30 with push-ups', [], now)).toMatchObject({ type: 'create_alarm', hour: 7, minute: 30, date: '2026-12-26', challenge: 'pushups' });
    expect(understand('שעון מעורר בשעה 6:45 בימי חול', [], now)).toMatchObject({ type: 'create_alarm', days: [1, 2, 3, 4, 5] });
    expect(understand('delete the 7:00 alarm', [alarm()], now)).toEqual({ type: 'delete_alarm', alarmId: 'a1' });
    expect(understand('delete the 8:00 alarm', [alarm()], now)).toEqual({ type: 'unknown' });
    expect(understand('כבה את השעון של 7:00', [alarm()], now)).toMatchObject({ type: 'update_alarm', enabled: false });
    expect(understand('give me a 1 minute math challenge', [], now).type).toBe('custom_challenge');
    expect(understand('נתח את ההרגלים שלי', [], now).type).toBe('habits');
  });
  it('rejects malformed or unknown-target proposals from the model', () => {
    const as = [alarm()];
    expect(parseProposal({ type: 'delete_alarm', alarmId: 'nope' }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 25, minute: 0 }, as)).toBeNull();
    expect(parseProposal({ type: 'update_alarm', alarmId: 'a1' }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 7, minute: 0, days: [1, 1] }, as)).toBeNull();
    expect(parseProposal({ type: 'create_alarm', hour: 7, minute: 0 }, as)).toMatchObject({ days: [], date: null });
  });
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
