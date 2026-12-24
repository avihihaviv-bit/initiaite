import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { Flame, Zap, Timer, Heart, Trophy } from 'lucide-react';
import { Button } from '../components/ui';
import { ALL_PUZZLES as puzzlesData } from '../data/puzzles';
import { PuzzleSolver } from '../components/PuzzleSolver';
import { Card, PageHeader, Tabs, Notice, Progress } from '../components/ui';
import { useProgress, themeStats } from '../store/progress';
import { themeLabel } from '../lib/insights';
import { TACTICS, tacticById, GROUP_HE, type TacticInfo } from '../data/tactics';
import { Link } from 'react-router-dom';
import { reviewDeck, dueLabel, INTERVAL_DAYS } from '../lib/srs';
import { PUZZLES_HE } from '../data/puzzles-he';

export interface PuzzleDef { id: string; title: string; themes: string[]; fen: string; solution: string[]; mateIn: number | null; rating: number; hint: string; explanation: string; followUp?: { after: number; moves: string[]; label: string } }
const PUZZLES = puzzlesData as PuzzleDef[];
type Mode = 'rated' | 'theme' | 'streak' | 'rush' | 'review';
const RUSH_SECONDS = 180;
const RUSH_LIVES = 3;
const RUSH_BEST_KEY = 'chessmind-rush-best';
type Difficulty = 'all' | 'easy' | 'medium' | 'hard';
const inDifficulty = (p: PuzzleDef, d: Difficulty) => d === 'all' || (d === 'easy' ? p.rating < 950 : d === 'medium' ? p.rating >= 950 && p.rating < 1350 : p.rating >= 1350);

export default function Puzzles() {
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'review' ? 'review' : params.get('mode') === 'rush' ? 'rush' : params.get('theme') ? 'theme' : 'rated');
  const [practiceAny, setPracticeAny] = useState(false);
  // Follow links that change ?mode= while the page is already open (e.g. from the coach card).
  useEffect(() => { const m = params.get('mode'); if (m === 'review' || m === 'rush') setMode(m); }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const [theme, setTheme] = useState(params.get('theme') ?? 'fork');
  const [difficulty, setDifficulty] = useState<Difficulty>('all');
  const s = useProgress();
  const [current, setCurrent] = useState<PuzzleDef | null>(null);
  const [runStreak, setRunStreak] = useState(0);
  // Puzzle rush: 3 minutes, as many puzzles as possible, three mistakes end the run.
  const [rush, setRush] = useState<{ endsAt: number; score: number; lives: number; over: boolean; seen: string[] } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [rushBest, setRushBest] = useState(() => Number(localStorage.getItem(RUSH_BEST_KEY) ?? 0));
  const rushLeft = rush ? Math.max(0, Math.ceil((rush.endsAt - now) / 1000)) : RUSH_SECONDS;
  useEffect(() => {
    if (!rush || rush.over) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [rush]);
  useEffect(() => { if (rush && !rush.over && rushLeft === 0) endRush(rush.score); }); // eslint-disable-line react-hooks/exhaustive-deps
  const endRush = (score: number) => {
    setRush((r) => (r ? { ...r, over: true } : r));
    if (score > rushBest) { localStorage.setItem(RUSH_BEST_KEY, String(score)); setRushBest(score); }
  };

  const deck = useMemo(() => reviewDeck(s.attempts), [s.attempts.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const dueIds = useMemo(() => new Set(deck.filter((d) => !d.graduated && d.dueTs <= Date.now()).map((d) => d.id)), [deck]);
  const deckIds = useMemo(() => new Set(deck.filter((d) => !d.graduated).map((d) => d.id)), [deck]);
  const pool = useMemo(() => {
    if (mode === 'review') return PUZZLES.filter((p) => (practiceAny ? deckIds : dueIds).has(p.id));
    return PUZZLES.filter((p) => (mode !== 'theme' || p.themes.includes(theme)) && inDifficulty(p, mode === 'rush' ? 'all' : difficulty));
  }, [mode, theme, difficulty, dueIds, deckIds, practiceAny]);

  const pickNext = useCallback((excludeId?: string) => {
    const solvedIds = new Set(useProgress.getState().attempts.filter((a) => a.solved).map((a) => a.id));
    const rating = useProgress.getState().puzzleRating;
    const candidates = pool.filter((p) => p.id !== excludeId);
    if (mode === 'review') return candidates[0] ?? null;
    if (!candidates.length) return pool[0] ?? null;
    const fresh = candidates.filter((p) => !solvedIds.has(p.id));
    const list = fresh.length ? fresh : candidates;
    const target = mode === 'streak' ? 700 + runStreak * 120 : mode === 'rush' ? 600 + (rush?.score ?? 0) * 70 : rating;
    const seen = new Set(rush?.seen ?? []);
    const pool2 = mode === 'rush' && list.some((p) => !seen.has(p.id)) ? list.filter((p) => !seen.has(p.id)) : list;
    const sorted = [...pool2].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    const top = sorted.slice(0, Math.min(3, sorted.length));
    return top[Math.floor(Math.random() * top.length)];
  }, [pool, mode, runStreak, rush]);

  useEffect(() => { setCurrent(pickNext()); }, [mode, theme, difficulty, practiceAny]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = themeStats(s.attempts);
  const total = s.attempts.length;
  const acc = total ? Math.round((s.attempts.filter((a) => a.solved && !a.usedHint).length / total) * 100) : 0;
  const solvedSet = new Set(s.attempts.filter((a) => a.solved).map((a) => a.id));

  return (
    <div dir="rtl">
      <PageHeader eyebrow="אימון" title="חידות" subtitle={`${PUZZLES.length} עמדות ב־${TACTICS.length} סוגי טקטיקה. כל פתרון נבדק עם Stockfish — וגם מהלך אחר שעובד באותה מידה מתקבל.`}
        actions={<Tabs value={mode} onChange={(m) => { setMode(m); setRunStreak(0); }} items={[{ value: 'rated', label: 'לפי דירוג' }, { value: 'theme', label: 'לפי נושא' }, { value: 'streak', label: 'רצף' }, { value: 'rush', label: 'ריצת זמן' }, { value: 'review', label: <span className="flex items-center gap-1">מחברת טעויות{dueIds.size > 0 && <span className="keep-white rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{dueIds.size}</span>}</span> }]} />} />
      {mode === 'review' && <ReviewNotebook deck={deck} practiceAny={practiceAny} setPracticeAny={setPracticeAny} hasCurrent={Boolean(current)} />}
      {mode === 'theme' && (
        <div className="mb-5 space-y-3" dir="rtl">
          {(['mate', 'tactic', 'defence', 'endgame'] as TacticInfo['group'][]).map((g) => (
            <div key={g}>
              <div className="label mb-1.5 text-jade-400">{GROUP_HE[g]}</div>
              <div className="flex flex-wrap gap-1.5">
                {TACTICS.filter((t) => t.group === g).map((t) => {
                  const n = PUZZLES.filter((p) => p.themes.includes(t.id)).length;
                  const st = stats.find((x) => x.theme === t.id);
                  return (
                    <button key={t.id} onClick={() => { setTheme(t.id); setParams({ theme: t.id }); }} title={t.en}
                      className={clsx('chip transition hover:-translate-y-px', theme === t.id ? '!border-jade-500/70 !bg-jade-500/15 !text-white' : 'hover:border-ink-500')}>
                      {t.he} <span className="text-ink-400" dir="ltr">{n}</span>{st && <span className={clsx('h-1.5 w-1.5 rounded-full', st.accuracy >= 60 ? 'bg-jade-400' : 'bg-yellow-400')} />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {tacticById(theme) && <TacticCard t={tacticById(theme)!} />}
        </div>
      )}
      {mode === 'rush' && (
        <Card className="mb-5 overflow-hidden">
          {!rush || rush.over ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 font-display text-xl font-semibold text-white"><Timer className="h-5 w-5 text-yellow-300" />ריצת זמן — 3 דקות</div>
                <p className="mt-1 text-sm text-ink-300">פתרו כמה שיותר חידות. החידות מתחילות קלות ונעשות קשות יותר. 3 טעויות — והריצה נגמרת. חשבו מהר, אבל בדקו שחים, הכאות ואיומים!</p>
                {rush?.over && <p className="pop-in mt-2 text-lg text-white">התוצאה שלכם: <b className="text-jade-300">{rush.score}</b> {rush.score >= rushBest && rush.score > 0 && <span className="text-yellow-300">· שיא אישי חדש! 🏆</span>}</p>}
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center"><div className="label">שיא אישי</div><div className="mt-1 flex items-center gap-1 font-display text-2xl font-semibold text-white"><Trophy className="h-5 w-5 text-yellow-300" />{rushBest}</div></div>
                <Button size="lg" onClick={() => { const r = { endsAt: Date.now() + RUSH_SECONDS * 1000, score: 0, lives: RUSH_LIVES, over: false, seen: [] as string[] }; setRush(r); setNow(Date.now()); setCurrent(null); setTimeout(() => setCurrent(pickNext()), 0); }}>{rush?.over ? 'עוד ריצה' : 'התחילו!'}</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-6">
              <div className={clsx('flex items-center gap-2 font-display text-3xl font-semibold tabular-nums', rushLeft <= 20 ? 'text-red-400' : 'text-white')}><Timer className="h-6 w-6" />{Math.floor(rushLeft / 60)}:{String(rushLeft % 60).padStart(2, '0')}</div>
              <div className="font-display text-3xl font-semibold text-jade-300 tabular-nums">{rush.score} <span className="text-sm font-normal text-ink-400">נפתרו</span></div>
              <div className="flex gap-1">{Array.from({ length: RUSH_LIVES }, (_, i) => <Heart key={i} className={clsx('h-6 w-6 transition', i < rush.lives ? 'fill-red-500 text-red-500' : 'text-ink-600')} />)}</div>
              <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-ink-800"><div className="h-full rounded-full bg-gradient-to-l from-jade-400 to-yellow-300 transition-[width] duration-300" style={{ width: `${(rushLeft / RUSH_SECONDS) * 100}%` }} /></div>
              <button className="text-xs text-ink-400 hover:text-white" onClick={() => endRush(rush.score)}>סיום</button>
            </div>
          )}
        </Card>
      )}
      {mode !== 'rush' && mode !== 'review' && <div className="mb-4 flex items-center gap-2 text-sm"><span className="text-ink-400">קושי</span>
        <Tabs value={difficulty} onChange={setDifficulty} items={[{ value: 'all', label: 'הכל' }, { value: 'easy', label: 'קל' }, { value: 'medium', label: 'בינוני' }, { value: 'hard', label: 'קשה' }]} />
      </div>}
      <div className="grid gap-6 min-[1800px]:grid-cols-[minmax(0,1fr)_320px]">
        {mode === 'review' && !current ? null : mode === 'rush' && (!rush || rush.over) ? (
          <Card className="grid min-h-[200px] place-items-center text-center text-ink-300"><div><Timer className="mx-auto mb-2 h-10 w-10 text-ink-500" />לחצו "התחילו!" כדי להתחיל ריצה.</div></Card>
        ) : current ? (
          <PuzzleSolver key={current.id + mode + (rush?.seen.length ?? 0)} puzzle={current}
            onResult={(ok) => {
              if (mode === 'streak') setRunStreak((n) => (ok ? n + 1 : 0));
              if (mode === 'rush' && rush && !rush.over) {
                const next = { ...rush, score: rush.score + (ok ? 1 : 0), lives: rush.lives - (ok ? 0 : 1), seen: [...rush.seen, current.id] };
                setRush(next);
                if (next.lives <= 0) { setTimeout(() => endRush(next.score), 900); return; }
                setTimeout(() => setCurrent(pickNext(current.id)), ok ? 650 : 1300);
              }
            }}
            onNext={() => { if (mode === 'review') { const n = pool.filter((p) => p.id !== current.id && !(useProgress.getState().attempts.slice(-1)[0]?.id === p.id)); setCurrent(n[0] ?? null); } else setCurrent(pickNext(current.id)); }} />
        ) : <Card><Notice tone="info" title="אין חידות שמתאימות לסינון">נסו קושי או נושא אחר.</Notice></Card>}
        <div className="space-y-4">
          {mode === 'streak' && (
            <Card><div className="label">הרצף הנוכחי</div><div className="mt-2 flex items-center gap-2 font-display text-4xl font-semibold text-white"><Zap className="h-7 w-7 text-yellow-300" />{runStreak}</div><p className="mt-1 text-xs text-ink-400">החידות נעשות קשות יותר ככל שהרצף גדל. טעות אחת מסיימת את הרצף.</p></Card>
          )}
          <Card>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div><div className="label">דירוג</div><div className="mt-1 font-display text-xl font-semibold tabular-nums text-white">{s.puzzleRating}</div></div>
              <div><div className="label">דיוק</div><div className="mt-1 font-display text-xl font-semibold tabular-nums text-white">{total ? acc + '%' : '–'}</div></div>
              <div><div className="label">רצף</div><div className="mt-1 flex items-center justify-center gap-1 font-display text-xl font-semibold text-white"><Flame className="h-4 w-4 text-orange-400" />{s.puzzleStreak}</div></div>
            </div>
            <div className="mt-4 text-xs text-ink-400">נפתרו {solvedSet.size} מתוך {PUZZLES.length} חידות</div>
            <Progress value={(solvedSet.size / PUZZLES.length) * 100} className="mt-1.5" />
          </Card>
          <Card>
            <div className="label mb-3">דיוק לפי נושא</div>
            {stats.length === 0 ? <p className="text-sm text-ink-400">פתרו חידות כדי לראות חוזקות וחולשות.</p> : (
              <ul className="space-y-2.5">
                {stats.slice(0, 8).map((t) => (
                  <li key={t.theme}>
                    <div className="flex justify-between text-xs"><span className="text-ink-200">{themeLabel(t.theme)}</span><span className="tabular-nums text-ink-400">{t.accuracy}% · {t.attempts}</span></div>
                    <Progress value={t.accuracy} tone={t.accuracy < 60 ? 'yellow' : 'green'} className="mt-1" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}


/** Hebrew explanation of a tactic, shown above the board when training by theme and after a puzzle. */
export function TacticCard({ t, compact }: { t: TacticInfo; compact?: boolean }) {
  return (
    <div dir="rtl" className="pop-in rounded-2xl border border-jade-500/25 bg-gradient-to-br from-jade-500/10 to-transparent p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-display text-lg font-semibold text-white">{t.he} <span className="text-xs font-normal text-ink-400" dir="ltr">{t.en}</span></div>
        <span className="flex gap-3"><Link to={`/concepts?theme=${t.id}`} className="text-xs text-jade-300 hover:underline">▶ שיעור מונפש</Link><Link to={`/tactics#${t.id}`} className="text-xs text-jade-300 hover:underline">כל הטקטיקות ←</Link></span>
      </div>
      <p className="mt-1.5 leading-relaxed text-ink-100">{t.what}</p>
      {!compact && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-ink-900/60 p-2.5 text-ink-200"><b className="text-jade-300">איך מזהים: </b>{t.spot}</div>
          <div className="rounded-xl bg-ink-900/60 p-2.5 text-ink-200"><b className="text-yellow-300">טיפ: </b>{t.tip}</div>
        </div>
      )}
    </div>
  );
}

/** The mistake notebook: every missed puzzle with its spaced-repetition box and next review date. */
function ReviewNotebook({ deck, practiceAny, setPracticeAny, hasCurrent }: { deck: ReturnType<typeof reviewDeck>; practiceAny: boolean; setPracticeAny: (v: boolean) => void; hasCurrent: boolean }) {
  const active = deck.filter((d) => !d.graduated);
  const due = active.filter((d) => d.dueTs <= Date.now());
  const grad = deck.filter((d) => d.graduated);
  return (
    <Card className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-display text-lg font-semibold text-white">מחברת הטעויות</div>
          <p className="mt-1 max-w-2xl text-sm text-ink-300">כל חידה שטעיתם בה (או פתרתם עם רמז) נכנסת לכאן וחוזרת אחרי {INTERVAL_DAYS.join(', ')} ימים — בכל פעם שפותרים אותה נקי, המרווח גדל. אחרי 4 פתרונות נקיים בימים שונים — היא "נלמדה".</p>
        </div>
        <div className="flex gap-4 text-center">
          <div><div className="label">לחזרה היום</div><div className="font-display text-2xl font-semibold text-red-300">{due.length}</div></div>
          <div><div className="label">במחברת</div><div className="font-display text-2xl font-semibold text-white">{active.length}</div></div>
          <div><div className="label">נלמדו</div><div className="font-display text-2xl font-semibold text-jade-300">{grad.length}</div></div>
        </div>
      </div>
      {!hasCurrent && (
        <div className="mt-4 rounded-xl bg-ink-850 p-4 text-sm text-ink-200">
          {active.length === 0 ? 'אין עדיין טעויות במחברת. כל חידה שתפספסו תגיע לכאן אוטומטית.' : due.length === 0 && !practiceAny ? <>אין חידות לחזרה היום — כל הכבוד! <button className="text-jade-300 underline" onClick={() => setPracticeAny(true)}>לתרגל בכל זאת את כל המחברת</button></> : 'סיימתם את החזרות של היום.'}
        </div>
      )}
      {active.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-jade-300">הצג את כל החידות במחברת ({active.length})</summary>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {active.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2 text-xs">
                <span className="truncate text-ink-100">{PUZZLES_HE[d.id]?.title ?? PUZZLES.find((q) => q.id === d.id)?.title ?? d.id} <span className="text-ink-400">· {themeLabel(d.themes[0])}</span></span>
                <span className="flex shrink-0 items-center gap-2"><span className="flex gap-0.5">{Array.from({ length: 4 }, (_, i) => <span key={i} className={clsx('h-1.5 w-3 rounded-full', i < d.box ? 'bg-jade-400' : 'bg-ink-700')} />)}</span><span className={d.dueTs <= Date.now() ? 'text-red-300' : 'text-ink-400'}>{dueLabel(d)}</span></span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
