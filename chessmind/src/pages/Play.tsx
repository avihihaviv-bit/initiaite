import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Bot } from 'lucide-react';
import { MaterialStrip } from '../components/Board';
import { Button, PageHeader, Spinner } from '../components/ui';
import { GameReviewView } from '../components/GameReview';
import { GameRoom } from '../components/GameRoom';
import { BotLobby, type Aids } from '../components/BotLobby';
import { BOT_LEVELS, BOT_STYLES, LEGACY_BOT, getAnalysisEngine, getPlayEngine, type BotLevel, type BotStyle } from '../lib/engine';
import { uciToMove, uciToSan, validateFen } from '../lib/chess-utils';
import { hangingSquares, PIECE_HE, VALUE } from '../lib/scan';
import { TIME_CONTROLS, useClock, type TimeControl } from '../components/Clock';
import { botDelay, clearActive, loadActive, loadBotSeconds, saveActive, saveBotSeconds, type BotSeconds } from '../lib/activegame';
import { errorTagsOf } from '../lib/coach';
import { useProgress, type GameRecord } from '../store/progress';

type Phase = 'setup' | 'playing' | 'over' | 'review';

/** A move the blunder guard stopped: what it would hang, so the player can decide. */
interface Pending { from: string; to: string; promotion?: string; msg: string }

/** Warnings for a candidate move, all computed with chess.js on the real position. */
export function blunderWarning(before: Chess, from: string, to: string, promotion?: string): string | null {
  const me = before.turn();
  const next = new Chess(before.fen());
  let m; try { m = next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return null; }
  if (next.isGameOver()) return null;
  // 1. Does it allow mate in one?
  for (const r of next.moves({ verbose: true })) { const t = new Chess(next.fen()); t.move(r.san); if (t.isCheckmate()) return `אחרי ${m.san} ליריב יש מט במהלך אחד: ${r.san}.`; }
  // 2. Does it leave a piece (knight or more) that was safe en prise?
  const was = new Set(hangingSquares(before.fen(), me));
  const now = hangingSquares(next.fen(), me).filter((sq) => !was.has(sq) || sq === m.to);
  const big = now.map((sq) => ({ sq, p: next.get(sq as never) as { type: string } })).filter((x) => x.p && VALUE[x.p.type] >= 3).sort((a, b) => VALUE[b.p.type] - VALUE[a.p.type])[0];
  if (big && !(m.captured && VALUE[m.captured] >= VALUE[big.p.type])) return `אחרי ${m.san} אין מספיק הגנה על ה${PIECE_HE[big.p.type]} ב־${big.sq} — היריב יכול לזכות בכלי.`;
  return null;
}

const replay = (moves: string[], startFen?: string) => { const c = new Chess(startFen); for (const m of moves) c.move(m); return c; };

export default function Play() {
  const [params] = useSearchParams();
  const rawLevel = params.get('level') ?? ''; const initialLevel: BotLevel = rawLevel in BOT_LEVELS ? (rawLevel as BotLevel) : LEGACY_BOT[rawLevel] ?? 'b400';
  const [level, setLevel] = useState<BotLevel>(initialLevel);
  const [style, setStyle] = useState<BotStyle>('balanced');
  const rawFen = params.get('fen');
  const paramFen = rawFen && validateFen(rawFen).ok ? rawFen : undefined;
  const [startFen, setStartFen] = useState(paramFen); // the running game's start; a resumed game brings its own
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>(paramFen ? (paramFen.split(' ')[1] as 'w' | 'b') : 'w');
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[0]);
  const [pace, setPaceState] = useState<BotSeconds>(loadBotSeconds);
  const setPace = (s: BotSeconds) => { setPaceState(s); saveBotSeconds(s); };
  const [guard, setGuard] = useState(() => localStorage.getItem('cm-guard') !== '0');
  const [danger, setDanger] = useState(() => localStorage.getItem('cm-danger') === '1');
  const aids: Aids = { guard, danger, setGuard: (v) => { setGuard(v); localStorage.setItem('cm-guard', v ? '1' : '0'); }, setDanger: (v) => { setDanger(v); localStorage.setItem('cm-danger', v ? '1' : '0'); } };
  const [pending, setPending] = useState<Pending | null>(null);
  const [hint, setHint] = useState<{ uci: string; san: string } | null>(null);
  const [hints, setHints] = useState(0);
  const [hintBusy, setHintBusy] = useState(false);
  const [guardStops, setGuardStops] = useState(0);
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [phase, setPhase] = useState<Phase>('setup');
  const [game, setGame] = useState(() => new Chess(startFen));
  const [think, setThink] = useState<{ ms: number; id: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; outcome: GameRecord['outcome'] } | null>(null);
  const [gameId, setGameId] = useState('');
  const [saved, setSaved] = useState(() => validSaved());
  const [kick, setKick] = useState(0); // bumped after a game starts, so the bot's first turn sees the new settings
  const token = useRef(0);
  const skip = useRef<() => void>(() => undefined);
  const cancelBot = () => { token.current++; setThink(null); };

  const finish = useCallback((g: Chess, resigned = false, flagged?: 'w' | 'b') => {
    let res: GameRecord['result'] = '*';
    let outcome: GameRecord['outcome'] = 'abandoned';
    let text = '';
    if (resigned) { res = userColor === 'w' ? '0-1' : '1-0'; outcome = 'loss'; text = 'נכנעתם.'; }
    else if (flagged) { res = flagged === 'w' ? '0-1' : '1-0'; outcome = flagged === userColor ? 'loss' : 'win'; text = outcome === 'win' ? 'לבוט נגמר הזמן — ניצחתם!' : 'נגמר לכם הזמן.'; }
    else if (g.isCheckmate()) {
      const winner = g.turn() === 'w' ? 'b' : 'w';
      res = winner === 'w' ? '1-0' : '0-1'; outcome = winner === userColor ? 'win' : 'loss';
      text = outcome === 'win' ? 'מט — ניצחתם!' : 'מט — הבוט ניצח.';
    } else if (g.isDraw()) {
      res = '1/2-1/2'; outcome = 'draw';
      text = g.isStalemate() ? 'פט — תיקו.' : g.isThreefoldRepetition() ? 'תיקו בחזרה משולשת.' : g.isInsufficientMaterial() ? 'תיקו — אין מספיק חומר למט.' : 'תיקו לפי חוק 50 המהלכים.';
    }
    const id = 'g' + Date.now();
    setGameId(id);
    setResult({ text, outcome });
    setPhase('over');
    clock.stop(); clearActive();
    if (g.history().length >= 2 || resigned) {
      g.header('White', userColor === 'w' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Black', userColor === 'b' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Result', res);
      useProgress.getState().recordGame({ id, ts: Date.now(), pgn: g.pgn(), sanMoves: g.history(), result: res, userColor, bot: BOT_LEVELS[level].label + (style !== 'balanced' && !BOT_LEVELS[level].elo ? ` · ${BOT_STYLES[style].he}` : ''), botElo: BOT_LEVELS[level].approxElo, outcome, ...(startFen ? { startFen } : {}), ...(hints || guardStops ? { assists: { hints, guardStops } } : {}) });
    }
  }, [userColor, level, style, hints, guardStops, startFen]); // eslint-disable-line react-hooks/exhaustive-deps

  const botTurn = useCallback(async (g: Chess) => {
    const my = ++token.current;
    setError(null);
    const t0 = performance.now();
    const wait = botDelay(pace, tc.base ? leftRef.current[g.turn()] : undefined);
    const skipped = new Promise<void>((r) => { skip.current = r; });
    setThink({ ms: wait, id: my });
    try {
      const uci = await getPlayEngine().botMove(g.fen(), level, BOT_LEVELS[level].elo ? 'balanced' : style, { history: g.history(), startFen });
      if (my !== token.current) return;
      await Promise.race([skipped, new Promise((r) => setTimeout(r, Math.max(0, wait - (performance.now() - t0))))]);
      if (my !== token.current) return;
      const next = replay(g.history(), startFen);
      if (!uci || !uciToMove(next, uci)) throw new Error('המנוע לא החזיר מהלך חוקי.');
      setGame(next); clock.moved(g.turn());
      if (next.isGameOver()) finish(next);
    } catch (e) { if (my === token.current) setError((e as Error).message); }
    finally { if (my === token.current) setThink(null); }
  }, [level, style, finish, pace, tc, startFen]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (g: Chess, color: 'w' | 'b', fen: string | undefined, used: { hints: number; guardStops: number }) => {
    cancelBot();
    setStartFen(fen); setUserColor(color); setGame(g); setResult(null); setError(null); setHint(null); setPending(null);
    setHints(used.hints); setGuardStops(used.guardStops); setPhase('playing');
    setKick((k) => k + 1);
  };
  const start = () => {
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const fen = phase === 'over' ? startFen : paramFen; // a rematch keeps the same starting position
    const g = new Chess(fen);
    begin(g, color, fen, { hints: 0, guardStops: 0 });
    clock.reset(tc, g.turn());
  };
  const resume = () => {
    const r = validSaved();
    if (!r) { setSaved(null); return; }
    const s = r.saved; const t = TIME_CONTROLS.find((x) => x.id === s.tc) ?? TIME_CONTROLS[0];
    setLevel(s.level as BotLevel); setStyle(s.style as BotStyle); setTc(t); setColorChoice(s.userColor);
    begin(r.game, s.userColor, s.startFen, s);
    clock.reset(t, r.game.turn());
    if (t.base && s.left) clock.sync(s.left, r.game.turn());
  };
  useEffect(() => { if (kick && game.turn() !== userColor) botTurn(game); }, [kick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { token.current++; }, []);

  const clock = useClock((side) => { cancelBot(); finish(gameRef.current, false, side); });
  const gameRef = useRef(game); gameRef.current = game;
  const leftRef = useRef(clock.left); leftRef.current = clock.left; // live value for botTurn, which outlives a render

  // Keep the unfinished game after every move, so leaving the page or refreshing never loses it.
  const snapshot = () => {
    if (phase === 'playing' && game.history().length && !game.isGameOver()) saveActive({ v: 1, moves: game.history(), startFen, level, style, userColor, tc: tc.id, left: tc.base ? clock.left : undefined, hints, guardStops });
  };
  useEffect(snapshot, [game, phase, hints, guardStops]); // eslint-disable-line react-hooks/exhaustive-deps
  const exit = () => { snapshot(); cancelBot(); clock.stop(); setPhase('setup'); setStartFen(paramFen); setSaved(validSaved()); };

  const playMove = (from: string, to: string, promotion?: string) => {
    const next = replay(game.history(), startFen);
    try { next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setGame(next); setHint(null); setPending(null); clock.moved(game.turn());
    if (next.isGameOver()) finish(next); else botTurn(next);
    return true;
  };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (phase !== 'playing' || think || game.turn() !== userColor || pending) return false;
    if (guard) {
      const w = blunderWarning(game, from, to, promotion);
      if (w) { setPending({ from, to, promotion, msg: w }); setGuardStops((n) => n + 1); return false; }
    }
    return playMove(from, to, promotion);
  };
  const askHint = async () => {
    setHintBusy(true); setError(null);
    const fen = game.fen();
    try {
      const l = (await getAnalysisEngine().analyse(fen, { depth: 12 }))[0];
      if (l && gameRef.current.fen() === fen) { setHint({ uci: l.move, san: uciToSan(fen, l.move) }); setHints((n) => n + 1); }
    } catch (e) { setError((e as Error).message); } finally { setHintBusy(false); }
  };
  /** Back to your previous turn. Works while the bot is still thinking too. */
  const takeBack = () => {
    cancelBot();
    const next = replay(game.history(), startFen);
    next.undo();
    if (next.turn() !== userColor) next.undo();
    setGame(next); setHint(null); setPending(null); setError(null);
    if (!next.history().length) clearActive();
    if (tc.base) clock.sync(clock.left, userColor);
  };

  if (phase === 'review') {
    return (
      <div>
        <div dir="rtl"><PageHeader title={`אתם נגד בוט ${BOT_LEVELS[level].label}`} subtitle={result?.text} actions={<Button onClick={exit}>משחק חדש</Button>} /></div>
        <GameReviewView sanMoves={game.history()} startFen={startFen} userColor={userColor} orientation={userColor === 'w' ? 'white' : 'black'}
          onReviewed={(r) => useProgress.getState().updateGame(gameId, { accuracy: r.accuracy[userColor], blunders: r.counts[userColor].blunder, mistakes: r.counts[userColor].mistake, errorTags: errorTagsOf(r, userColor) })} />
      </div>
    );
  }
  if (phase === 'setup') {
    return <BotLobby {...{ level, setLevel, style, setStyle, tc, setTc, pace, setPace, aids }} color={colorChoice} setColor={setColorChoice} customStart={Boolean(paramFen)} onStart={start} saved={saved?.saved ?? null} onResume={resume} />;
  }
  return (
    <GameRoom {...{ game, level, userColor, think, onMove, pending, hint, hints, hintBusy, result, error, pace, setPace, aids }} playing={phase === 'playing'}
      onSkip={() => skip.current()} onPendingBack={() => setPending(null)} onPendingPlay={() => pending && playMove(pending.from, pending.to, pending.promotion)}
      onHint={askHint} onUndo={takeBack} onResign={() => { cancelBot(); finish(game, true); }} onExit={exit} onReview={() => setPhase('review')} onRematch={start} onRetry={() => { if (game.turn() !== userColor) botTurn(game); else setError(null); }}
      clock={tc.base ? clock : null} />
  );
}

/** The saved unfinished game, if it is intact and its bot still exists. */
function validSaved() {
  const r = loadActive();
  return r && r.saved.level in BOT_LEVELS && r.saved.style in BOT_STYLES ? r : null;
}

export function PlayerBar({ name, sub, active, thinking, fen, side, bot, clock }: { name: string; sub?: string; active: boolean; thinking?: boolean; fen: string; side: 'w' | 'b'; bot?: boolean; clock?: React.ReactNode }) {
  return (
    <div className={clsx('my-2 flex items-center gap-3 rounded-xl border px-3 py-2 transition', active ? 'border-jade-500/50 bg-jade-500/10' : 'border-transparent')}>
      <div className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', side === 'w' ? 'bg-ink-100 text-ink-900' : 'bg-ink-700 text-ink-100')}>{bot ? <Bot className="h-4 w-4" /> : <span className="text-sm font-bold">{name.slice(0, 1).toUpperCase()}</span>}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-medium text-white">{name}{thinking && bot && <Spinner />}</div>
        {sub && <div className="truncate text-xs text-ink-300">{sub}</div>}
      </div>
      <MaterialStrip fen={fen} side={side} />
      {clock}
    </div>
  );
}
