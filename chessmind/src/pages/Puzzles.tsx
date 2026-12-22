import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Lightbulb, RotateCcw, SkipForward, Eye, CheckCircle2, XCircle, Flame, Zap } from 'lucide-react';
import puzzlesData from '../data/puzzles.json';
import { Board } from '../components/Board';
import { Button, Card, Badge, PageHeader, Tabs, Notice, Progress } from '../components/ui';
import { useProgress, themeStats } from '../store/progress';
import { themeLabel } from '../lib/insights';
import { TACTICS, tacticById, GROUP_HE, type TacticInfo } from '../data/tactics';
import { Link } from 'react-router-dom';
import { getAnalysisEngine } from '../lib/engine';
import { uciToMove } from '../lib/chess-utils';
import { playSound } from '../lib/sound';

export interface PuzzleDef { id: string; title: string; themes: string[]; fen: string; solution: string[]; mateIn: number | null; rating: number; hint: string; explanation: string; followUp?: { after: number; moves: string[]; label: string } }
const PUZZLES = puzzlesData as PuzzleDef[];
type Mode = 'rated' | 'theme' | 'streak';
type Difficulty = 'all' | 'easy' | 'medium' | 'hard';
const inDifficulty = (p: PuzzleDef, d: Difficulty) => d === 'all' || (d === 'easy' ? p.rating < 950 : d === 'medium' ? p.rating >= 950 && p.rating < 1350 : p.rating >= 1350);
type Status = 'playing' | 'checking' | 'wrong' | 'solved' | 'revealed';

export default function Puzzles() {
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('theme') ? 'theme' : 'rated');
  const [theme, setTheme] = useState(params.get('theme') ?? 'fork');
  const [difficulty, setDifficulty] = useState<Difficulty>('all');
  const s = useProgress();
  const [current, setCurrent] = useState<PuzzleDef | null>(null);
  const [runStreak, setRunStreak] = useState(0);

  const pool = useMemo(() => PUZZLES.filter((p) => (mode !== 'theme' || p.themes.includes(theme)) && inDifficulty(p, difficulty)), [mode, theme, difficulty]);

  const pickNext = useCallback((excludeId?: string) => {
    const solvedIds = new Set(useProgress.getState().attempts.filter((a) => a.solved).map((a) => a.id));
    const rating = useProgress.getState().puzzleRating;
    const candidates = pool.filter((p) => p.id !== excludeId);
    if (!candidates.length) return pool[0] ?? null;
    const fresh = candidates.filter((p) => !solvedIds.has(p.id));
    const list = fresh.length ? fresh : candidates;
    const sorted = [...list].sort((a, b) => Math.abs(a.rating - (mode === 'streak' ? 700 + runStreak * 120 : rating)) - Math.abs(b.rating - (mode === 'streak' ? 700 + runStreak * 120 : rating)));
    const top = sorted.slice(0, Math.min(3, sorted.length));
    return top[Math.floor(Math.random() * top.length)];
  }, [pool, mode, runStreak]);

  useEffect(() => { setCurrent(pickNext()); }, [mode, theme, difficulty]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = themeStats(s.attempts);
  const total = s.attempts.length;
  const acc = total ? Math.round((s.attempts.filter((a) => a.solved && !a.usedHint).length / total) * 100) : 0;
  const solvedSet = new Set(s.attempts.filter((a) => a.solved).map((a) => a.id));

  return (
    <div>
      <PageHeader eyebrow="Train" title="Puzzles" subtitle={`${PUZZLES.length} positions across ${TACTICS.length} tactic types. Every solution is verified with Stockfish — and any equally fast mate is accepted.`}
        actions={<Tabs value={mode} onChange={(m) => { setMode(m); setRunStreak(0); }} items={[{ value: 'rated', label: 'Rated' }, { value: 'theme', label: 'By theme' }, { value: 'streak', label: 'Streak' }]} />} />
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
      <div className="mb-4 flex items-center gap-2 text-sm"><span className="text-ink-400">Difficulty</span>
        <Tabs value={difficulty} onChange={setDifficulty} items={[{ value: 'all', label: 'All' }, { value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }]} />
      </div>
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        {current ? (
          <PuzzleSolver key={current.id + mode} puzzle={current} streakMode={mode === 'streak'} runStreak={runStreak}
            onResult={(ok) => { if (mode === 'streak') setRunStreak((n) => (ok ? n + 1 : 0)); }}
            onNext={() => setCurrent(pickNext(current.id))} />
        ) : <Card><Notice tone="info" title="No puzzles match this filter">Try another difficulty or theme.</Notice></Card>}
        <div className="space-y-4">
          {mode === 'streak' && (
            <Card><div className="label">Current run</div><div className="mt-2 flex items-center gap-2 font-display text-4xl font-semibold text-white"><Zap className="h-7 w-7 text-yellow-300" />{runStreak}</div><p className="mt-1 text-xs text-ink-400">Puzzles get harder as the run grows. One mistake ends the run.</p></Card>
          )}
          <Card>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div><div className="label">Rating</div><div className="mt-1 font-display text-xl font-semibold tabular-nums text-white">{s.puzzleRating}</div></div>
              <div><div className="label">Accuracy</div><div className="mt-1 font-display text-xl font-semibold tabular-nums text-white">{total ? acc + '%' : '–'}</div></div>
              <div><div className="label">Streak</div><div className="mt-1 flex items-center justify-center gap-1 font-display text-xl font-semibold text-white"><Flame className="h-4 w-4 text-orange-400" />{s.puzzleStreak}</div></div>
            </div>
            <div className="mt-4 text-xs text-ink-400">Solved {solvedSet.size} of {PUZZLES.length} unique puzzles</div>
            <Progress value={(solvedSet.size / PUZZLES.length) * 100} className="mt-1.5" />
          </Card>
          <Card>
            <div className="label mb-3">Accuracy by theme</div>
            {stats.length === 0 ? <p className="text-sm text-ink-400">Solve puzzles to see your strengths and weaknesses.</p> : (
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

function PuzzleSolver({ puzzle, onNext, onResult, streakMode, runStreak }: { puzzle: PuzzleDef; onNext: () => void; onResult: (ok: boolean) => void; streakMode: boolean; runStreak: number }) {
  const record = useProgress((s) => s.recordPuzzle);
  const [fen, setFen] = useState(puzzle.fen);
  const [ply, setPly] = useState(0);
  const [status, setStatus] = useState<Status>('playing');
  const [hintLevel, setHintLevel] = useState(0);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [offBook, setOffBook] = useState(false); // user found an alternative; continue with engine replies
  const recorded = useRef(false);
  const started = useRef(Date.now());
  const userColor = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const userMovesTotal = Math.ceil(puzzle.solution.length / 2);
  const userMovesDone = Math.ceil(ply / 2);

  const finish = (solved: boolean) => {
    if (recorded.current) return;
    recorded.current = true;
    const r = record({ id: puzzle.id, ts: Date.now(), solved, usedHint: hintLevel > 0, themes: puzzle.themes, rating: puzzle.rating, ms: Date.now() - started.current });
    setDelta(r.delta);
    if (useProgress.getState().profile.sound !== false) setTimeout(() => playSound(solved ? 'success' : 'error'), 220);
    onResult(solved && hintLevel === 0);
  };

  const playReply = (chess: Chess, uci: string, nextPly: number) => {
    setTimeout(() => {
      const m = uciToMove(chess, uci);
      if (!m) return;
      setFen(chess.fen()); setLastMove([m.from, m.to]); setPly(nextPly);
    }, 450);
  };

  const onMove = (from: string, to: string, promotion?: string): boolean => {
    if (status !== 'playing') return false;
    const chess = new Chess(fen);
    let move;
    try { move = chess.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const uci = move.from + move.to + (move.promotion ?? '');
    const expected = puzzle.solution[ply];
    const correct = !offBook && uci === expected;
    const mates = chess.isCheckmate();
    if (correct || mates) {
      setFen(chess.fen()); setLastMove([move.from, move.to]); setMessage(null);
      const nextPly = ply + 1;
      if (mates || nextPly >= puzzle.solution.length) { setStatus('solved'); setPly(nextPly); finish(true); return true; }
      setPly(nextPly);
      playReply(chess, puzzle.solution[nextPly], nextPly + 1);
      return true;
    }
    // Alternative solutions: confirm with the engine instead of rejecting outright.
    if (puzzle.mateIn || ply > 0 || offBook) {
      setFen(chess.fen()); setLastMove([move.from, move.to]); setStatus('checking');
      const remaining = userMovesTotal - userMovesDone - 1;
      getAnalysisEngine().analyse(chess.fen(), { depth: 16 }).then(async (lines) => {
        const l = lines[0];
        // Engine scores are from the opponent's perspective (they are to move).
        const okMate = puzzle.mateIn ? l && l.mate !== null && l.mate < 0 && -l.mate <= remaining : false;
        let okEval = false;
        const score = (x: typeof l) => (x?.mate != null ? (x.mate < 0 ? 10000 : -10000) : -(x?.cp ?? 0));
        if (!puzzle.mateIn) {
          const ref = new Chess(fen);
          const refMove = expected ? uciToMove(ref, expected) : null;
          if (refMove) {
            const refLine = (await getAnalysisEngine().analyse(ref.fen(), { depth: 16 }))[0];
            okEval = Boolean(l && refLine && score(l) >= score(refLine) - 60 && score(l) >= 150);
          } else okEval = Boolean(l && score(l) >= 150);
        }
        if ((okMate || okEval) && l) {
          setMessage('Good alternative — the engine confirms it works just as well.');
          setOffBook(true);
          if (ply + 1 >= puzzle.solution.length) { setStatus('solved'); finish(true); return; }
          setStatus('playing');
          playReply(chess, l.move, ply + 2);
        } else {
          setStatus('wrong'); setMessage(`${move!.san} is not the solution.`); finish(false);
        }
      }).catch(() => { setStatus('wrong'); setMessage(`${move!.san} is not the expected move (engine unavailable to check alternatives).`); finish(false); });
      return true;
    }
    setFen(chess.fen()); setLastMove([move.from, move.to]);
    setStatus('wrong'); setMessage(`${move.san} is not the solution.`); finish(false);
    return true;
  };

  const retry = () => { setFen(puzzle.fen); setPly(0); setStatus('playing'); setLastMove(null); setMessage(null); setOffBook(false); };
  const reveal = async () => {
    finish(false);
    setStatus('revealed'); setOffBook(false);
    const chess = new Chess(puzzle.fen);
    setFen(puzzle.fen); setLastMove(null);
    for (const u of puzzle.solution) {
      await new Promise((r) => setTimeout(r, 650));
      const m = uciToMove(chess, u);
      if (m) { setFen(chess.fen()); setLastMove([m.from, m.to]); }
    }
  };

  const [followPlaying, setFollowPlaying] = useState(false);
  const userMoveBadge = !offBook;
  const playFollowUp = async () => {
    if (!puzzle.followUp) return;
    setFollowPlaying(true);
    const c = new Chess(puzzle.fen);
    for (const u of puzzle.solution.slice(0, puzzle.followUp.after)) uciToMove(c, u);
    setFen(c.fen()); setLastMove(null);
    for (const san of puzzle.followUp.moves) {
      await new Promise((r) => setTimeout(r, 750));
      const m = c.move(san);
      setFen(c.fen()); setLastMove([m.from, m.to]);
    }
    setFollowPlaying(false);
  };

  const hintSquare = hintLevel >= 2 && status === 'playing' && !offBook ? puzzle.solution[ply]?.slice(0, 2) : null;
  const done = status === 'solved' || status === 'revealed';
  const sideLabel = userColor === 'w' ? 'White' : 'Black';

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
      <div className={clsx('w-full', status === 'wrong' && 'shake')} key={status === 'wrong' ? 'w' + fen : 'ok'}>
        <Board id="puzzle-board" fen={fen} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={status === 'playing' && (ply % 2 === 0)} lastMove={lastMove}
          highlights={hintSquare ? { [hintSquare]: 'rgba(56,189,248,.55)' } : {}}
          badge={lastMove && !followPlaying ? (status === 'wrong' ? { square: lastMove[1], kind: 'wrong' } : status === 'solved' || (status === 'playing' && ply > 0 && ply % 2 === 0 && userMoveBadge) ? { square: lastMove[1], kind: 'correct' } : null) : null} />
      </div>
      <div className="space-y-3">
        <Card pad={false} className="p-4">
          <div className="flex items-center justify-between"><Badge tone="blue">Rating {puzzle.rating}</Badge>{streakMode && <Badge tone="yellow">Run {runStreak}</Badge>}</div>
          <div className="mt-3 font-semibold text-white">{puzzle.title}</div>
          <div className="mt-1 flex items-center gap-2 text-sm text-ink-300">
            <span className={clsx('h-3 w-3 rounded-full ring-1 ring-ink-500', userColor === 'w' ? 'bg-white' : 'bg-ink-950')} />
            {sideLabel} to move{puzzle.mateIn ? ` — mate in ${puzzle.mateIn}` : ' — find the best move'}
          </div>
          <div className="mt-3 flex flex-wrap gap-1">{puzzle.themes.map((t) => <span key={t} className="chip text-[10px]">{themeLabel(t)}</span>)}</div>
          <div className="mt-3 text-xs text-ink-400">Move {Math.min(userMovesDone + (status === 'playing' ? 1 : 0), userMovesTotal)} of {userMovesTotal}</div>
        </Card>

        {status === 'checking' && <Notice tone="info" title="Checking your move with Stockfish…" />}
        {message && status === 'playing' && <Notice tone="success">{message}</Notice>}
        {status === 'wrong' && <Notice tone="error" title="Not quite">{message} Try again or reveal the solution.</Notice>}
        {status === 'solved' && <Notice tone="success" title={`Solved!${delta !== null ? ` ${delta >= 0 ? '+' : ''}${delta}` : ''}`}>{puzzle.explanation}</Notice>}
        {status === 'revealed' && <Notice tone="info" title="Solution">{puzzle.explanation}</Notice>}
        {(done || status === 'wrong') && puzzle.followUp && (
          <Button variant="secondary" className="w-full" loading={followPlaying} onClick={playFollowUp}>▶ {puzzle.followUp.label}</Button>
        )}
        {(done || status === 'wrong') && (() => { const t = puzzle.themes.map((x) => tacticById(x)).find(Boolean); return t ? <TacticCard t={t} compact /> : null; })()}
        {hintLevel >= 1 && status === 'playing' && <Notice tone="info" title="Hint">{puzzle.hint}{hintLevel >= 2 && ' The highlighted piece is the one to move.'}</Notice>}

        <div className="grid grid-cols-2 gap-2">
          {!done && status !== 'wrong' && <Button variant="secondary" icon={<Lightbulb className="h-4 w-4" />} onClick={() => setHintLevel((h) => Math.min(2, h + 1))} disabled={hintLevel >= 2 || offBook}>{hintLevel === 0 ? 'Hint' : 'More help'}</Button>}
          {status === 'wrong' && <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={retry}>Retry</Button>}
          {!done && <Button variant="ghost" icon={<Eye className="h-4 w-4" />} onClick={reveal}>Solution</Button>}
          {(done || status === 'wrong') && <Button className="col-span-2" icon={done ? <CheckCircle2 className="h-4 w-4" /> : <SkipForward className="h-4 w-4" />} onClick={onNext}>Next puzzle</Button>}
        </div>
        {(done || status === 'wrong') && <p className="flex items-center gap-1.5 text-[11px] text-ink-400">{status === 'solved' ? <CheckCircle2 className="h-3 w-3 text-jade-400" /> : <XCircle className="h-3 w-3 text-red-400" />}Result saved to your progress{hintLevel > 0 ? ' (hint used: half credit)' : ''}.</p>}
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
        <Link to={`/tactics#${t.id}`} className="text-xs text-jade-300 hover:underline">כל הטקטיקות ←</Link>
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
