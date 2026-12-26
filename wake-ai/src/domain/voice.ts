import { clampCount, DEFAULT_COUNT } from './challenges';
import { digits } from './numbers';
import { DEFAULT_PRE } from './options';
import { isoDate } from './schedule';
import { SOUND_IDS, type SoundId } from './sounds';
import type { ChallengeConfig, ChallengeKind, Difficulty, PreAlarm } from './types';

/** The structured alarm a sentence is turned into. Undefined means "not said", so the dialog knows what to ask. */
export interface AlarmDraft {
  hour?: number; minute?: number;
  days?: number[];
  date?: string | null;
  label?: string;
  challenges?: ChallengeConfig[];
  soundId?: SoundId;
  wallpaper?: string;
  pre?: PreAlarm | null;
  follow?: { every: number; times: number } | null;
  snoozeMax?: number;
  /** Apps to block from the alarm until this time. */
  block?: { apps: string[]; untilHour: number; untilMinute: number };
}

const WORD = '(?![א-ת])';

const KIND_WORDS: [ChallengeKind, string, string][] = [
  ['pushups', 'push[- ]?ups?', 'שכיב(?:ות|ת)(?: ה?סמיכ(?:ה|ות))?|פוש[- ]?אפ'],
  ['pullups', 'pull[- ]?ups?|chin[- ]?ups?', `(?:עליות |תרגילי )?מתח${WORD}`],
  ['situps', 'sit[- ]?ups?|crunch(?:es)?', 'כפיפות (?:ה)?בטן|כפיפת בטן|בטן'],
  ['squats', 'squats?', 'סקוו?א?ט(?:ים)?|כפיפות ברכי(?:י)?ם|סקוואטים'],
  ['jacks', 'jumping jacks?|star jumps?', "קפיצות (?:פיסוק|כוכב)|ג'?אמפינג ג'?ק(?:ס)?"],
  ['plank', 'planks?', 'פלאנק|פלנק'],
  ['steps', 'steps|walk(?:ing)?', `צעדים|הליכה${WORD}`],
  ['photo', '(?:take a |a )?(?:photo|picture)', 'צילום|לצלם|תמונה'],
  ['qr', '\\bqr\\b(?: code)?|bar ?code', 'ברקוד|קיו ?אר|QR'],
  ['shake', 'shak(?:e|es|ing)', 'ניעור(?:ים)?|לנער|ינער'],
  ['operator', 'missing (?:operator|sign)', 'סימן חסר|פעולה חסרה|אופרטור'],
  ['series', 'number (?:series|sequence)', 'סדר(?:ת|ות) מספרים'],
  ['stroop', 'colou?r (?:game|test|recognition|challenge)', 'משחק צבעים|זיהוי צבעים|אתגר צבעים'],
  ['math', 'math(?:s|ematics)?(?: (?:problems?|questions?|challenge))?|equations?|sums', '(?:תרגילי |שאלות |אתגר )?(?:חשבון|מתמטיקה|מתמטי)|משוואות'],
  ['memory', 'memory(?: (?:game|cards|challenge))?', '(?:משחק |אתגר )?זי?כרון'],
  ['logic', 'logic(?: questions?)?|riddles?', 'היגיון|הגיון|חידות|חידת'],
  ['typing', 'typing|type a sentence', 'הקלדה|להקליד'],
  ['slide', 'sliding puzzle|puzzle', 'פאזל'],
  ['reaction', 'reaction|reflex(?:es)?', 'תגובה|רפלקסים|מהירות תגובה'],
  ['head', 'head turns?', 'תנועות ראש|סיבובי ראש'],
  ['voice', '(?:say|voice|speak)(?: a)? (?:phrase|sentence|challenge)', 'משפט|אתגר קולי'],
];
const FILLER = '(?:good|full|clean|proper|valid|x|hard|easy|תרגילי|שאלות|תקינות|טובות|מלאות|קשים|קלים|של)?';
const UNIT = '(?:(seconds?|sec|שניות|שניה)|(minutes?|min|דקות|דקה))?';

/** Finds every challenge in the order it was said, with its amount, and returns the rest of the sentence. */
export function parseChallenges(input: string): { found: ChallengeConfig[]; rest: string; none: boolean } {
  let rest = input;
  const none = /no (?:challenge|mission|task)|without (?:a |any )?(?:challenge|mission|task)|(?:בלי|ללא) (?:אתגר|משימה|תרגיל)/i.test(rest);
  if (none) return { found: [], rest, none };
  const hits: { at: number; config: ChallengeConfig }[] = [];
  const difficulty: Difficulty = /\bhard|difficult|tough|קש(?:ה|ים|ות)(?![א-ת])/i.test(input) ? 'hard' : /medium|בינוני/i.test(input) ? 'medium' : 'easy';
  for (const [kind, en, hebrew] of KIND_WORDS) {
    // Hebrew has no word boundary in JS, so a leading letter is allowed only if it is a prefix.
    const name = `(?:\\b(?:${en})\\b|(?<![א-ת])(?:ו|ב|ל|ה|מ|ש)*(?:${hebrew}))`;
    const re = new RegExp(`(?:(\\d{1,3})\\s*(?:-\\s*)?${UNIT}\\s*(?:of\\s+|של\\s+)?${FILLER}\\s*)?${name}(?:\\s*(?:for|of|,|-|x|במשך|למשך|של)?\\s*(\\d{1,3})\\s*(seconds?|sec|שניות|minutes?|min|דקות|דקה|times|reps|repetitions|פעמים|חזרות))?`, 'i');
    const m = re.exec(rest);
    if (!m) continue;
    const amount = m[1] ?? m[4], minutes = !!m[3] || /^min|^דק/i.test(m[5] ?? '');
    const count = amount ? clampCount(kind, Number(amount) * (kind === 'plank' && minutes ? 60 : 1)) : DEFAULT_COUNT[kind];
    hits.push({ at: m.index, config: { kind, difficulty, count } });
    rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
  }
  return { found: hits.sort((a, b) => a.at - b.at).slice(0, 5).map(h => h.config), rest, none };
}

/** A clock time. `loose` accepts a bare number, for when we have just asked "what time?". */
export function parseTime(input: string, loose = false): { hour: number; minute: number } | null {
  const s = digits(input);
  if (/\bmidnight\b/i.test(s) || /חצות(?! היום)/.test(s)) return { hour: 0, minute: 0 };
  if (/\bnoon\b/i.test(s)) return { hour: 12, minute: 0 };
  const half = /half past (\d{1,2})/i.exec(s), past = /quarter past (\d{1,2})/i.exec(s), to = /quarter to (\d{1,2})|רבע ל-?\s?(\d{1,2})/i.exec(s), few = /(\d{1,2}) (?:minutes )?to (\d{1,2})|(\d{1,2}) (?:דקות )?ל-?(\d{1,2})(?![\d:])/i.exec(s);
  let m: RegExpExecArray | null, hour: number, minute: number, mark: string | undefined;
  if (half) [hour, minute] = [Number(half[1]), 30];
  else if (past) [hour, minute] = [Number(past[1]), 15];
  else if (to) [hour, minute] = [Number(to[1] ?? to[2]) - 1, 45];
  else if (few && Number(few[1] ?? few[3]) >= 5 && Number(few[1] ?? few[3]) < 30 && /דקות|minutes| to /.test(few[0])) [hour, minute] = [Number(few[2] ?? few[4]) - 1, 60 - Number(few[1] ?? few[3])];
  else {
    m = /(?:^|[^\d])(\d{1,2})[:.](\d{2})(?!\d)\s*(a\.?m|p\.?m)?/i.exec(s)
      ?? /(?:^|[^\d])(\d{1,2}) ([0-5]\d)(?!\d)\s*(a\.?m|p\.?m)?/i.exec(s)
      ?? /(?:\bat\s+|\bset\s+|\bwake me(?: up)?\s+|\bfor\s+|\bto\s+|\buntil\s+|\baround\s+|בשעה\s+|השעה\s+|(?<![א-ת])ש?[בל]-?\s?|עד\s+|של\s+)(\d{1,2})()(?![\d:])\s*(a\.?m|p\.?m)?/i.exec(s)
      ?? /(?:^|[^\d])(\d{1,2})()\s*(a\.?m|p\.?m)/i.exec(s)
      ?? /(?:^|[^\d])(\d{1,2})()\s*(?=o'?clock|(?:וחצי|ורבע|בבוקר|בערב|בצהריים|אחרי הצהריים|לפנות בוקר|בלילה|in the (?:morning|evening|afternoon)|at night))/i.exec(s)
      ?? (loose ? /^\D*(\d{1,2})()\D*$/.exec(s) : null);
    if (!m) return null;
    hour = Number(m[1]);
    minute = m[2] ? Number(m[2]) : /וחצי/.test(s) ? 30 : /ורבע/.test(s) ? 15 : 0;
    mark = m[3]?.toLowerCase().replace('.', '');
  }
  if (hour < 0) hour += 24;
  const night = /at night|tonight|בלילה|הלילה/i.test(s);
  const pm = mark === 'pm' || (!mark && (/בערב|הערב|אחרי הצהריים|אחה״צ|evening|afternoon/i.test(s) || (/בצהריים/.test(s) && hour < 6) || (night && hour >= 7)));
  if (pm && hour < 12) hour += 12;
  else if (hour === 12 && (mark === 'am' || night)) hour = 0;
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** "in 8 hours", "בעוד חצי שעה". Minutes from now, or null. */
export function parseRelative(input: string): number | null {
  const s = digits(input);
  const lead = /(?:\bin|\bfor another|בעוד|עוד)\s+(.*)/i.exec(s)?.[1];
  if (!lead) return null;
  if (/^(?:half an hour|חצי שעה)/i.test(lead)) return 30;
  if (/^(?:a )?quarter of an hour|^רבע שעה/i.test(lead)) return 15;
  // Only what directly follows "in": later numbers belong to something else ("in 1 minute, then check every 5 minutes").
  const hours = /^(\d+(?:\.\d+)?)( and a half)?\s*(?:hours?|שעות)/i.exec(lead) ?? /^(?:an hour|שעה(?![א-ת])|שעתיים)/i.exec(lead), after = lead.slice(hours?.[0].length ?? 0);
  let total = hours ? (hours[1] ? Number(hours[1]) * 60 : hours[0] === 'שעתיים' ? 120 : 60) + (hours[2] ? 30 : 0) : 0;
  if (hours && /^\s*(?:and a half|וחצי)/i.test(after)) total += 30;
  else if (hours && /^\s*(?:and a quarter|ורבע)/i.test(after)) total += 15;
  const minutes = /^\s*,?\s*(?:and\s+|ו-?\s*)?(\d+)\s*(?:minutes?|mins?|דקות|דקה|דק׳)/i.exec(after);
  if (minutes) total += Number(minutes[1]);
  else if (!hours && /^(?:a minute|דקה)/i.test(lead)) total = 1;
  return total > 0 && total <= 24 * 60 ? Math.round(total) : null;
}

const NAMED_DAYS: [RegExp, number][] = [
  [/\bsundays?\b|יום ראשון|בראשון|ימי ראשון/i, 0], [/\bmondays?\b|יום שני|בשני(?![א-ת])|ימי שני/i, 1], [/\btuesdays?\b|יום שלישי|בשלישי|ימי שלישי/i, 2], [/\bwednesdays?\b|יום רביעי|ברביעי|ימי רביעי/i, 3],
  [/\bthursdays?\b|יום חמישי|בחמישי|ימי חמישי/i, 4], [/\bfridays?\b|יום שי?שי|בשי?שי|ימי שי?שי/i, 5], [/\bsaturdays?\b|(?<!מוצאי )שבת/i, 6],
];
const DAY_ORDER = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'], DAY_ORDER_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Which days, or which single date. Null if nothing was said about it. */
export function parseWhen(s: string, now: Date): { days: number[]; date: string | null } | null {
  const plus = (n: number) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  if (/every ?day|\bdaily\b|each day|כל יום(?! [א-ת]*(?:חול|ראשון|שני|שלישי|רביעי|חמישי|שי?שי|שבת))|יום יום|מדי יום|כל בוקר|every morning/i.test(s)) return { days: [0, 1, 2, 3, 4, 5, 6], date: null };
  const range = new RegExp(`(${DAY_ORDER.join('|')}) (?:עד|ל-?) ?(?:יום )?(${DAY_ORDER.join('|')})`).exec(s) ?? new RegExp(`(${DAY_ORDER_EN.join('|')})s? (?:to|through|until|-) (${DAY_ORDER_EN.join('|')})`, 'i').exec(s);
  if (range) {
    const at = (w: string) => Math.max(DAY_ORDER.indexOf(w), DAY_ORDER_EN.indexOf(w.toLowerCase()));
    const a = at(range[1] as string), b = at(range[2] as string), days: number[] = [];
    for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
    return { days: days.sort(), date: null };
  }
  if (/א.?\s?[-–]\s?ה(?![א-ת])|ימי (?:ה)?חול|כל יום חול|ימות השבוע/.test(s)) return { days: [0, 1, 2, 3, 4], date: null }; // the Israeli working week
  if (/\bweekdays?\b|working days?|work days?/i.test(s)) return { days: [1, 2, 3, 4, 5], date: null };
  if (/\bweekends?\b|סופ(?:י|"|״)? ?ש|סוף (?:ה)?שבוע/i.test(s)) return { days: /[א-ת]/.test(s) ? [5, 6] : [0, 6], date: null };
  const days = NAMED_DAYS.filter(([re, d]) => re.test(s) || new RegExp(`(?<![א-ת])ו${DAY_ORDER[d]}(?![א-ת])`).test(s)).map(([, d]) => d);
  if (days.length) {
    const repeats = days.length > 1 || /every|each|days\b|כל |ימי |מדי/i.test(s);
    if (repeats) return { days: days.sort(), date: null };
    return { days: [], date: plus(((days[0] as number) - now.getDay() + 7) % 7 || 7) };
  }
  if (/day after tomorrow|מחרתיים/i.test(s)) return { days: [], date: plus(2) };
  if (/\btomorrow\b|מחר/i.test(s)) return { days: [], date: plus(1) };
  if (/\btoday\b|\btonight\b|היום(?! )|הערב|הלילה/i.test(s)) return { days: [], date: plus(0) };
  return null;
}

export const APP_WORDS: Record<string, RegExp> = {
  instagram: /instagram|אינסטגרם|אינסטה/i, tiktok: /tik ?tok|טיק ?טוק/i, youtube: /you ?tube|יוטיוב/i, facebook: /facebook|פייסבוק/i, whatsapp: /whats ?app|וואטסאפ|ווטסאפ|וואצאפ/i,
  twitter: /twitter|טוויטר|\bx\b(?= |$)/i, snapchat: /snap ?chat|סנאפצ|סנאפ/i, telegram: /telegram|טלגרם/i, reddit: /reddit|רדיט/i, netflix: /netflix|נטפליקס/i, discord: /discord|דיסקורד/i,
};
export const SOCIAL = ['instagram', 'tiktok', 'youtube', 'facebook', 'twitter', 'snapchat', 'reddit'];
const SOUND_WORDS: Record<SoundId, RegExp> = {
  aurora: /aurora|זריחה/i, horizon: /horizon|אופק/i, dawn: /\bdawn\b|שחר/i, bowl: /singing bowl|\bbowl\b|קערה|קערת/i, musicbox: /music box|תיבת נגינה/i, rain: /\brain\b|גשם/i, ocean: /ocean|\bsea\b|waves|ים(?![א-ת])|גלים/i, birds: /birds?|ציפורים/i, brook: /brook|stream|נחל/i,
  bells: /bells?\b|פעמונים/i, beacon: /beacon|מגדלור/i, siren: /siren|סירנה|אזעקה/i, buzzer: /buzzer|זמזם/i, pulse: /pulse|דופק/i, arcade: /arcade|ארקייד/i, neon: /neon|ניאון/i,
};

/** Reads one sentence. Only what was actually said is filled in. */
export function parseRequest(text: string, now: Date, opts: { looseTime?: boolean } = {}): AlarmDraft {
  let s = ` ${digits(text)} `;
  const out: AlarmDraft = {};
  const cut = (re: RegExp) => { const m = re.exec(s); if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };

  const block = cut(/(?:,\s*)?(?:\band\s+|ו)?(?:\bblock|\bdisable|ת?י?חסו?ם|חסימת?|לחסום)\s+(?:את\s+)?(.+?)\s+(?:until|till|עד)\s+(?:ל-?|השעה\s+|the\s+)?(\d{1,2}(?:[:.]\d{2})?(?:\s*(?:am|pm|a\.m\.?|p\.m\.?))?(?:\s*(?:וחצי|ורבע|בבוקר|בערב|בלילה|in the (?:morning|evening)))*)/i);
  if (block) {
    const until = parseTime(`at ${block[2]}`), named = Object.entries(APP_WORDS).filter(([, re]) => re.test(block[1] as string)).map(([k]) => k);
    const apps = named.length ? named : /social|רשתות|חברתי/i.test(block[1] as string) ? SOCIAL : [];
    if (until && apps.length) out.block = { apps, untilHour: until.hour, untilMinute: until.minute };
  }

  s = s.replace(/(?:\ba|1) minute (?:before|earlier)|דקה (?:1 |אחת )?לפני|1 דקה לפני/i, '1 minutes before');
  const pre = cut(/(?:pre-?\s?alarm|gentle (?:music|sound|wake[- ]?up)|soft music|פרה[- ]?אלארם|מוזיקה (?:עדינה|שקטה|רגועה)|השכמה (?:עדינה|הדרגתית)|התעוררות (?:עדינה|הדרגתית)|צליל עדין)[^\d]{0,24}(\d{1,2})\s*(?:-\s*)?(?:minutes?|min|דקות|דק׳)(?:\s*(?:before|earlier|לפני))?/i)
    ?? cut(/(\d{1,2})\s*(?:-\s*)?(?:minutes?|min|דקות|דק׳)\s*(?:of\s+|של\s+)?(?:pre-?\s?alarm|gentle (?:music|sound)|מוזיקה (?:עדינה|שקטה))/i)
    ?? cut(/pre-?\s?alarm|פרה[- ]?אלארם|השכמה (?:עדינה|הדרגתית)|gentle (?:music|wake[- ]?up)|מוזיקה (?:עדינה|שקטה)/i);
  if (pre) out.pre = { ...DEFAULT_PRE, minutes: Math.max(1, Math.min(60, Number(pre[1] ?? DEFAULT_PRE.minutes))) };

  const F = "follow[- ]?ups?(?: alarms?)?|back[- ]?up alarms?|(?:שעוני|צלצולי|התראות) המשך|שעון המשך";
  const timesEvery = cut(new RegExp(`(\\d{1,2})\\s*(?:${F})\\s*(?:,)?\\s*(?:every|each|כל)\\s*(\\d{1,2})\\s*(?:minutes?|min|דקות)`, 'i'));
  if (timesEvery) out.follow = { times: Math.min(5, Number(timesEvery[1])), every: Math.max(1, Math.min(30, Number(timesEvery[2]))) };
  else {
    // "5 minutes of follow-up alarms": one more ring, five minutes after getting up.
    const after = cut(new RegExp(`(\\d{1,2})\\s*(?:-\\s*)?(?:minutes?|min|דקות)\\s*(?:of\\s+|של\\s+)?(?:${F})`, 'i')) ?? cut(new RegExp(`(?:${F})[^\\d]{0,16}(\\d{1,2})\\s*(?:minutes?|min|דקות)(?:\\s*(?:later|after|אחרי))?`, 'i')) ?? cut(new RegExp(F, 'i'));
    if (after) out.follow = { every: Math.max(1, Math.min(30, Number(after[1] ?? 5))), times: 1 };
  }
  const check = cut(/(?:,\s*)?(?:and\s+|ו)?(?:check (?:on me|(?:that |if )?i(?:'m| am) (?:up|awake))|ת?בדוק (?:אותי|ש?אני ערה?|אם אני ערה?)|לבדוק ש?אני ערה?)[^\d]{0,8}(\d{1,2})\s*(?:minutes?|min|דקות)(?:\s*,?\s*(?:(twice|פעמיים)|(\d)\s*(?:times|פעמים)))?/i);
  if (check) out.follow = { every: Math.max(1, Math.min(30, Number(check[1]))), times: check[2] ? 2 : Math.max(1, Math.min(5, Number(check[3] ?? 1))) };
  if (cut(/no snooz(?:e|ing)|without snooze|(?:בלי|ללא) נודניק/i)) out.snoozeMax = 0;

  const label = cut(/(?:\b(?:called|named|labell?ed)|(?:בשם|שנקרא))\s+["“״]?([^,."”״]{1,40}?)["”״]?(?=\s*(?:,|\.|$| at | for | with | every | tomorrow| ב-?\d| עם | כל | מחר))/i);
  if (label) out.label = (label[1] as string).trim();
  const sound = cut(/(?:with |using )?(?:the )?([a-z]+(?: [a-z]+)?) sound\b|\bsound (?:of )?(?:the )?([a-z]+(?: [a-z]+)?)|(?:עם |ב)?צליל(?: של)?\s+([א-ת]+(?: [א-ת]+)?)/i);
  if (sound) out.soundId = SOUND_IDS.find(id => SOUND_WORDS[id].test(sound[0]));
  if (!out.soundId) delete out.soundId;
  const paper = cut(/(?:with )?(?:the |a )?([a-z]+) (?:wallpaper|background)|(?:עם )?(?:טפט|רקע)(?: של)?\s+([א-ת]+)/i);
  if (paper) { const id = WALLPAPER_WORDS.find(([re]) => re.test(paper[0]))?.[1]; if (id) out.wallpaper = id; }

  const relative = parseRelative(s);
  const ch = parseChallenges(relative === null ? s : s.replace(/(?:\bin|בעוד)\s+[\d.]+\s*(?:hours?|minutes?|שעות|דקות|דקה)/i, ' '));
  if (ch.none) out.challenges = [];
  else if (ch.found.length) out.challenges = ch.found;

  if (relative !== null) {
    const at = new Date(Math.ceil((now.getTime() + relative * 60_000) / 60_000) * 60_000);
    return { ...out, hour: at.getHours(), minute: at.getMinutes(), days: [], date: isoDate(at) };
  }
  const when = parseWhen(ch.rest, now), time = parseTime(ch.rest, opts.looseTime);
  if (when) { out.days = when.days; out.date = when.date; }
  if (time) { out.hour = time.hour; out.minute = time.minute; }
  return out;
}
export const WALLPAPER_WORDS: [RegExp, string][] = [
  [/nebula|space|חלל|ערפילית/i, 'nebula'], [/sunrise|dawn|זריחה|שחר/i, 'sunrise'], [/ocean|sea|אוקיינוס|ים(?![א-ת])/i, 'ocean'], [/mountains?|הרים/i, 'mountains'], [/forest|יער/i, 'forest'], [/aurora|זוהר/i, 'northern'],
  [/desert|dunes|מדבר|דיונות/i, 'dunes'], [/city|עיר/i, 'city'], [/rain|גשם/i, 'rain'], [/stars|כוכבים/i, 'stars'], [/moon|ירח/i, 'moon'], [/snow|שלג/i, 'snow'], [/waves|גלים/i, 'waves'],
];

export const isYes = (s: string) => /^\W*(?:yes|yeah|yep|sure|ok(?:ay)?|confirm|save(?: it)?|do it|correct|right|perfect|sounds good|כן|בטח|אישור|מאשרת?|לאשר|שמור|תשמור|שמרי?|לשמור|נכון|סבבה|אוקיי?|מעולה|יאללה)(?![\p{L}])/iu.test(s.trim());
export const isNo = (s: string) => /^\W*(?:no(?! challenge| mission| snooze)|cancel|stop|never ?mind|forget it|לא(?! רוצה אתגר)|בטל|ביטול|תבטל|עזוב|עזבי)(?![\p{L}])/iu.test(s.trim());

export type Ask = 'time' | 'challenge' | 'confirm';
export interface Dialog { draft: AlarmDraft; ask: Ask; done?: 'save' | 'cancel'; /** The last sentence added nothing we could use. */ lost?: boolean }

/** What is still missing. Nothing is ever saved before 'confirm' has been answered with yes. */
export const missing = (d: AlarmDraft): Ask => (d.hour === undefined ? 'time' : d.challenges === undefined ? 'challenge' : 'confirm');

export function advance(state: Dialog | null, text: string, now: Date): Dialog {
  if (state) {
    if (state.ask === 'confirm' && isYes(text)) return { ...state, done: 'save' };
    if (isNo(text)) {
      if (state.ask === 'challenge') return next({ ...state.draft, challenges: [] });
      // "No, at 6:30" corrects; a plain "no" or "cancel" ends it.
      const fix = /^\W*(?:no|לא)[\s,.]+(.+)/iu.exec(text)?.[1], change = fix && !isNo(fix) ? parseRequest(fix, now, { looseTime: true }) : {};
      return Object.keys(change).length ? next({ ...state.draft, ...change }) : { ...state, done: 'cancel' };
    }
  }
  const said = parseRequest(text, now, { looseTime: state?.ask === 'time' });
  if (state?.ask === 'challenge' && !said.challenges && /none|nothing|just (?:the )?alarm|כלום|שום דבר|רק שעון/i.test(text)) said.challenges = [];
  if (!Object.keys(said).length) return { draft: state?.draft ?? {}, ask: state?.ask ?? 'time', lost: true };
  const draft = { ...state?.draft, ...said };
  // "at 7 instead" keeps the day; a new day keeps the time.
  return next(draft);
}
const next = (draft: AlarmDraft): Dialog => ({ draft, ask: missing(draft) });
