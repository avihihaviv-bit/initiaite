import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Lightbulb, RotateCcw, Swords, AlertTriangle, Map, Sparkles, Languages } from 'lucide-react';
import { openingById, type Opening, type OpeningLine } from '../data/openings';
import { localizeOpening, OPENINGS_HE, COURSE_ALL as COURSE_HE } from '../data/openings-he';
import { GambitCard } from '../components/GambitCard';
import { isGambit } from '../data/gambit-verdict';
import { Board } from '../components/Board';
import { MovePlayer } from '../components/MovePlayer';
import { Button, Card, Badge, Notice, PageHeader, Tabs, Progress } from '../components/ui';
import { useProgress } from '../store/progress';
import { playSound } from '../lib/sound';

type Tab = 'learn' | 'variations' | 'traps' | 'practice';
type Lang = 'he' | 'en';

const T = {
  he: {
    all: 'כל הפתיחות', practiseAs: (w: boolean) => `מתרגלים עם ה${w ? 'לבן' : 'שחור'}`, main: 'הקו הראשי', variations: 'וריאציות', traps: 'מלכודות', practice: 'תרגול',
    why: 'למה ללמוד את הפתיחה הזו', ideas: 'רעיונות מרכזיים', plans: 'תוכניות אופייניות', mistakes: 'טעויות נפוצות', none: 'אין קווים שמורים.',
    player: 'לחצו ▶ או דפדפו בין המהלכים (גם עם מקשי החיצים). מהלך עם נקודה ירוקה כולל הסבר.',
    playTitle: (n: string) => `שחקו את ${n} מהזיכרון`,
    playBody: (w: boolean, total: number, mine: number) => `אתם משחקים עם ה${w ? 'לבן' : 'שחור'} ${total} חצאי־מהלכים של הקו הראשי (${mine} מהלכים שלכם). המאמן משחק את הצד השני. מהלכים שגויים ורמזים מורידים מהציון.`,
    start: 'התחילו תרגול', progress: 'התקדמות', wrongs: 'מהלכים שגויים', hints: 'רמזים',
    find: (w: boolean, n: number) => `תורו של ה${w ? 'לבן' : 'שחור'} — מצאו את מהלך ${n} בקו הראשי.`,
    wrong: (san: string) => `${san} חוקי, אבל הקו הראשי ממשיך אחרת. נסו שוב.`,
    hint: 'רמז', restart: 'התחלה מחדש', done: (p: number) => `סיימתם את הקו — ${p}%`,
    doneGood: 'זיכרון מצוין! תרגלו פעם נוספת כדי לסמן את הפתיחה כנשלטת.', doneMore: 'חזרו על הקו עד שתשחקו אותו בלי טעויות.', again: 'תרגול נוסף',
    next: 'הפתיחה הבאה בקורס', lesson: (i: number, n: number) => `שיעור ${i} מתוך ${n} בקורס הפתיחות`, notFound: 'הפתיחה לא נמצאה',
    tip: 'טיפ: לחצו על כלי כדי לראות את המהלכים החוקיים, או גררו אותו. לחיצה ימנית מסמנת משבצת.',
  },
  en: {
    all: 'All openings', practiseAs: (w: boolean) => `Practise as ${w ? 'White' : 'Black'}`, main: 'Main line', variations: 'Variations', traps: 'Traps', practice: 'Practice',
    why: 'Why learn it', ideas: 'Key ideas', plans: 'Typical plans', mistakes: 'Common mistakes', none: 'No lines recorded.',
    player: 'Press play or step through the moves (arrow keys work too). Moves with a green dot have an explanation.',
    playTitle: (n: string) => `Play the ${n} from memory`,
    playBody: (w: boolean, total: number, mine: number) => `You play ${w ? 'White' : 'Black'} for ${total} plies of the main line (${mine} of your own moves). The trainer plays the other side. Wrong moves and hints lower your score.`,
    start: 'Start practice', progress: 'Progress', wrongs: 'Wrong moves', hints: 'Hints',
    find: (w: boolean, n: number) => `${w ? 'White' : 'Black'} to play move ${n} of the main line.`,
    wrong: (san: string) => `${san} is legal, but the main line continues differently. Try again.`,
    hint: 'Hint', restart: 'Restart', done: (p: number) => `Line complete — ${p}%`,
    doneGood: 'Excellent recall. Practise once more to mark it mastered.', doneMore: 'Repeat the line until you can play it without mistakes.', again: 'Practise again',
    next: 'Next opening in the course', lesson: (i: number, n: number) => `Lesson ${i} of ${n} in the opening course`, notFound: 'Opening not found',
    tip: 'Tip: tap a piece to see its legal moves, or drag it. Right-click marks a square.',
  },
};
type Strings = typeof T.he;

export function useOpeningLang(): [Lang, (l: Lang) => void] {
  const lang = useProgress((s) => s.profile.lang ?? 'he');
  return [lang, (l) => useProgress.getState().setProfile({ lang: l })];
}

export function LangToggle() {
  const [lang, setLang] = useOpeningLang();
  return (
    <button onClick={() => setLang(lang === 'he' ? 'en' : 'he')} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-600 bg-ink-800 px-3 text-sm text-ink-100 hover:bg-ink-700" aria-label="Switch language">
      <Languages className="h-4 w-4 text-jade-300" />{lang === 'he' ? 'English' : 'עברית'}
    </button>
  );
}

export default function OpeningDetail() {
  const { id } = useParams();
  const base = openingById(id ?? '');
  const [langPref] = useOpeningLang();
  const [tab, setTab] = useState<Tab>('learn');
  const lang: Lang = base && OPENINGS_HE[base.id] ? langPref : 'en';
  const t = T[lang];
  if (!base) return <Notice tone="error" title={t.notFound}><Link to="/openings" className="underline">{t.all}</Link></Notice>;
  const o = localizeOpening(base, lang);
  const orientation = o.side === 'w' ? 'white' : 'black';
  const courseIdx = COURSE_HE.indexOf(o.id);
  const nextId = courseIdx >= 0 ? COURSE_HE[courseIdx + 1] : undefined;
  const Back = lang === 'he' ? ArrowRight : ArrowLeft;

  return (
    <div dir={lang === 'he' ? 'rtl' : 'ltr'} lang={lang}>
      <div className="mb-3 flex items-center justify-between">
        <Link to="/openings" className="inline-flex items-center gap-1 text-sm text-ink-300 hover:text-white"><Back className="h-4 w-4" />{t.all}</Link>
        {OPENINGS_HE[base.id] && <LangToggle />}
      </div>
      <PageHeader eyebrow={courseIdx >= 0 && lang === 'he' ? t.lesson(courseIdx + 1, COURSE_HE.length) : `${o.eco} · ${o.family}`} title={o.name} subtitle={o.summary}
        actions={<Badge tone="green">{t.practiseAs(o.side === 'w')}</Badge>} />
      <Tabs className="mb-5" value={tab} onChange={setTab} items={[{ value: 'learn', label: t.main }, { value: 'variations', label: `${t.variations} (${o.variations.length})` }, { value: 'traps', label: `${t.traps} (${o.traps.length})` }, { value: 'practice', label: t.practice }]} />
      {tab === 'learn' && (
        <div className="space-y-5">
          {o.why && (
            <Card>
              <div className="h-display mb-2 flex items-center gap-2 text-white"><Sparkles className="h-4 w-4 text-jade-400" />{t.why}</div>
              <ul className="grid gap-2 text-sm text-ink-200 md:grid-cols-3">{o.why.map((w) => <li key={w} className="rounded-xl bg-ink-850 p-3">{w}</li>)}</ul>
            </Card>
          )}
          {isGambit(o.id) && <GambitCard id={o.id} lang={lang} />}
          <Card><MovePlayer moves={o.main.moves} notes={o.main.notes} orientation={orientation} id="op-main" placeholder={t.player} /></Card>
          <div className="grid gap-4 md:grid-cols-3">
            <InfoList icon={<Lightbulb className="h-4 w-4" />} title={t.ideas} items={o.ideas} />
            <InfoList icon={<Map className="h-4 w-4" />} title={t.plans} items={o.plans} />
            <InfoList icon={<AlertTriangle className="h-4 w-4" />} title={t.mistakes} items={o.mistakes} tone="warn" />
          </div>
          {nextId && lang === 'he' && (
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-ink-300">{t.next}: <b className="text-white">{OPENINGS_HE[nextId].name}</b></div>
              <Button to={`/openings/${nextId}`} variant="secondary" onClick={() => setTab('learn')}>{OPENINGS_HE[nextId].name}</Button>
            </Card>
          )}
        </div>
      )}
      {tab === 'variations' && <LineList lines={o.variations} orientation={orientation} t={t} />}
      {tab === 'traps' && <LineList lines={o.traps} orientation={orientation} t={t} />}
      {tab === 'practice' && <Practice key={o.id} o={o} t={t} />}
    </div>
  );
}

function InfoList({ icon, title, items, tone }: { icon: React.ReactNode; title: string; items: string[]; tone?: 'warn' }) {
  return (
    <Card>
      <div className={clsx('h-display mb-3 flex items-center gap-2', tone ? 'text-yellow-200' : 'text-white')}><span className={tone ? 'text-yellow-400' : 'text-jade-400'}>{icon}</span>{title}</div>
      <ul className="space-y-2 text-sm text-ink-200">{items.map((x) => <li key={x} className="flex gap-2"><span className={tone ? 'text-yellow-400' : 'text-jade-400'}>•</span><span>{x}</span></li>)}</ul>
    </Card>
  );
}

function LineList({ lines, orientation, t }: { lines: OpeningLine[]; orientation: 'white' | 'black'; t: Strings }) {
  const [sel, setSel] = useState(0);
  const line = lines[sel];
  if (!line) return <Notice>{t.none}</Notice>;
  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="flex gap-1.5 overflow-x-auto pb-1 lg:block lg:space-y-1.5 lg:overflow-visible">
        {lines.map((l, i) => (
          <button key={l.name} onClick={() => setSel(i)} className={clsx('shrink-0 rounded-xl border p-3 text-start text-sm transition lg:w-full', sel === i ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-700 text-ink-200 hover:border-ink-500')}>{l.name}</button>
        ))}
      </div>
      <Card>
        <div className="h-display text-lg text-white">{line.name}</div>
        <p className="mb-4 mt-1 text-sm text-ink-300">{line.idea}</p>
        <MovePlayer key={line.name} moves={line.moves} orientation={orientation} id="op-line" placeholder={t.player} />
      </Card>
    </div>
  );
}

/** Practice: the student plays their side of the main line; the app plays the other side. */
function Practice({ o, t }: { o: Opening; t: Strings }) {
  const moves = o.main.moves;
  const userColor = o.side;
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [started, setStarted] = useState(false);
  const userPlies = moves.filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === userColor).length;

  const fen = useMemo(() => {
    const c = new Chess();
    for (const m of moves.slice(0, ply)) c.move(m);
    return c.fen();
  }, [ply, moves]);

  // Plays the trainer's reply after a short pause so the student sees both moves.
  const advanceTo = (p: number) => {
    const c = new Chess();
    for (const m of moves.slice(0, p)) c.move(m);
    if (p < moves.length && c.turn() !== userColor) {
      setTimeout(() => {
        const mv = c.move(moves[p]);
        setLastMove([mv.from, mv.to]);
        setPly(p + 1);
        if (p + 1 >= moves.length) finish();
      }, 450);
    } else if (p >= moves.length) finish();
  };

  const finish = () => setDone((d) => {
    if (d !== null) return d;
    const acc = Math.max(0, Math.round(((userPlies - mistakesRef.m - 0.5 * mistakesRef.h) / userPlies) * 100));
    useProgress.getState().recordOpening(o.id, acc, o.name);
    if (useProgress.getState().profile.sound !== false) setTimeout(() => playSound('success'), 250);
    return acc;
  });
  const mistakesRef = { m: mistakes, h: hintsUsed };

  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen);
    let mv;
    try { mv = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    if (mv.san !== moves[ply]) {
      setMistakes((x) => x + 1);
      setWrong(t.wrong(mv.san));
      return false;
    }
    setWrong(null); setHint(false); setLastMove([from, to]);
    setPly(ply + 1);
    advanceTo(ply + 1);
    return true;
  };

  const reset = () => { setPly(0); setMistakes(0); setWrong(null); setHint(false); setHintsUsed(0); setDone(null); setLastMove(null); setStarted(false); };
  const expected = moves[ply];
  const myTurn = new Chess(fen).turn() === userColor;
  const hintArrow = useMemo(() => {
    if (!hint || !expected) return [];
    const m = new Chess(fen).move(expected);
    return [[m.from, m.to, 'rgba(250,204,21,0.85)'] as [string, string, string]];
  }, [hint, expected, fen]);
  const note = ply > 0 ? o.main.notes[ply - 1] ?? o.main.notes[ply - 2] : undefined;

  if (!started) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <Swords className="mx-auto h-8 w-8 text-jade-400" />
        <div className="h-display mt-3 text-xl text-white">{t.playTitle(o.name)}</div>
        <p className="mt-2 text-sm text-ink-300">{t.playBody(userColor === 'w', moves.length, userPlies)}</p>
        <p className="mt-2 text-xs text-ink-400">{t.tip}</p>
        <Button className="mt-4" onClick={() => { setStarted(true); if (userColor === 'b') advanceTo(0); }}>{t.start}</Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Board fen={fen} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={done === null && myTurn} lastMove={lastMove} arrows={hintArrow} id="op-practice" />
      <div className="space-y-4">
        <Card>
          <div className="flex items-center justify-between text-sm"><span className="text-ink-200">{t.progress}</span><span dir="ltr" className="tabular-nums text-ink-300">{Math.min(ply, moves.length)}/{moves.length}</span></div>
          <Progress className="mt-2" value={(ply / moves.length) * 100} />
          <div className="mt-3 flex gap-4 text-xs text-ink-300"><span>{t.wrongs}: <b className="text-white">{mistakes}</b></span><span>{t.hints}: <b className="text-white">{hintsUsed}</b></span></div>
        </Card>
        {done === null && myTurn && <Notice tone="info">{t.find(userColor === 'w', Math.floor(ply / 2) + 1)}</Notice>}
        {wrong && <Notice tone="warn">{wrong}</Notice>}
        {note && done === null && <div className="rounded-xl bg-ink-850 p-3 text-sm text-ink-200">{note}</div>}
        {done === null && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Lightbulb className="h-4 w-4" />} disabled={hint || !myTurn} onClick={() => { setHint(true); setHintsUsed((h) => h + 1); }}>{t.hint}</Button>
            <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>{t.restart}</Button>
          </div>
        )}
        {done !== null && (
          <Card className="animate-fade-up">
            <div className="h-display text-xl text-white">{t.done(done)}</div>
            <p className="mt-1 text-sm text-ink-300">{done >= 90 ? t.doneGood : t.doneMore}</p>
            <Button className="mt-3" onClick={reset}>{t.again}</Button>
          </Card>
        )}
      </div>
    </div>
  );
}
