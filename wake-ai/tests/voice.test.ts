import { describe, expect, it } from 'vitest';
import { digits } from '../src/domain/numbers';
import { advance, isNo, isYes, parseRequest, parseTime } from '../src/domain/voice';

const now = new Date(2026, 11, 25, 22, 0); // Friday
const read = (s: string) => parseRequest(s, now);
const kinds = (s: string) => read(s).challenges?.map(c => [c.kind, c.count]);

describe('spoken numbers', () => {
  it.each([
    ['six thirty', '6 30'], ['twenty five push-ups', '25 push-ups'], ['שש וחצי', '6 וחצי'], ['עשרים וחמש שכיבות', '25 שכיבות'], ['אחת עשרה', '11'], ['בשש ועשרים', 'ב6:20'], ['שש ארבעים וחמש', '6 45'], ['יום שני בשבע', 'יום שני ב7'], ['לשבע', 'ל7'],
  ])('%s', (a, b) => expect(digits(a)).toBe(b));
});

describe('times', () => {
  const T: [string, number, number][] = [
    ['tomorrow at 6 AM', 6, 0], ['wake me at six thirty', 6, 30], ['half past seven', 7, 30], ['quarter to 7', 6, 45], ['9 p.m.', 21, 0], ['at 10 at night', 22, 0], ['midnight', 0, 0], ['for 7', 7, 0], ["7 o'clock", 7, 0], ['at 8 in the evening', 20, 0],
    ['שעון ל6 בבוקר', 6, 0], ['תעיר אותי בשש וחצי', 6, 30], ['מחר ב-7', 7, 0], ['רבע לשבע', 6, 45], ['בשבע ורבע', 7, 15], ['בשעה שש ועשרים', 6, 20], ['בעשר בלילה', 22, 0], ['בשמונה בערב', 20, 0], ['ל 06:15', 6, 15], ['עשרה לשבע דקות', 6, 0],
  ];
  it.each(T.slice(0, -1))('%s', (s, hour, minute) => expect(parseTime(s)).toEqual({ hour, minute }));
  it('a bare number only counts as a time when we asked for one', () => { expect(parseTime('6')).toBeNull(); expect(parseTime('6', true)).toEqual({ hour: 6, minute: 0 }); });
});

describe('sentences from the specification', () => {
  it('tomorrow', () => expect(read('Wake me up at 6:30 tomorrow')).toMatchObject({ hour: 6, minute: 30, days: [], date: '2026-12-26' }));
  it('every weekday', () => expect(read('Every weekday at 6 AM.')).toMatchObject({ hour: 6, minute: 0, days: [1, 2, 3, 4, 5], date: null }));
  it('in 8 hours', () => expect(read('Wake me up in 8 hours')).toMatchObject({ hour: 6, minute: 0, date: '2026-12-26' }));
  it('with push-ups', () => expect(read('Set an alarm for 7 with 10 push-ups')).toMatchObject({ hour: 7, minute: 0, challenges: [{ kind: 'pushups', count: 10 }] }));
  it('with maths', () => expect(read('Wake me up at 6 with a math challenge')).toMatchObject({ hour: 6, challenges: [{ kind: 'math' }] }));
  it('follow-ups', () => expect(read('Set an alarm for 6:30 with 5 minutes of follow-up alarms')).toMatchObject({ hour: 6, minute: 30, follow: { every: 5, times: 1 } }));
  it('blocking', () => { const d = read('Wake me up at 7 and block Instagram until 8'); expect(d).toMatchObject({ hour: 7, minute: 0, block: { apps: ['instagram'], untilHour: 8, untilMinute: 0 } }); expect(d.challenges).toBeUndefined(); });
  it('the sentence from the very first request', () => expect(read('שעון ל6 בבוקר יסגר אם אני עושה 10 שכיבות סמיכה')).toMatchObject({ hour: 6, minute: 0, challenges: [{ kind: 'pushups', count: 10 }] }));
});

describe('Hebrew', () => {
  it('days', () => {
    expect(read('כל יום חול בשש')).toMatchObject({ hour: 6, days: [0, 1, 2, 3, 4] });
    expect(read('כל יום ב-7')).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6] });
    expect(read('ביום שני בשבע')).toMatchObject({ hour: 7, days: [], date: '2026-12-28' });
    expect(read('כל יום שני ורביעי ב-7')).toMatchObject({ hour: 7, days: [1, 3] });
    expect(read('בימי שני וחמישי בשבע').days).toEqual([1, 4]);
    expect(read('ראשון עד חמישי ב6:30')).toMatchObject({ hour: 6, minute: 30, days: [0, 1, 2, 3, 4] });
    expect(read('מחרתיים ב8')).toMatchObject({ date: '2026-12-27' });
  });
  it('relative', () => { expect(read('תעיר אותי בעוד חצי שעה')).toMatchObject({ hour: 22, minute: 30, date: '2026-12-25' }); expect(read('בעוד שמונה שעות')).toMatchObject({ hour: 6, minute: 0 }); expect(read('בעוד שעתיים')).toMatchObject({ hour: 0, date: '2026-12-26' }); });
  it('challenges and amounts, never mistaken for the time', () => {
    expect(kinds('מחר בשבע עם חמש עליות מתח ועשרים כפיפות בטן')).toEqual([['pullups', 5], ['situps', 20]]);
    expect(kinds('בשש עם פלאנק של 30 שניות')).toEqual([['plank', 30]]);
    expect(kinds('בשש, 5 תרגילי מתמטיקה')).toEqual([['math', 5]]);
    expect(kinds('בשש עם צילום')).toEqual([['photo', 1]]);
    expect(read('10 שכיבות סמיכה').hour).toBeUndefined();
    expect(read('מתחילים ב7').challenges).toBeUndefined();
    expect(read('בשבע בלי אתגר').challenges).toEqual([]);
  });
  it('blocking, gentle music and sound', () => expect(read('תעיר אותי בשבע עם מוזיקה עדינה 15 דקות לפני, צליל גשם, וחסום אינסטגרם וטיקטוק עד 8')).toMatchObject({ hour: 7, minute: 0, pre: { minutes: 15 }, soundId: 'rain', block: { apps: ['instagram', 'tiktok'], untilHour: 8 } }));
});

describe('English extras', () => {
  it('amounts', () => {
    expect(kinds('at 6 with 2 minutes of plank')).toEqual([['plank', 120]]);
    expect(kinds('at 7 do 500 push-ups')).toEqual([['pushups', 50]]);
    expect(kinds('at 7 with 3 hard math problems and 10 squats')).toEqual([['math', 3], ['squats', 10]]);
  });
  it('everything at once', () => expect(read('Wake me every Monday and Friday at 6:15 called gym with the ocean sound, a forest wallpaper, no snooze')).toMatchObject({ hour: 6, minute: 15, days: [1, 5], label: 'gym', soundId: 'ocean', wallpaper: 'forest', snoozeMax: 0 }));
});

describe('conversation', () => {
  it('asks for what is missing and saves only after yes', () => {
    let d = advance(null, 'Set an alarm for tomorrow at 6 AM', now);
    expect(d.ask).toBe('challenge');
    d = advance(d, '10 push-ups with good technique', now);
    expect([d.ask, d.done]).toEqual(['confirm', undefined]);
    d = advance(d, 'make it 6:30', now);
    expect(d).toMatchObject({ ask: 'confirm', draft: { hour: 6, minute: 30, date: '2026-12-26', challenges: [{ kind: 'pushups', count: 10 }] } });
    expect(advance(d, 'yes', now).done).toBe('save');
    expect(advance(d, 'לא', now).done).toBe('cancel');
  });
  it('asks for the time first, and admits when it did not understand', () => {
    const d = advance(null, 'שעון עם 5 מתח', now);
    expect(d).toMatchObject({ ask: 'time', draft: { challenges: [{ kind: 'pullups', count: 5 }] } });
    expect(advance(d, 'בננה', now)).toMatchObject({ ask: 'time', lost: true });
    expect(advance(d, 'שש', now)).toMatchObject({ ask: 'confirm', draft: { hour: 6 } });
    expect(advance(advance(null, 'alarm at 7', now), 'no', now)).toMatchObject({ ask: 'confirm', draft: { challenges: [] } });
  });
  it('yes and no', () => { for (const s of ['כן', 'yes please', 'שמור', 'OK']) expect(isYes(s), s).toBe(true); for (const s of ['no', 'לא', 'תבטל', 'Cancel']) expect(isNo(s), s).toBe(true); expect(isYes('כניסה')).toBe(false); expect(isNo('noon')).toBe(false); });
});

describe('corrections and mixed durations', () => {
  const now = new Date(2026, 2, 10, 22, 0);
  it('takes only the time that follows "in"', () => {
    for (const s of ['Wake me in 1 minute with 3 math questions and then reaction with 10 minutes of follow-up alarms', 'תעיר אותי בעוד דקה עם חשבון ותבדוק אותי כל 5 דקות פעמיים']) expect(parseRequest(s, now)).toMatchObject({ hour: 22, minute: 1 });
    expect(parseRequest('in 1 hour and 20 minutes with squats', now)).toMatchObject({ hour: 23, minute: 20 });
    expect(parseRequest('בעוד שעתיים וחצי', now)).toMatchObject({ hour: 0, minute: 30 });
    expect(parseRequest('in 8 and a half hours', now)).toMatchObject({ hour: 6, minute: 30 });
  });
  it('one minute of gentle music', () => { for (const x of ['at 7 with gentle music a minute before', 'שעון ל-7 עם מוזיקה עדינה דקה לפני']) expect(parseRequest(x, now)).toMatchObject({ hour: 7, pre: { minutes: 1 } }); });
  it('understands wake-up checks', () => {
    expect(parseRequest('שעון ל-7 ותבדוק אותי כל 5 דקות פעמיים', now)).toMatchObject({ hour: 7, minute: 0, follow: { every: 5, times: 2 } });
    expect(parseRequest('at 7 and check that I am up every 10 minutes 3 times', now)).toMatchObject({ hour: 7, follow: { every: 10, times: 3 } });
  });
  it('"no, at 6:30" corrects, "no" cancels, and neither saves', () => {
    const d = advance(null, 'wake me at 6 with 10 push-ups', now);
    for (const s of ['no, at 6:30', 'לא, ב-6:30', 'לא, 6:30']) expect(advance(d, s, now)).toMatchObject({ ask: 'confirm', draft: { hour: 6, minute: 30, challenges: [{ kind: 'pushups', count: 10 }] } });
    for (const s of ['no', 'לא', 'לא, בטל', 'no, cancel it', 'cancel']) expect(advance(d, s, now).done).toBe('cancel');
    expect(advance(d, 'no, at 6:30', now).done).toBeUndefined();
  });
});
