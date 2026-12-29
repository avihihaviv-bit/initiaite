// State of one puzzle being solved. Every delayed step (opponent reply, engine check, auto-play) carries a
// token; anything the player does cancels the ones still pending, so they can never land on a newer position.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { useProgress } from '../store/progress';
import { getAnalysisEngine } from './engine';
import { uciToMove } from './chess-utils';
import { playSound } from './sound';
import { judge, scoreOf, fmtScore } from './puzzlelogic';
import type { Puzzle, PuzzleDef } from '../data/puzzles';

export interface Step { san: string; from: string; to: string; fen: string }
/** reply = the opponent is about to answer; soft = good but not best, about to be taken back. */
export type PuzzleStatus = 'playing' | 'reply' | 'checking' | 'soft' | 'wrong' | 'solved' | 'revealed';
const DEPTH = 14;

const toSteps = (fen: string, moves: string[], uci = true): Step[] => {
  const c = new Chess(fen); const out: Step[] = [];
  for (const u of moves) { const m = uci ? uciToMove(c, u) : c.move(u); if (!m) break; out.push({ san: m.san, from: m.from, to: m.to, fen: c.fen() }); }
  return out;
};

export function usePuzzle(puzzle: PuzzleDef, onResult?: (solved: boolean, ms: number) => void) {
  const solution = useMemo(() => toSteps(puzzle.fen, puzzle.solution), [puzzle]);
  const [track, setTrack] = useState<Step[]>([]); // the moves on the board
  const [cursor, setCursor] = useState<number | null>(null); // looking back after the end; null = last move
  const [status, setStatus] = useState<PuzzleStatus>('playing');
  const [offBook, setOffBook] = useState(false); // following an equally good line that isn't the stored one
  const [hint, setHint] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [threat, setThreat] = useState<[string, string] | null>(null); // the reply that refutes a wrong move
  const [delta, setDelta] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const token = useRef(0); const recorded = useRef(false); const usedHint = useRef(false);
  const started = useRef(Date.now());
  const best = useRef<{ key: string; score: Promise<number> } | null>(null);

  const userColor = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const total = Math.ceil(puzzle.solution.length / 2);
  const done = status === 'solved' || status === 'revealed';
  const at = cursor ?? track.length;
  const fen = at ? track[at - 1].fen : puzzle.fen;
  const setup = (puzzle as Puzzle).lastMove;
  const lastMove: [string, string] | null = at ? [track[at - 1].from, track[at - 1].to] : setup ? [setup.slice(0, 2), setup.slice(2, 4)] : null;
  const expected = !offBook ? solution[track.length] : undefined;

  const cancel = () => ++token.current;
  const later = (ms: number, fn: () => void) => { const t = token.current; window.setTimeout(() => { if (t === token.current) fn(); }, ms); };
  useEffect(() => () => { token.current++; if (best.current) getAnalysisEngine().stop(); }, []);

  /** Score of the best play here, for the player. Started when the turn begins, so a check is quick. */
  const bestScore = () => {
    const key = fen + (expected ? 'x' : '');
    if (best.current?.key !== key) {
      const eng = getAnalysisEngine();
      best.current = { key, score: eng.analyse(expected ? expected.fen : fen, { depth: DEPTH }).then((l) => (expected ? -scoreOf(l[0]) : scoreOf(l[0]))) };
      best.current.score.catch(() => undefined);
    }
    return best.current.score;
  };
  useEffect(() => { if (status === 'playing' && !puzzle.mateIn) bestScore(); }, [status, track.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (solved: boolean) => {
    if (!solved) setFailed(true);
    if (useProgress.getState().profile.sound !== false) window.setTimeout(() => playSound(solved ? 'success' : 'error'), 200);
    if (recorded.current) return;
    recorded.current = true;
    const ms = Date.now() - started.current;
    const r = useProgress.getState().recordPuzzle({ id: puzzle.id, ts: Date.now(), solved, usedHint: usedHint.current, themes: puzzle.themes, rating: puzzle.rating, ms, ...(solved ? {} : { failMove: Math.floor(track.length / 2) + 1 }) });
    setDelta(r.delta);
    onResult?.(solved, ms);
  };
  const win = () => { setStatus('solved'); setHint(0); finish(true); };
  const reply = (line: Step[], next: Step | undefined, text: string) => {
    setStatus('reply'); setHint(0); setNote(text);
    later(550, () => { if (!next) { win(); return; } setTrack([...line, next]); setStatus('playing'); });
  };

  const onMove = (from: string, to: string, promotion?: string): boolean => {
    if (status !== 'playing') return false;
    const c = new Chess(fen); let m;
    try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const ply = track.length; const line = [...track, { san: m.san, from: m.from, to: m.to, fen: c.fen() }];
    cancel(); setTrack(line); setNote(null);
    if (c.isCheckmate()) { win(); return true; }
    if (expected && c.fen() === expected.fen) {
      if (ply + 1 >= solution.length) win(); else reply(line, solution[ply + 1], 'נכון!');
      return true;
    }
    setStatus('checking');
    const t = token.current;
    const mateLeft = puzzle.mateIn ? total - ply / 2 - 1 : null;
    const wrong = (why: string) => { setStatus('wrong'); setNote(why); finish(false); };
    (async () => {
      const score = mateLeft === null ? await bestScore() : null;
      const l = (await getAnalysisEngine().analyse(c.fen(), { depth: DEPTH }))[0];
      if (t !== token.current) return;
      const v = judge(l, score, mateLeft);
      if (v === 'accept') {
        setOffBook(true);
        if (ply + 1 >= solution.length) { setNote('מצאתם דרך אחרת, ו־Stockfish מאשר שהיא טובה באותה מידה.'); win(); } else reply(line, toSteps(c.fen(), [l.move])[0], 'מהלך אחר שטוב באותה מידה!');
      } else if (v === 'soft') {
        setStatus('soft'); setNote(puzzle.mateIn ? `${m.san} טוב, אבל יש מט מהיר יותר. נסו שוב.` : `${m.san} טוב, אבל יש מהלך חזק יותר. נסו שוב.`);
        later(1500, () => { setTrack(track); setStatus('playing'); });
      } else {
        const r = l && toSteps(c.fen(), [l.move])[0];
        if (r) setThreat([r.from, r.to]);
        const mine = -scoreOf(l);
        wrong(!r ? `אחרי ${m.san} המשחק נגמר בתיקו.` : mine <= -9000 ? `אחרי ${m.san} היריב עונה ${r.san} ומגיע למט.` : `אחרי ${m.san} היריב עונה ${r.san}. ההערכה שלכם: ${fmtScore(mine)}.`);
      }
    })().catch(() => { if (t === token.current) wrong(`${m.san} הוא לא הפתרון. המנוע לא זמין, אז אי אפשר לבדוק חלופות.`); });
    return true;
  };

  /** Take back the wrong move and try again from the same position. */
  const retry = () => { if (status !== 'wrong') return; cancel(); setTrack(track.slice(0, -1)); setThreat(null); setNote(null); setStatus('playing'); };
  const play = (steps: Step[], from: number) => {
    cancel(); setTrack(steps); setCursor(from);
    const step = (n: number) => later(800, () => { setCursor(n >= steps.length ? null : n); if (n < steps.length) step(n + 1); });
    if (from < steps.length) step(from + 1);
  };
  const reveal = () => {
    if (done) return;
    const from = offBook ? 0 : status === 'wrong' || status === 'checking' || status === 'soft' ? track.length - 1 : track.length;
    setStatus('revealed'); setThreat(null); setNote(null); setHint(0); setOffBook(false); finish(false);
    play(solution, from);
  };
  const showSolution = () => play(solution, 0);
  const showFollowUp = () => { const f = puzzle.followUp; if (!f) return; const head = solution.slice(0, f.after); play([...head, ...toSteps(head.length ? head[head.length - 1].fen : puzzle.fen, f.moves, false)], f.after); };
  const go = (n: number) => { if (!done) return; cancel(); setCursor(n >= track.length ? null : Math.max(0, n)); };
  const nextHint = () => { usedHint.current = true; setHint((h) => Math.min(3, h + 1)); };

  return { puzzle, solution, track, at, fen, lastMove, status, done, offBook, hint, note, threat, delta, failed, usedHint: usedHint.current, userColor, total, expected, canHint: status === 'playing' && Boolean(expected) && hint < 3, moveNo: Math.min(total, Math.floor(track.length / 2) + 1), onMove, retry, reveal, showSolution, showFollowUp, go, nextHint };
}
export type PuzzleState = ReturnType<typeof usePuzzle>;
