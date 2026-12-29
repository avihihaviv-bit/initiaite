// The puzzles lobby and the full-screen session it opens. The address says which session is open
// (?mode=rated|streak|rush|review or ?theme=...), so links and the phone's back button work.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { Flame, Heart, NotebookPen, Timer, Trophy, Zap } from 'lucide-react';
import { ALL_PUZZLES, type Puzzle } from '../data/puzzles';
import { PUZZLES_HE } from '../data/puzzles-he';
import { TACTICS, tacticById, GROUP_HE, type TacticInfo } from '../data/tactics';
import { Board } from '../components/Board';
import { Seg } from '../components/BotLobby';
import { PuzzleRoom } from '../components/PuzzleRoom';
import { Button, Progress } from '../components/ui';
import { inDifficulty, pickPuzzle, type Difficulty } from '../lib/puzzlelogic';
import { reviewDeck, dueLabel, duePuzzles, INTERVAL_DAYS } from '../lib/srs';
import { themeLabel } from '../lib/insights';
import { useProgress, themeStats } from '../store/progress';

type Mode = 'rated' | 'theme' | 'streak' | 'rush' | 'review';
const RUSH_SECONDS = 180, RUSH_LIVES = 3;
const RUSH_BEST = 'chessmind-rush-best', STREAK_BEST = 'cm-streak-best', DIFF_KEY = 'cm-puzzle-difficulty';
const readBest = (k: string) => Number(localStorage.getItem(k) ?? 0) || 0;
const byId = new Map(ALL_PUZZLES.map((p) => [p.id, p]));
const loadDiff = (): Difficulty => { const d = localStorage.getItem(DIFF_KEY); return d === 'easy' || d === 'medium' || d === 'hard' ? d : 'auto'; };

export default function Puzzles() {
  const [params, setParams] = useSearchParams();
  const [difficulty, setDiff] = useState<Difficulty>(loadDiff);
  const theme = params.get('theme'); const m = params.get('mode');
  const mode: Mode | null = theme && tacticById(theme) && ALL_PUZZLES.some((p) => p.themes.includes(theme)) ? 'theme' : m === 'rated' || m === 'streak' || m === 'rush' || m === 'review' ? m : null;
  const setDifficulty = (d: Difficulty) => { setDiff(d); localStorage.setItem(DIFF_KEY, d); };
  const pickRated = () => { const s = useProgress.getState(); return pickPuzzle(ALL_PUZZLES.filter((p) => inDifficulty(p, difficulty)), { target: s.puzzleRating, seen: new Set(), attempts: s.attempts })!; };
  // The board on the lobby is the puzzle that really opens.
  const preview = useMemo(pickRated, [difficulty, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (mode) return <Session key={mode + (theme ?? '') + (params.get('all') ?? '')} mode={mode} theme={theme} all={params.get('all') === '1'} difficulty={difficulty} first={mode === 'rated' ? preview : null} onExit={() => setParams({})} />;
  return <Lobby preview={preview} difficulty={difficulty} setDifficulty={setDifficulty} open={(p) => setParams(p)} />;
}

// ---------------------------------------------------------------- session

function Session({ mode, theme, all, difficulty, first, onExit }: { mode: Mode; theme: string | null; all: boolean; difficulty: Difficulty; first: Puzzle | null; onExit: () => void }) {
  const rating = useProgress((s) => s.puzzleRating); const streak = useProgress((s) => s.puzzleStreak);
  const seen = useRef(new Set<string>());
  // The review list is fixed when the session starts, so solving one never reshuffles the rest.
  const [queue] = useState(() => { const a = useProgress.getState().attempts; return (all ? reviewDeck(a).filter((d) => !d.graduated) : duePuzzles(a)).map((d) => byId.get(d.id)).filter((p): p is Puzzle => Boolean(p)); });
  const pool = useMemo(() => ALL_PUZZLES.filter((p) => (mode === 'theme' ? p.themes.includes(theme!) : mode !== 'rated' || inDifficulty(p, difficulty))), [mode, theme, difficulty]);
  const pick = (score: number, round: number): Puzzle | null => {
    if (mode === 'review') return queue[round] ?? null;
    const s = useProgress.getState();
    const target = mode === 'streak' ? 420 + score * 35 : mode === 'rush' ? 380 + score * 25 : s.puzzleRating;
    const p = round === 0 && first ? first : pickPuzzle(pool, { target, seen: seen.current, attempts: s.attempts });
    if (p) seen.current.add(p.id);
    return p;
  };
  const [st, setSt] = useState(() => ({ round: 0, puzzle: pick(0, 0), score: 0, lives: RUSH_LIVES, over: false, ended: false }));
  const [now, setNow] = useState(Date.now);
  const [endsAt, setEndsAt] = useState(() => Date.now() + RUSH_SECONDS * 1000);
  const [best, setBest] = useState(() => readBest(mode === 'rush' ? RUSH_BEST : STREAK_BEST));
  const startBest = useRef(best);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const next = (score = st.score) => { const round = st.round + 1; const puzzle = pick(score, round); setSt((s) => ({ ...s, score, ended: false, round, puzzle })); };
  const saveBest = (score: number) => { if (score > best) { setBest(score); localStorage.setItem(mode === 'rush' ? RUSH_BEST : STREAK_BEST, String(score)); } };
  const onResult = (ok: boolean) => {
    if (st.over) return;
    if (mode === 'streak') { const score = ok ? st.score + 1 : st.score; if (ok) saveBest(score); setSt((s) => ({ ...s, score, ended: !ok })); }
    if (mode === 'rush') {
      const score = st.score + (ok ? 1 : 0); const lives = st.lives - (ok ? 0 : 1);
      saveBest(score); setSt((s) => ({ ...s, score, lives }));
      timer.current = window.setTimeout(() => (lives <= 0 ? setSt((s) => ({ ...s, over: true })) : next(score)), ok ? 600 : 1500);
    }
  };
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  useEffect(() => { if (mode !== 'rush' || st.over) return; const t = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(t); }, [mode, st.over]);
  useEffect(() => { if (mode === 'rush' && left === 0 && !st.over) { window.clearTimeout(timer.current); setSt((s) => ({ ...s, over: true })); } }, [mode, left, st.over]);
  const restart = () => { window.clearTimeout(timer.current); startBest.current = best; seen.current.clear(); setEndsAt(Date.now() + RUSH_SECONDS * 1000); setNow(Date.now()); const puzzle = pick(0, st.round + 1); setSt((s) => ({ ...s, round: s.round + 1, puzzle, score: 0, lives: RUSH_LIVES, over: false, ended: false })); };

  const last = useRef(st.puzzle); if (st.puzzle) last.current = st.puzzle;
  const reviewOver = mode === 'review' && !st.puzzle;
  // Nothing to show behind the end card when a review session opens empty: say so on the plain page.
  if (!last.current) return <div dir="rtl" className="max-w-lg"><h1 className="h-display text-2xl text-white">אין חידות לחזרה היום</h1><p className="mt-2 text-ink-200">חידות שתפספסו יחכו לכם כאן ויחזרו ביום הנכון.</p><Button className="mt-4" onClick={onExit}>לכל החידות</Button></div>;

  const stats = mode === 'rush' ? <><span dir="ltr" className={clsx('text-xl', left <= 20 && 'text-red-400')}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span><span className="text-xl text-jade-300" aria-label="נפתרו">{st.score}</span><span className="flex gap-0.5" aria-label={`${st.lives} חיים`}>{Array.from({ length: RUSH_LIVES }, (_, i) => <Heart key={i} className={clsx('h-4 w-4', i < st.lives ? 'fill-red-500 text-red-500' : 'text-ink-500')} />)}</span></>
    : mode === 'streak' ? <span className="flex items-center gap-1.5"><Zap className="h-5 w-5 fill-yellow-300 text-yellow-300" />רצף {st.score}</span>
      : mode === 'review' ? <span>חזרה {Math.min(st.round + 1, queue.length)} מתוך {queue.length}</span>
        : <><span>{mode === 'theme' ? tacticById(theme!)!.he : `דירוג ${rating}`}</span>{streak > 1 && <span className="flex items-center gap-1"><Flame className="h-4 w-4 text-orange-400" />{streak}</span>}</>;
  const overlay = st.over ? (
    <>
      <Trophy className="mx-auto h-12 w-12 text-yellow-300" />
      <div className="mt-3 text-ink-200">{st.lives <= 0 ? 'שלוש טעויות. הריצה נגמרה.' : 'הזמן נגמר!'}</div>
      <div className="font-display text-5xl font-semibold text-white">{st.score}</div>
      <p className="mt-1 text-ink-200">{st.score > startBest.current ? 'שיא אישי חדש!' : `השיא שלכם: ${best}`}</p>
      <div className="mt-5 grid gap-2.5"><Button size="lg" onClick={restart}>עוד ריצה</Button><Button variant="ghost" onClick={onExit}>לכל החידות</Button></div>
    </>
  ) : reviewOver ? (
    <><NotebookPen className="mx-auto h-12 w-12 text-jade-300" /><div className="mt-3 font-display text-2xl font-semibold text-white">סיימתם את החזרה</div><p className="mt-1 text-ink-200">{queue.length} חידות. מה שטעיתם בו יחזור מחר.</p><Button size="lg" className="mt-5 w-full" onClick={onExit}>לכל החידות</Button></>
  ) : null;
  return <PuzzleRoom puzzle={last.current} round={st.round} stats={stats} onExit={onExit} timed={mode === 'rush'} overlay={overlay} onResult={onResult}
    onNext={() => next(st.ended ? 0 : st.score)} nextLabel={st.ended ? 'רצף חדש' : mode === 'review' && st.round + 1 >= queue.length ? 'סיום' : undefined} />;
}

// ---------------------------------------------------------------- lobby

function Lobby({ preview, difficulty, setDifficulty, open }: { preview: Puzzle; difficulty: Difficulty; setDifficulty: (d: Difficulty) => void; open: (p: Record<string, string>) => void }) {
  const s = useProgress();
  const deck = useMemo(() => reviewDeck(s.attempts), [s.attempts]);
  const active = deck.filter((d) => !d.graduated); const due = active.filter((d) => d.dueTs <= Date.now());
  const stats = useMemo(() => themeStats(s.attempts), [s.attempts]);
  const solved = useMemo(() => new Set(s.attempts.filter((a) => a.solved).map((a) => a.id)).size, [s.attempts]);
  const white = preview.fen.split(' ')[1] === 'w';
  return (
    <div dir="rtl" className="space-y-6">
      <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="keep-white flex items-center gap-4 overflow-hidden rounded-3xl bg-[#4b7a33] p-4 text-[#fff] sm:gap-6 sm:p-5">
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => open({ mode: 'rated' })} className="pointer-events-auto w-[42%] max-w-[230px] shrink-0 overflow-hidden rounded-lg"><div className="pointer-events-none"><Board id="pz-preview" fen={preview.fen} orientation={white ? 'white' : 'black'} fit={false} coords={false} allowMoves={false} sounds={false} /></div></button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight text-[#fff] sm:text-4xl">חידות</h1>
            <p className="mt-1 text-[15px] leading-snug">{white ? 'לבן' : 'שחור'} משחק. {preview.mateIn ? `מט ב־${preview.mateIn}.` : 'מה המהלך הטוב ביותר?'}</p>
            <button type="button" onClick={() => open({ mode: 'rated' })} className="mt-4 h-12 rounded-xl bg-[#fff] px-6 text-base font-bold text-[#15191a] shadow-lg transition active:scale-[.97]">פתרו עכשיו</button>
          </div>
        </section>
        <div className="grid gap-2">
          <ModeRow icon={<Timer />} title="ריצת זמן" text="3 דקות, 3 טעויות" value={readBest(RUSH_BEST)} unit="שיא" onClick={() => open({ mode: 'rush' })} />
          <ModeRow icon={<Zap />} title="רצף" text="נעשה קשה יותר. טעות אחת מסיימת" value={readBest(STREAK_BEST)} unit="שיא" onClick={() => open({ mode: 'streak' })} />
          <ModeRow icon={<NotebookPen />} title="מחברת טעויות" text={due.length ? 'חידות שטעיתם בהן מחכות' : active.length ? 'אין חזרה להיום. אפשר לתרגל הכול' : 'עוד אין טעויות לחזור עליהן'} value={due.length || active.length} unit={due.length ? 'להיום' : 'במחברת'} disabled={!active.length} onClick={() => open(due.length ? { mode: 'review' } : { mode: 'review', all: '1' })} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div><div className="mb-1.5 text-sm font-medium text-ink-200">רמת הקושי</div><Seg label="רמת הקושי" value={difficulty} onChange={setDifficulty} items={[{ v: 'auto', l: 'לפי הדירוג שלי' }, { v: 'easy', l: 'קל' }, { v: 'medium', l: 'בינוני' }, { v: 'hard', l: 'קשה' }]} /></div>
        <div className="self-end"><div className="mb-2 flex flex-wrap justify-between gap-x-4 text-sm text-ink-200"><span>דירוג חידות <b className="text-white">{s.puzzleRating}</b></span><span>נפתרו <b className="text-white">{solved}</b> מתוך {ALL_PUZZLES.length}</span></div><Progress value={(solved / ALL_PUZZLES.length) * 100} /></div>
      </div>
      <section>
        <h2 className="font-display text-xl font-semibold text-white">תרגול לפי נושא</h2>
        <div className="mt-3 space-y-4">
          {(['mate', 'tactic', 'defence', 'endgame'] as TacticInfo['group'][]).map((g) => (
            <div key={g}>
              <h3 className="mb-1.5 text-sm font-medium text-ink-200">{GROUP_HE[g]}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {TACTICS.filter((t) => t.group === g).map((t) => {
                  const n = ALL_PUZZLES.filter((p) => p.themes.includes(t.id)).length; const st = stats.find((x) => x.theme === t.id);
                  return n > 0 && (
                    <button key={t.id} type="button" onClick={() => open({ theme: t.id })} className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-ink-850 px-3 py-2 text-start transition hover:bg-ink-700 active:scale-[.98]">
                      <span className="text-[15px] font-medium leading-tight text-white">{t.he}</span>
                      {st ? <span className={clsx('shrink-0 text-sm font-semibold tabular-nums', st.accuracy >= 60 ? 'text-jade-300' : 'text-yellow-300')}>{st.accuracy}%</span> : <span className="shrink-0 text-sm tabular-nums text-ink-300">{n}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      {active.length > 0 && (
        <details className="rounded-2xl bg-ink-850 p-4">
          <summary className="cursor-pointer font-semibold text-white">מה יש במחברת הטעויות ({active.length})</summary>
          <p className="mt-2 text-sm text-ink-200">חידה שטעיתם בה חוזרת אחרי {INTERVAL_DAYS.join(', ')} ימים. אחרי 4 פתרונות נקיים בימים שונים היא יוצאת מהמחברת.</p>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">{active.map((d) => <li key={d.id} className="flex justify-between gap-3 border-b border-ink-700 py-2 text-sm"><span className="truncate text-ink-100">{PUZZLES_HE[d.id]?.title ?? byId.get(d.id)?.title ?? themeLabel(d.themes[0])}</span><span className={d.dueTs <= Date.now() ? 'shrink-0 text-red-300' : 'shrink-0 text-ink-300'}>{dueLabel(d)}</span></li>)}</ul>
        </details>
      )}
    </div>
  );
}

function ModeRow({ icon, title, text, value, unit, ...rest }: { icon: ReactNode; title: string; text: string; value: number; unit: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-ink-800 px-4 py-2 text-start transition hover:bg-ink-700 active:scale-[.99] disabled:pointer-events-none disabled:opacity-60">
      <span className="text-jade-300 [&>svg]:h-6 [&>svg]:w-6">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block font-semibold text-white">{title}</span><span className="block truncate text-sm text-ink-200">{text}</span></span>
      {value > 0 && <span className="shrink-0 text-center"><span className="block font-display text-xl font-semibold leading-none text-white">{value}</span><span className="text-xs text-ink-200">{unit}</span></span>}
    </button>
  );
}
