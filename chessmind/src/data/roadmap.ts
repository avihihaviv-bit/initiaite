/**
 * 90-day stage roadmap. Stages are defined by skills to master, not by dates: rating gains vary a lot
 * between people, so no stage promises a rating by a given day. The rating range is a rough guide of
 * where players who have these skills usually play.
 */
export interface Stage { id: string; range: [number, number]; title: string; weeks: string; focus: string[]; exit: string[]; links: { label: string; to: string }[] }

export const ROADMAP: Stage[] = [
  { id: 's1', range: [300, 500], title: 'לא לתת כלים בחינם', weeks: 'בערך שבועות 1–2', focus: ['לפני כל מהלך: מה היריב מאיים?', 'לקחת כלים שהיריב משאיר תלויים', 'מט במהלך אחד', 'מט עם מלכה'],
    exit: ['80%+ בחידות "כלי תלוי"', 'מט עם מלכה מול Stockfish', 'משחק נגד בוט 400 בלי לאבד כלי בחינם'], links: [{ label: 'חשוב כמו מאסטר', to: '/think' }, { label: 'סיומים: מט עם מלכה', to: '/endgames' }] },
  { id: 's2', range: [500, 700], title: 'טקטיקות בסיס', weeks: 'בערך שבועות 3–4', focus: ['מזלג, נעיצה, שיפוד', 'מט בשורה האחרונה', 'ספירת תוקפים ומגינים', 'פתיחה: פיתוח והצרחה'],
    exit: ['70%+ בחידות מזלג ונעיצה', 'ניצחון על בוט 600', 'מט עם צריח מול Stockfish'], links: [{ label: 'שיעורים מונפשים', to: '/concepts' }, { label: 'האיטלקית', to: '/openings/italian' }] },
  { id: 's3', range: [700, 900], title: 'חישוב של 2 מהלכים', weeks: 'בערך שבועות 5–7', focus: ['מט ב־2', 'התקפת גילוי ושח כפול', 'חישוב תשובת היריב', 'אופוזיציה ומלך ורגלי'],
    exit: ['חישוב וריאציה של 3 מהלךים נכון ברוב הפעמים', 'הכתרה בסיום מלך ורגלי', 'ניצחון על בוט 800'], links: [{ label: 'חישוב וריאציות', to: '/think?mode=calc' }, { label: 'קורס הסיומים', to: '/endgames' }] },
  { id: 's4', range: [900, 1100], title: 'תוכנית במשחק', weeks: 'בערך שבועות 8–10', focus: ['הסרת מגן, הסטה, משיכה', 'רפרטואר פתיחות קבוע לשני הצבעים', 'ניתוח כל משחק שלכם', 'סיומי צריחים בסיסיים'],
    exit: ['ניצחון על בוט 1000', 'פחות מטעות גסה אחת למשחק בממוצע (לפי הניתוח)', 'לוסנה מול Stockfish'], links: [{ label: 'קורס הפתיחות', to: '/openings' }, { label: 'משחק + ניתוח', to: '/play' }] },
  { id: 's5', range: [1100, 1300], title: 'עמדה ומבנה רגלים', weeks: 'בערך שבועות 11–12', focus: ['כלים טובים מול כלים רעים', 'קווים פתוחים לצריחים', 'החלפות נכונות כשמובילים', 'טקטיקות של 3 מהלכים'],
    exit: ['ניצחון על בוט 1200', 'דיוק משחק 75%+ לפי הניתוח'], links: [{ label: 'קורסים', to: '/academy' }] },
  { id: 's6', range: [1300, 1500], title: 'עקביות', weeks: 'אחרי 90 יום — ממשיכים', focus: ['פחות טעויות גסות, יותר לחץ', 'שיפור הפתיחות לעומק', 'משחקים איטיים אמיתיים מול בני אדם'],
    exit: ['תוצאות טובות מול בוט 1500 (Stockfish עם מגביל Elo)'], links: [{ label: 'בוט 1500', to: '/play?level=a1500' }] },
];

/** Stage from the user's real (self-reported) rating; null if they did not enter one. */
export const stageFor = (rating?: number) => (rating ? ROADMAP.find((s) => rating < s.range[1]) ?? ROADMAP[ROADMAP.length - 1] : null);
