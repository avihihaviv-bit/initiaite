import type { Challenge } from '../lib/training';

/**
 * Endgame course. Every drill is played against Stockfish at full defensive strength; success is judged
 * by checkmate or by the engine's evaluation at the end. All starting positions were checked with
 * Stockfish (depth 24) to be wins for the attacking side.
 */
export interface EndgameUnit { id: string; title: string; level: 'בסיס' | 'בינוני' | 'מתקדם'; why: string; concept?: string; drill: Challenge }

export const ENDGAME_UNITS: EndgameUnit[] = [
  { id: 'kq-mate', title: 'מט עם מלכה', level: 'בסיס', concept: 'basic-mates', why: 'המט הבסיסי שכל שחקן חייב לדעת: אחרי כל הכתרה תצטרכו אותו.',
    drill: { kind: 'mate', title: 'מט עם מלך ומלכה', goal: 'תנו מט תוך 15 מהלכים. הבוט מגן בכל הכוח.', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', bot: 'a1500', maxMoves: 15, tips: ['המלכה בקפיצת פרש מהמלך השחור — מצמצמת לו את הקופסה.', 'כשהמלך השחור בקצה — הביאו את המלך שלכם.', 'זהירות מפט! תמיד השאירו לו מהלך עד המט.'] } },
  { id: 'kr-mate', title: 'מט עם צריח', level: 'בסיס', concept: 'basic-mates', why: 'צריח ומלך מנצחים תמיד — אבל רק אם יודעים את שיטת "הקופסה".',
    drill: { kind: 'mate', title: 'מט עם מלך וצריח', goal: 'תנו מט תוך 25 מהלכים.', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', bot: 'a1500', maxMoves: 25, tips: ['הצריח חותך שורה או טור — המלך השחור לא יכול לחצות.', 'קרבו את המלך שלכם עד אופוזיציה מול המלך השחור.', 'כשהמלכים מול מול — שח עם הצריח דוחף אותו אחורה.'] } },
  { id: 'kp-opposition', title: 'מלך ורגלי: אופוזיציה', level: 'בסיס', concept: 'opposition', why: 'רוב הסיומים ברמות 300–1200 מגיעים למלך ורגלי. מי שמחזיק באופוזיציה — מנצח.',
    drill: { kind: 'convert', title: 'הכתירו את הרגלי', goal: 'הובילו את הרגלי להכתרה (סיום עם יתרון של מלכה לפחות) תוך 20 מהלכים.', fen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1', bot: 'a1500', maxMoves: 20, threshold: 800, tips: ['המלך הולך לפני הרגלי, לא מאחוריו.', 'קחו את האופוזיציה: מלכים מול מול, משבצת אחת ביניהם, והתור אצל היריב.', 'אל תדחפו את הרגלי מוקדם מדי.'] } },
  { id: 'kp-sixth', title: 'מלך בשורה השישית', level: 'בסיס', concept: 'promotion', why: 'כלל זהב: מלך שהגיע לפני הרגלי בשורה השישית — מנצח תמיד (חוץ מרגלי צריח).',
    drill: { kind: 'convert', title: 'סיימו את העבודה', goal: 'הכתירו תוך 15 מהלכים.', fen: '3k4/8/3K4/8/3P4/8/8/8 w - - 0 1', bot: 'a1500', maxMoves: 15, threshold: 800, tips: ['כשהמלך השחור מולכם — דחפו את הרגלי.', 'צעד צידה עם המלך כדי לפנות דרך לרגלי.'] } },
  { id: 'square', title: 'חוק הריבוע', level: 'בסיס', concept: 'square-rule', why: 'לחשב בלי לחשב: האם המלך תופס את הרגלי? צריך רק לצייר ריבוע.',
    drill: { kind: 'convert', title: 'מרוץ רגלים', goal: 'רגלי מול מלך: הכתירו לפני שהמלך השחור תופס — 10 מהלכים.', fen: '8/8/8/8/P7/8/6k1/K7 w - - 0 1', bot: 'a1500', maxMoves: 10, threshold: 800, tips: ['ציירו ריבוע מהרגלי עד שורת ההכתרה: המלך השחור מחוץ לריבוע?', 'פשוט רוצו!'] } },
  { id: 'two-bishops', title: 'מט עם שני רצים', level: 'בינוני', why: 'שני הרצים יחד שולטים בשני הצבעים — דוחפים את המלך לפינה.',
    drill: { kind: 'mate', title: 'מט עם שני רצים', goal: 'תנו מט תוך 30 מהלכים.', fen: '8/8/3k4/8/8/8/8/2B1KB2 w - - 0 1', bot: 'a1500', maxMoves: 30, tips: ['הרצים זה לצד זה יוצרים "קיר" אלכסוני.', 'המלך שלכם חייב לעזור — הוא לוקח משבצות שהרצים לא.', 'המט עצמו קורה בפינה.'] } },
  { id: 'lucena', title: 'צריחים: עמדת לוסנה', level: 'בינוני', concept: 'lucena', why: 'עמדת הניצחון החשובה ביותר בסיומי צריחים — "בונים גשר" כדי להסתתר משחים.',
    drill: { kind: 'convert', title: 'בנו גשר', goal: 'הכתירו תוך 15 מהלכים (סיום עם יתרון של מלכה לפחות).', fen: '1K6/1P2k3/8/8/8/8/2r5/3R4 w - - 0 1', bot: 'a1500', maxMoves: 15, threshold: 800, tips: ['קודם שח כדי לדחוק את המלך השחור (Re1+).', 'הצריח לשורה הרביעית — הוא יחסום את השחים.', 'אז המלך יוצא, ובשח הבא הצריח "בונה גשר".'] } },
  { id: 'bn-mate', title: 'מט עם רץ ופרש', level: 'מתקדם', why: 'הקשה מכולם (עד 33 מהלכים עם משחק מושלם). לא חובה לרמה שלכם — זה אתגר לשחקנים מתקדמים.',
    drill: { kind: 'mate', title: 'מט עם רץ ופרש', goal: 'תנו מט תוך 50 מהלכים — בפינה בצבע של הרץ.', fen: '8/8/8/3k4/8/8/8/1N2KB2 w - - 0 1', bot: 'a1500', maxMoves: 50, tips: ['המט אפשרי רק בפינה שבצבע של הרץ (כאן: רץ לבן → a8 או h1).', 'דחפו את המלך לקצה, ואז "הוו" (W) של הפרש מעביר אותו לפינה הנכונה.'] } },
];

