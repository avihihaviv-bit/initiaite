import type { Rng } from './math';
import { shuffle } from './memory';
import type { Difficulty } from './types';

export interface LogicQuestion { prompt: string; options: string[]; answer: number }
type Q = [prompt: string, right: string, ...wrong: string[]];
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)] as T;

const FIXED: Record<'en' | 'he', Record<Difficulty, Q[]>> = {
  en: {
    easy: [
      ['Which one does not belong?', 'Carrot', 'Apple', 'Banana', 'Pear'], ['Which one does not belong?', 'Chair', 'Dog', 'Cat', 'Horse'], ['Hot is to cold as day is to…', 'Night', 'Sun', 'Morning', 'Light'], ['A bird is to a nest as a person is to a…', 'Home', 'Car', 'Tree', 'Shoe'],
      ['What comes next: Monday, Wednesday, Friday…', 'Sunday', 'Saturday', 'Tuesday', 'Thursday'],
    ],
    medium: [
      ['Yesterday was Thursday. What day is the day after tomorrow?', 'Sunday', 'Saturday', 'Monday', 'Friday'], ['All roses are flowers. This is a rose. So it is…', 'A flower', 'A tree', 'Red', 'We cannot know'], ['A father is 30 years older than his son. The son is 12. How old will the father be in 5 years?', '47', '42', '45', '52'],
      ['You pass the runner in second place. What place are you in?', 'Second', 'First', 'Third', 'Last'],
    ],
    hard: [
      ['A clock shows 3:15. What is the angle between the hands?', '7.5°', '0°', '15°', '30°'], ['Five machines make five parts in five minutes. How long do 100 machines need for 100 parts?', '5 minutes', '100 minutes', '20 minutes', '1 minute'],
      ['A bat and a ball cost 11 together. The bat costs 10 more than the ball. How much is the ball?', '0.5', '1', '1.5', '2'], ['Some birds are blue. Everything blue is loud. So…', 'Some birds are loud', 'All birds are loud', 'No bird is loud', 'All loud things are birds'],
    ],
  },
  he: {
    easy: [
      ['מה יוצא דופן?', 'גזר', 'תפוח', 'בננה', 'אגס'], ['מה יוצא דופן?', 'כיסא', 'כלב', 'חתול', 'סוס'], ['חם הוא ההפך מקר, ויום הוא ההפך מ…', 'לילה', 'שמש', 'בוקר', 'אור'], ['לציפור יש קן, ולאדם יש…', 'בית', 'מכונית', 'עץ', 'נעל'],
      ['מה ממשיך: שני, רביעי, שישי…', 'ראשון', 'שבת', 'שלישי', 'חמישי'],
    ],
    medium: [
      ['אתמול היה יום חמישי. איזה יום יהיה מחרתיים?', 'ראשון', 'שבת', 'שני', 'שישי'], ['כל הוורדים הם פרחים. זה ורד. לכן זה…', 'פרח', 'עץ', 'אדום', 'אי אפשר לדעת'], ['אב מבוגר מבנו ב־30 שנה. הבן בן 12. בן כמה יהיה האב בעוד 5 שנים?', '47', '42', '45', '52'],
      ['עקפת את הרץ שבמקום השני. באיזה מקום הגעת?', 'שני', 'ראשון', 'שלישי', 'אחרון'],
    ],
    hard: [
      ['השעון מראה 3:15. מה הזווית בין המחוגים?', '7.5°', '0°', '15°', '30°'], ['חמש מכונות מייצרות חמישה חלקים בחמש דקות. כמה זמן ייקח ל־100 מכונות לייצר 100 חלקים?', '5 דקות', '100 דקות', '20 דקות', 'דקה אחת'],
      ['מחבט וכדור עולים יחד 11. המחבט יקר מהכדור ב־10. כמה עולה הכדור?', '0.5', '1', '1.5', '2'], ['יש ציפורים כחולות. כל דבר כחול הוא רועש. לכן…', 'יש ציפורים רועשות', 'כל הציפורים רועשות', 'אף ציפור לא רועשת', 'כל דבר רועש הוא ציפור'],
    ],
  },
};
const NAMES = { en: ['Dana', 'Noam', 'Gal', 'Tal', 'Shir'], he: ['דנה', 'נועם', 'גל', 'טל', 'שיר'] };

/** Half from a fixed set, half generated, so it does not become a memory test. */
export function logicQuestion(d: Difficulty, lang: 'en' | 'he', r: Rng = Math.random): LogicQuestion {
  let q: Q;
  if (r() < 0.45) q = pick(r, FIXED[lang][d]);
  else {
    // Order puzzle: everyone is placed, clues are given out of order.
    const who = shuffle(NAMES[lang], r).slice(0, { easy: 3, medium: 4, hard: 5 }[d]);
    const clues = shuffle(who.slice(1).map((n, i) => (lang === 'he' ? `${who[i]} לפני ${n} בתור.` : `${who[i]} is ahead of ${n} in the queue.`)), r).join(' ');
    const first = r() < 0.5, right = (first ? who[0] : who[who.length - 1]) as string;
    q = [`${clues} ${lang === 'he' ? (first ? 'מי ראשון בתור?' : 'מי אחרון בתור?') : first ? 'Who is first?' : 'Who is last?'}`, right, ...who.filter(n => n !== right)];
  }
  const options = shuffle(q.slice(1), r);
  return { prompt: q[0], options, answer: options.indexOf(q[1]) };
}
