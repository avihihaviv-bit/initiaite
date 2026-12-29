// Ten more openings, each written once with English data and its Hebrew course.
// Moves are standard theory; every sequence is checked for legality by content.test.ts and the
// main lines are checked for soundness with Stockfish by scripts/check-openings.mjs.
import type { Opening } from './openings';
import type { OpeningHe } from './openings-he';

type Extra = Opening & { he: OpeningHe };

export const OPENINGS_EXTRA_FULL: Extra[] = [
  {
    id: 'vienna', name: 'Vienna Game', eco: 'C25–C29', side: 'w', family: 'Open games', level: 'Beginner',
    summary: 'White plays 2.Nc3 before Nf3, keeping the f-pawn free for an early f4 strike.',
    main: {
      moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3', 'Be7', 'd4', 'O-O', 'Bd3', 'f5'],
      notes: { 2: 'The knight supports a later f4 and controls d5.', 4: 'The Vienna Gambit: attack e5 with the f-pawn.', 5: 'The best answer: strike back in the centre.', 6: 'White gains space on the kingside.', 10: 'A big centre with d4 and e5.', 13: 'Black supports the strong knight on e4.' },
    },
    variations: [
      { name: 'Quiet line with Bc4', moves: ['e4', 'e5', 'Nc3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5', 'f4', 'd6', 'Nf3'], idea: 'White develops like the Italian but keeps f4 in reserve.' },
    ],
    traps: [
      { name: 'Queen trap on f7', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4', 'Qh5', 'Nf6', 'Qxf7#'], idea: 'After 3...Nxe4 4.Qh5 the knight must go back to d6. 4...Nf6?? allows mate on f7.' },
    ],
    ideas: ['Early f4 to open the f-file.', 'Kingside space with the pawn on e5.'],
    mistakes: ['Playing f4 when Black can answer ...Bc5 and the g1–a7 diagonal is open.'],
    plans: ['Castle short and use the open f-file.', 'Support the e5 pawn with d4 and Nf3.'],
    he: {
      name: 'הפתיחה הווינאית',
      summary: 'הלבן משחק Nc3 לפני Nf3, כדי שהרגלי של f יהיה חופשי לדחיפה מוקדמת ל־f4. פתיחה תוקפנית ופשוטה ללמידה.',
      why: ['מובילה למשחק התקפי מהר.', 'מעט תיאוריה ורעיונות ברורים: f4 ופתיחת טור f.', 'מכילה מלכודת מט קלאסית שכדאי להכיר.'],
      notes: { 2: 'הפרש תומך בדחיפה f4 ושולט ב־d5.', 4: 'הגמביט הווינאי: תוקפים את e5 עם רגלי f.', 5: 'התשובה הטובה ביותר: מכים בחזרה במרכז.', 6: 'הלבן תופס מרחב באגף המלך.', 10: 'מרכז גדול עם d4 ו־e5.', 13: 'השחור תומך בפרש החזק שלו ב־e4.' },
      variations: [{ name: 'הקו השקט עם Bc4', idea: 'הלבן מתפתח כמו באיטלקית, ושומר את f4 להמשך.' }],
      traps: [{ name: 'מלכודת המט ב־f7', idea: 'אחרי 3...Nxe4 4.Qh5 הפרש חייב לחזור ל־d6. אם 4...Nf6?? — Qxf7# מט מיד.' }],
      ideas: ['דחיפה מוקדמת f4 כדי לפתוח את טור f.', 'מרחב באגף המלך עם רגלי ב־e5.'],
      mistakes: ['לשחק f4 כשהשחור יכול לענות ...Bc5 והאלכסון g1–a7 פתוח למלך הלבן.', 'להוציא את המלכה ל־h5 בלי לבדוק שהיריב לא מגרש אותה עם טמפו.'],
      plans: ['להצריח קצר ולהשתמש בטור f הפתוח.', 'לתמוך ברגלי e5 עם d4 ו־Nf3.'],
    },
  },
  {
    id: 'kings-gambit', name: "King's Gambit", eco: 'C30–C39', side: 'w', family: 'Open games', level: 'Intermediate',
    summary: 'White offers the f-pawn on move two to open the f-file and build a big centre. Romantic and sharp.',
    main: {
      moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd5', 'exd5', 'Nf6', 'Bb5+', 'c6', 'dxc6', 'Nxc6', 'd4', 'Bd6', 'O-O'],
      notes: { 2: 'The gambit: White offers a pawn.', 3: 'Accepting the gambit.', 5: 'The modern defence: Black returns the pawn and develops.', 8: 'Developing with check.', 12: 'Two central pawns versus one.', 14: 'The king leaves the dangerous e1–h4 diagonal.' },
    },
    variations: [
      { name: 'Declined with 2...Bc5', moves: ['e4', 'e5', 'f4', 'Bc5', 'Nf3', 'd6', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'], idea: 'Black ignores the pawn and aims the bishop at g1, so White cannot castle easily.' },
    ],
    traps: [
      { name: 'Taking on e5 too early', moves: ['e4', 'e5', 'f4', 'Bc5', 'fxe5', 'Qh4+', 'g3', 'Qxe4+', 'Qe2', 'Qxh1'], idea: '3.fxe5?? Qh4+ and the queen wins the rook on h1 (4.Ke2 Qxe4 is mate).' },
    ],
    ideas: ['Open the f-file against f7.', 'Build a big centre with d4.'],
    mistakes: ['Forgetting the ...Qh4+ check on the weakened e1–h4 diagonal.'],
    plans: ['Quick development and castling, then pressure on f7.'],
    he: {
      name: 'גמביט המלך',
      summary: 'כבר במהלך השני הלבן מקריב את רגלי f כדי לפתוח את טור f ולבנות מרכז גדול. פתיחה רומנטית וחדה.',
      why: ['מלמדת את הערך של פיתוח מהיר מול חומר.', 'עמדות חדות שבהן טקטיקה מכריעה.', 'מלמדת להיזהר מהאלכסון e1–h4.'],
      notes: { 2: 'הגמביט: הלבן מציע רגלי.', 3: 'השחור מקבל את הגמביט.', 5: 'ההגנה המודרנית: השחור מחזיר את הרגלי ומתפתח.', 8: 'מתפתחים עם שח.', 12: 'שני רגלים במרכז מול אחד.', 14: 'המלך עוזב את האלכסון המסוכן e1–h4.' },
      variations: [{ name: 'דחיית הגמביט עם 2...Bc5', idea: 'השחור לא לוקח, ומכוון את הרץ אל g1 — קשה ללבן להצריח.' }],
      traps: [{ name: 'להכות ב־e5 מוקדם מדי', idea: '3.fxe5?? Qh4+ והמלכה זוכה בצריח ב־h1 (אם 4.Ke2 — Qxe4# מט).' }],
      ideas: ['לפתוח את טור f נגד f7.', 'לבנות מרכז גדול עם d4.'],
      mistakes: ['לשכוח את השח ...Qh4+ באלכסון e1–h4 שנחלש.', 'לרדוף אחרי הרגלי במקום להתפתח.'],
      plans: ['פיתוח מהיר והצרחה, ואז לחץ על f7.'],
    },
  },
  {
    id: 'four-knights', name: 'Four Knights Game', eco: 'C46–C49', side: 'w', family: 'Open games', level: 'Beginner',
    summary: 'Both sides develop their knights first. Calm, logical and perfect for learning development.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3', 'd6', 'Bg5'],
      notes: { 4: 'All four knights are out: "knights before bishops".', 6: 'The Spanish Four Knights: pressure on the e5 defender.', 8: 'Castle early.', 12: 'Pinning the f6 knight.' },
    },
    variations: [
      { name: 'Scotch Four Knights', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'exd4', 'Nxd4', 'Bb4', 'Nxc6', 'bxc6', 'Bd3', 'd5', 'exd5', 'cxd5', 'O-O', 'O-O', 'Bg5', 'c6'], idea: 'White opens the centre at once.' },
    ],
    traps: [
      { name: 'The fork trick', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bc4', 'Nxe4', 'Nxe4', 'd5', 'Bd3', 'dxe4', 'Bxe4', 'Bd6'], idea: '4...Nxe4! The knight sacrifice is only temporary: ...d5 forks bishop and knight and Black gets the piece back with a great centre.' },
    ],
    ideas: ['Develop knights, then bishops, then castle.', 'Symmetry: small details decide.'],
    mistakes: ['Playing Bc4 against ...Nxe4 without knowing the fork trick.'],
    plans: ['Pin with Bg5, then Nd5 to increase pressure.'],
    he: {
      name: 'פתיחת ארבעת הפרשים',
      summary: 'שני הצדדים מפתחים קודם את הפרשים. פתיחה רגועה והגיונית — מושלמת ללימוד פיתוח.',
      why: ['מלמדת את הכלל "פרשים לפני רצים".', 'כמעט בלי מלכודות מסוכנות ללבן.', 'מכילה את "טריק המזלג" — רעיון טקטי חשוב.'],
      notes: { 4: 'כל ארבעת הפרשים בחוץ: "פרשים לפני רצים".', 6: 'ארבעת הפרשים הספרדית: לחץ על המגן של e5.', 8: 'מצריחים מוקדם.', 12: 'נועצים את הפרש ב־f6.' },
      variations: [{ name: 'ארבעת הפרשים הסקוטית', idea: 'הלבן פותח את המרכז מיד עם d4.' }],
      traps: [{ name: 'טריק המזלג', idea: '4...Nxe4! הקרבת הפרש זמנית בלבד: ...d5 נותן מזלג על הרץ והפרש, והשחור מחזיר את הכלי עם מרכז מצוין.' }],
      ideas: ['קודם פרשים, אחר כך רצים, ואז הצרחה.', 'בעמדות סימטריות — פרטים קטנים מכריעים.'],
      mistakes: ['לשחק Bc4 בלי להכיר את טריק המזלג ...Nxe4.', 'להעתיק את מהלכי היריב בלי לבדוק איומים.'],
      plans: ['נעיצה עם Bg5, ואז Nd5 כדי להגביר את הלחץ.'],
    },
  },
  {
    id: 'colle', name: 'Colle System', eco: 'D04–D05', side: 'w', family: 'Closed games', level: 'Beginner',
    summary: 'A system for White: d4, Nf3, e3, Bd3, c3, Nbd2, castle — then break with e4.',
    main: {
      moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'O-O', 'O-O', 'dxc5', 'Bxc5', 'e4'],
      notes: { 4: 'Opens the way for the light-squared bishop.', 6: 'The Colle bishop aims at h7.', 8: 'A solid pawn triangle.', 10: 'The knight supports the e4 break.', 16: 'The Colle break: opening the centre toward Black\'s king.' },
    },
    variations: [
      { name: 'Colle–Zukertort', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'b3', 'Nc6', 'O-O', 'Bd6', 'Bb2', 'O-O', 'Nbd2'], idea: 'The second bishop goes to b2 and aims at the black king too.' },
    ],
    traps: [],
    ideas: ['Same setup against almost everything.', 'The e3–e4 break opens lines for the bishops.'],
    mistakes: ['Breaking with e4 before development is finished.'],
    plans: ['Prepare e4 with Re1 or Qc2, then attack on the kingside.'],
    he: {
      name: 'שיטת קולה',
      summary: 'מערכת ללבן: d4, Nf3, e3, Bd3, c3, Nbd2 והצרחה — ואז פריצה עם e4. קל ללמוד ומתאים למתחילים.',
      why: ['אותו מבנה כמעט נגד כל הגנה — מעט שינון.', 'מלמדת תוכנית ברורה: פיתוח ואז פריצה במרכז.', 'הרץ ב־d3 מכוון למלך השחור.'],
      notes: { 4: 'פותח את הדרך לרץ הלבן.', 6: 'רץ קולה מכוון אל h7.', 8: 'משולש רגלים יציב.', 10: 'הפרש תומך בפריצה e4.', 16: 'פריצת קולה: פותחים את המרכז לכיוון המלך השחור.' },
      variations: [{ name: 'קולה–צוקרטורט', idea: 'הרץ השני הולך ל־b2 וגם הוא מכוון למלך השחור.' }],
      traps: [],
      ideas: ['אותו מערך כמעט נגד הכל.', 'הפריצה e3–e4 פותחת קווים לרצים.'],
      mistakes: ['לפרוץ עם e4 לפני שהפיתוח הסתיים.', 'לשכוח להצריח לפני שפותחים את המרכז.'],
      plans: ['להכין את e4 עם Re1 או Qc2, ואז לתקוף באגף המלך.'],
    },
  },
  {
    id: 'philidor', name: 'Philidor Defence', eco: 'C41', side: 'b', family: 'Open games', level: 'Beginner',
    summary: 'Black defends e5 with ...d6: solid and compact, aiming for a strong pawn on e5.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7', 'Bc4', 'Be7', 'O-O', 'O-O', 'a4', 'c6'],
      notes: { 3: 'Defending e5 with a pawn.', 5: 'Developing with an attack on e4.', 7: 'The Lion setup: the knight supports e5.', 9: 'Modest but solid.', 11: 'Castle before anything else.', 13: 'Preparing ...b5 or ...Qc7.' },
    },
    variations: [
      { name: 'Exchange line', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3', 'Be7', 'Bf4', 'O-O', 'Qd2', 'd5'], idea: 'Black gives up the centre and plays for quick development and ...d5.' },
    ],
    traps: [
      { name: 'The f7 trap', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nd7', 'Bc4', 'Be7', 'dxe5', 'dxe5', 'Qd5', 'Nh6', 'Bxh6'], idea: '4...Be7? 5.dxe5 dxe5 6.Qd5! threatens mate on f7; after 6...Nh6 7.Bxh6 Black\'s kingside is wrecked. Play 3...Nf6 first.' },
    ],
    ideas: ['Hold the strong point e5.', 'Compact setup: Nbd7, Be7, c6.'],
    mistakes: ['Allowing the Qd5 + Bc4 battery against f7.'],
    plans: ['Queenside play with ...a5, ...b5 or central ...exd4 and ...Re8.'],
    he: {
      name: 'הגנת פילידור',
      summary: 'השחור מגן על e5 עם ...d6: עמדה מוצקה וקומפקטית, עם רגלי חזק ב־e5.',
      why: ['מבנה פשוט ובטוח לשחור.', 'מעט תיאוריה חדה.', 'מלמדת לשמור על "נקודה חזקה" במרכז.'],
      notes: { 3: 'מגנים על e5 עם רגלי.', 5: 'מתפתחים עם התקפה על e4.', 7: 'מערך "האריה": הפרש תומך ב־e5.', 9: 'צנוע אבל מוצק.', 11: 'קודם כל מצריחים.', 13: 'מכינים ...b5 או ...Qc7.' },
      variations: [{ name: 'קו החילופים', idea: 'השחור מוותר על המרכז ומשחק לפיתוח מהיר ול־...d5.' }],
      traps: [{ name: 'המלכודת על f7', idea: '4...Be7? 5.dxe5 dxe5 6.Qd5! מאיים מט ב־f7. אחרי 6...Nh6 7.Bxh6 אגף המלך השחור הרוס. שחקו קודם 3...Nf6.' }],
      ideas: ['להחזיק את הנקודה החזקה e5.', 'מערך קומפקטי: Nbd7, Be7, c6.'],
      mistakes: ['לאפשר את הסוללה Qd5 + Bc4 נגד f7.', 'לשחק ...Nd7 לפני ...Nf6 ולתת ללבן את הטריק.'],
      plans: ['משחק באגף המלכה עם ...a5 ו־...b5, או במרכז עם ...exd4 ו־...Re8.'],
    },
  },
  {
    id: 'slav', name: 'Slav Defence', eco: 'D10–D19', side: 'b', family: 'Closed games', level: 'Beginner',
    summary: 'Black supports d5 with ...c6 and keeps the light-squared bishop free to come out to f5.',
    main: {
      moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4', 'O-O', 'O-O'],
      notes: { 3: 'Supporting d5 without blocking the c8 bishop.', 7: 'Taking the pawn now that ...b5 can help hold it.', 8: 'White stops ...b5.', 9: 'The "good" bishop comes out before ...e6.', 11: 'Now the pawn chain is complete.', 13: 'Pinning the c3 knight.' },
    },
    variations: [
      { name: 'Exchange Slav', moves: ['d4', 'd5', 'c4', 'c6', 'cxd5', 'cxd5', 'Nc3', 'Nf6', 'Bf4', 'Nc6', 'e3', 'Bf5'], idea: 'A symmetrical structure; Black copies White\'s setup carefully.' },
    ],
    traps: [
      { name: 'Related trap: holding c4 with ...b5 (QGA)', moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3'], idea: 'Trying to keep the c4 pawn with ...b5 opens the long diagonal: Qf3 hits the rook on a8.' },
    ],
    ideas: ['Solid d5 pawn supported by c6.', 'Develop the c8 bishop before ...e6.'],
    mistakes: ['Playing ...e6 before the bishop comes out (it gets locked in).'],
    plans: ['Complete development, then ...c5 or ...e5 to free the position.'],
    he: {
      name: 'ההגנה הסלאבית',
      summary: 'השחור תומך ב־d5 עם ...c6, ומשאיר את הרץ הלבן שלו חופשי לצאת ל־f5.',
      why: ['אחת ההגנות המוצקות ביותר נגד d4.', 'אין "רץ רע": הרץ יוצא לפני ...e6.', 'תוכניות ברורות ומבנה רגלים בריא.'],
      notes: { 3: 'תומכים ב־d5 בלי לחסום את הרץ ב־c8.', 7: 'לוקחים את הרגלי, כי ...b5 יכול לעזור להחזיק אותו.', 8: 'הלבן מונע את ...b5.', 9: 'הרץ "הטוב" יוצא לפני ...e6.', 11: 'עכשיו שרשרת הרגלים שלמה.', 13: 'נועצים את הפרש ב־c3.' },
      variations: [{ name: 'הסלאבית של החילופים', idea: 'מבנה סימטרי — השחור מעתיק בזהירות את מערך הלבן.' }],
      traps: [{ name: 'מלכודת קרובה: להחזיק את c4 עם ...b5', idea: 'בגמביט המלכה המקובל, ניסיון לשמור על הרגלי עם ...b5 פותח את האלכסון הארוך: Qf3 תוקף את הצריח ב־a8.' }],
      ideas: ['רגלי d5 מוצק בתמיכת c6.', 'לפתח את הרץ מ־c8 לפני ...e6.'],
      mistakes: ['לשחק ...e6 לפני שהרץ יצא — והוא ננעל בפנים.', 'לרדוף אחרי רגלי c4 על חשבון פיתוח.'],
      plans: ['להשלים פיתוח, ואז ...c5 או ...e5 כדי לשחרר את העמדה.'],
    },
  },
  {
    id: 'pirc', name: 'Pirc Defence', eco: 'B07–B09', side: 'b', family: 'Semi-open', level: 'Intermediate',
    summary: 'Black lets White build a centre, fianchettoes the bishop on g7 and attacks the centre later.',
    main: {
      moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O', 'O-O', 'c6', 'a4', 'Nbd7'],
      notes: { 1: 'A flexible first move.', 3: 'Attacking e4 at once.', 5: 'Preparing the fianchetto.', 7: 'The bishop on g7 aims at the white centre.', 11: 'Preparing ...b5 or ...Qc7 and ...e5.' },
    },
    variations: [
      { name: 'Austrian Attack', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Bg7', 'Nf3', 'O-O', 'Bd3', 'Na6', 'O-O', 'c5', 'd5'], idea: 'White builds a huge pawn centre; Black must hit it with ...c5 or ...e5.' },
    ],
    traps: [],
    ideas: ['Hypermodern play: attack the centre instead of occupying it.', 'The g7 bishop is the key piece.'],
    mistakes: ['Staying passive and never striking with ...c5 or ...e5.'],
    plans: ['...e5 or ...c5 breaks, then queenside play.'],
    he: {
      name: 'הגנת פירץ',
      summary: 'השחור נותן ללבן לבנות מרכז, מציב את הרץ ב־g7 (פיאנקטו) ותוקף את המרכז מאוחר יותר.',
      why: ['מלמדת משחק "היפר־מודרני": לתקוף את המרכז במקום לתפוס אותו.', 'גמישה מאוד ומתאימה לשחקנים שאוהבים קונטרה.'],
      notes: { 1: 'מהלך ראשון גמיש.', 3: 'תוקפים את e4 מיד.', 5: 'מכינים פיאנקטו.', 7: 'הרץ ב־g7 מכוון אל המרכז הלבן.', 11: 'מכינים ...b5 או ...Qc7 ו־...e5.' },
      variations: [{ name: 'ההתקפה האוסטרית', idea: 'הלבן בונה מרכז רגלים ענק; השחור חייב להכות בו עם ...c5 או ...e5.' }],
      traps: [],
      ideas: ['משחק היפר־מודרני: לתקוף את המרכז במקום לתפוס אותו.', 'הרץ ב־g7 הוא הכלי החשוב ביותר.'],
      mistakes: ['להישאר פסיבי ולא להכות אף פעם עם ...c5 או ...e5.', 'להחליף את הרץ ב־g7 בלי סיבה.'],
      plans: ['פריצות ...e5 או ...c5, ואז משחק באגף המלכה.'],
    },
  },
  {
    id: 'alekhine', name: "Alekhine's Defence", eco: 'B02–B05', side: 'b', family: 'Semi-open', level: 'Intermediate',
    summary: 'Black provokes White\'s pawns forward with 1...Nf6, then attacks the over-extended centre.',
    main: {
      moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'Bg4', 'Be2', 'e6', 'O-O', 'Be7', 'c4', 'Nb6', 'h3', 'Bh5', 'Nc3', 'O-O', 'Be3', 'd5'],
      notes: { 1: 'Inviting the pawn to advance.', 3: 'The knight is safe on d5 for now.', 5: 'Hitting the e5 pawn at once.', 7: 'Pressure on the defender of e5.', 13: 'The knight retreats but keeps an eye on c4.', 19: 'Black fixes the centre and attacks c4.' },
    },
    variations: [
      { name: 'Four Pawns Attack', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6', 'f4', 'dxe5', 'fxe5', 'Nc6', 'Be3', 'Bf5', 'Nc3', 'e6', 'Nf3'], idea: 'White grabs as much space as possible; Black attacks the pawns with pieces.' },
    ],
    traps: [
      { name: 'Sacrifice on f7', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'dxe5', 'Nxe5', 'Nd7', 'Nxf7', 'Kxf7', 'Qh5+', 'Ke6', 'c4'], idea: '5...Nd7? allows Nxf7! Kxf7 Qh5+ and the king is dragged to e6, where c4 attacks the knight.' },
    ],
    ideas: ['Provoke, then attack the pawns.', 'Pressure on e5 with ...d6, ...Bg4, ...Nc6.'],
    mistakes: ['Leaving the knight on d5 to be chased all over the board without a plan.'],
    plans: ['Undermine the centre with ...d6, ...c5 or ...f6.'],
    he: {
      name: 'הגנת אלכין',
      summary: 'השחור מפתה את רגלי הלבן להתקדם עם 1...Nf6, ואז תוקף את המרכז שהתרחב יותר מדי.',
      why: ['מלמדת שרגלים מתקדמים הם גם מטרות.', 'מוציאה את היריב מהתיאוריה המוכרת.'],
      notes: { 1: 'מזמינים את הרגלי להתקדם.', 3: 'הפרש בטוח ב־d5 בינתיים.', 5: 'תוקפים את רגלי e5 מיד.', 7: 'לחץ על המגן של e5.', 13: 'הפרש נסוג אבל ממשיך להסתכל על c4.', 19: 'השחור מקבע את המרכז ותוקף את c4.' },
      variations: [{ name: 'התקפת ארבעת הרגלים', idea: 'הלבן תופס כמה שיותר מרחב; השחור תוקף את הרגלים עם כלים.' }],
      traps: [{ name: 'הקרבה ב־f7', idea: '5...Nd7? מאפשר Nxf7! Kxf7 Qh5+ והמלך נגרר ל־e6, ושם c4 תוקף את הפרש.' }],
      ideas: ['לפתות, ואז לתקוף את הרגלים.', 'לחץ על e5 עם ...d6, ...Bg4, ...Nc6.'],
      mistakes: ['להשאיר את הפרש ב־d5 שיגורש בכל הלוח בלי תוכנית.', 'לשחק ...Nd7 מוקדם ולתת הקרבה ב־f7.'],
      plans: ['לערער את המרכז עם ...d6, ...c5 או ...f6.'],
    },
  },
  {
    id: 'dutch', name: 'Dutch Defence', eco: 'A80–A99', side: 'b', family: 'Closed games', level: 'Intermediate',
    summary: 'Black answers 1.d4 with 1...f5, fighting for e4 and preparing a kingside attack.',
    main: {
      moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7', 'O-O', 'O-O', 'c4', 'd5', 'b3', 'c6'],
      notes: { 1: 'Control of e4 from the side.', 5: 'The Classical/Stonewall setup.', 9: 'Castle before opening the position.', 11: 'The Stonewall: pawns on c6, d5, e6, f5.', 13: 'Black\'s e4 square is the key outpost.' },
    },
    variations: [
      { name: 'Leningrad Dutch', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O', 'c4', 'd6', 'Nc3', 'Qe8'], idea: 'Black fianchettoes and prepares ...e5 with a dynamic game.' },
    ],
    traps: [
      { name: 'Mate on g6', moves: ['d4', 'f5', 'Bg5', 'h6', 'Bh4', 'g5', 'Bg3', 'f4', 'e3', 'h5', 'Bd3', 'Rh6', 'Qxh5+', 'Rxh5', 'Bg6#'], idea: 'Pushing the kingside pawns opens the e8–h5 diagonal: Qxh5+! Rxh5 Bg6# is a famous mate.' },
    ],
    ideas: ['Control e4.', 'Kingside attack with ...Qe8–h5 or ...Ne4.'],
    mistakes: ['Weakening the e8–h5 diagonal with careless pawn moves.'],
    plans: ['Knight to e4, queen to h5, rook to f6–h6.'],
    he: {
      name: 'ההגנה ההולנדית',
      summary: 'השחור עונה ל־1.d4 עם 1...f5, נלחם על המשבצת e4 ומכין התקפה באגף המלך.',
      why: ['עמדות לא סימטריות — יש על מה לשחק.', 'תוכנית התקפה ברורה באגף המלך.', 'מלמדת את הסכנה באלכסון e8–h5.'],
      notes: { 1: 'שליטה ב־e4 מהצד.', 5: 'המערך הקלאסי / "חומת האבן".', 9: 'מצריחים לפני שפותחים את העמדה.', 11: '"חומת האבן": רגלים ב־c6, d5, e6 ו־f5.', 13: 'המשבצת e4 היא המוצב החשוב של השחור.' },
      variations: [{ name: 'הולנדית לנינגרד', idea: 'השחור עושה פיאנקטו ומכין ...e5 עם משחק דינמי.' }],
      traps: [{ name: 'מט ב־g6', idea: 'דחיפת רגלי אגף המלך פותחת את האלכסון e8–h5: Qxh5+! Rxh5 Bg6# — מט מפורסם.' }],
      ideas: ['שליטה ב־e4.', 'התקפה באגף המלך עם ...Qe8–h5 או ...Ne4.'],
      mistakes: ['להחליש את האלכסון e8–h5 בדחיפות רגלים לא זהירות.', 'לשכוח שהמשבצת e6 נחלשת אחרי ...f5.'],
      plans: ['פרש ל־e4, מלכה ל־h5, צריח דרך f6 ל־h6.'],
    },
  },
  {
    id: 'nimzo-indian', name: 'Nimzo-Indian Defence', eco: 'E20–E59', side: 'b', family: 'Indian systems', level: 'Intermediate',
    summary: 'Black pins the c3 knight with ...Bb4 to fight for e4, often giving up the bishop to double White\'s pawns.',
    main: {
      moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O', 'Nc6', 'a3', 'Bxc3', 'bxc3', 'dxc4', 'Bxc4', 'Qc7'],
      notes: { 5: 'The pin stops e4.', 7: 'Castle first, decide later.', 11: 'Hitting the centre from the side.', 15: 'Giving the bishop to double White\'s pawns.', 19: 'Preparing ...e5 against the c3/d4 pawns.' },
    },
    variations: [
      { name: 'Classical 4.Qc2', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+', 'Qxc3', 'd5', 'Nf3', 'dxc4', 'Qxc4', 'b6'], idea: 'White avoids doubled pawns by recapturing with the queen.' },
    ],
    traps: [],
    ideas: ['Fight for e4 with pieces.', 'Bishop for knight to damage White\'s pawns.'],
    mistakes: ['Giving up the bishop without getting doubled pawns or time in return.'],
    plans: ['Blockade the doubled pawns, play ...c5, ...e5, ...b6 and ...Ba6.'],
    he: {
      name: 'ההגנה הנימצו־הודית',
      summary: 'השחור נועץ את הפרש ב־c3 עם ...Bb4 כדי להילחם על e4, ולעיתים מוותר על הרץ כדי לתת ללבן רגלים כפולים.',
      why: ['אחת ההגנות הטובות ביותר נגד d4.', 'מלמדת שימוש בנעיצה במשחק פוזיציוני.', 'מלמדת על רגלים כפולים ומבנה רגלים.'],
      notes: { 5: 'הנעיצה מונעת את e4.', 7: 'קודם מצריחים, מחליטים אחר כך.', 11: 'מכים במרכז מהצד.', 15: 'נותנים את הרץ כדי להכפיל את רגלי הלבן.', 19: 'מכינים ...e5 נגד הרגלים ב־c3 ו־d4.' },
      variations: [{ name: 'הקלאסית 4.Qc2', idea: 'הלבן נמנע מרגלים כפולים כשהוא מכה בחזרה עם המלכה.' }],
      traps: [],
      ideas: ['להילחם על e4 עם כלים.', 'רץ תמורת פרש כדי לפגוע במבנה רגלי הלבן.'],
      mistakes: ['לוותר על הרץ בלי לקבל רגלים כפולים או זמן בתמורה.', 'לפתוח את העמדה כשללבן זוג רצים.'],
      plans: ['לחסום את הרגלים הכפולים, ולשחק ...c5, ...e5, ...b6 ו־...Ba6.'],
    },
  },
];

export const OPENINGS_EXTRA: Opening[] = OPENINGS_EXTRA_FULL.map(({ he: _he, ...o }) => o);
export const OPENINGS_EXTRA_HE: Record<string, OpeningHe> = Object.fromEntries(OPENINGS_EXTRA_FULL.map((o) => [o.id, o.he]));
