import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Flag, RotateCcw, Bot, LineChart, Undo2, Lightbulb, ShieldAlert, Timer } from 'lucide-react';
import { BoardArea } from '../components/BoardFrame';
import { Board, MaterialStrip } from '../components/Board';
import { Button, Card, Notice, PageHeader, Badge, Spinner } from '../components/ui';
import { GameReviewView } from '../components/GameReview';
import { BOT_LEVELS, BOT_STYLES, LEGACY_BOT, getPlayEngine, type BotLevel, type BotStyle } from '../lib/engine';
import { uciToMove, uciToSan, validateFen } from '../lib/chess-utils';
import { getAnalysisEngine } from '../lib/engine';
import { hangingSquares, PIECE_HE, VALUE } from '../lib/scan';
import { Clock, TIME_CONTROLS, useClock, type TimeControl } from '../components/Clock';
import { errorTagsOf } from '../lib/coach';
import { useProgress, type GameRecord } from '../store/progress';

type Phase = 'setup' | 'playing' | 'over' | 'review';
type BotSpeed = 'fast' | 'normal' | 'slow';
const SPEEDS: Record<BotSpeed, { he: string; range: [number, number] }> = {
  fast: { he: 'מהיר', range: [250, 600] }, normal: { he: 'טבעי', range: [900, 2200] }, slow: { he: 'איטי', range: [2000, 4200] },
};
/** How long the bot "thinks" before it moves: longer in complex positions, short for forced or obvious moves. */
export function thinkDelay(fen: string, speed: BotSpeed, msLeft?: number): number {
  const c = new Chess(fen);
  const moves = c.moves({ verbose: true });
  const [lo, hi] = SPEEDS[speed].range;
  if (moves.length <= 1) return lo * 0.6; // forced move
  const complexity = Math.min(1, moves.length / 40 + (c.inCheck() ? 0.2 : 0) + moves.filter((m) => m.captured).length * 0.05);
  let t = lo + (hi - lo) * (0.35 * complexity + 0.65 * Math.random());
  if (c.history().length < 6 && !c.inCheck()) t *= 0.6; // opening moves come quicker
  if (msLeft !== undefined) t = Math.min(t, msLeft / 25);
  return Math.max(150, t);
}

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

export default function Play() {
  const [params] = useSearchParams();
  const rawLevel = params.get('level') ?? ''; const initialLevel: BotLevel = rawLevel in BOT_LEVELS ? (rawLevel as BotLevel) : LEGACY_BOT[rawLevel] ?? 'b400';
  const [level, setLevel] = useState<BotLevel>(initialLevel);
  const [style, setStyle] = useState<BotStyle>('balanced');
  const rawFen = params.get('fen');
  const startFen = rawFen && validateFen(rawFen).ok ? rawFen : undefined;
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>(startFen ? (startFen.split(' ')[1] as 'w' | 'b') : 'w');
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[0]);
  const [speed, setSpeed] = useState<BotSpeed>(() => (localStorage.getItem('cm-bot-speed') as BotSpeed) in SPEEDS ? (localStorage.getItem('cm-bot-speed') as BotSpeed) : 'normal');
  const [guard, setGuard] = useState(() => localStorage.getItem('cm-guard') !== '0');
  const [danger, setDanger] = useState(() => localStorage.getItem('cm-danger') === '1');
  const [pending, setPending] = useState<Pending | null>(null);
  const [hint, setHint] = useState<{ uci: string; san: string } | null>(null);
  const [hints, setHints] = useState(0);
  const [hintBusy, setHintBusy] = useState(false);
  const [guardStops, setGuardStops] = useState(0);
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [phase, setPhase] = useState<Phase>('setup');
  const [game, setGame] = useState(() => new Chess(startFen));
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; outcome: GameRecord['outcome'] } | null>(null);
  const [gameId, setGameId] = useState('');
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const token = useRef(0);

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
    clock.stop();
    if (g.history().length >= 2 || resigned) {
      g.header('White', userColor === 'w' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Black', userColor === 'b' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Result', res);
      useProgress.getState().recordGame({ id, ts: Date.now(), pgn: g.pgn(), sanMoves: g.history(), result: res, userColor, bot: BOT_LEVELS[level].label + (style !== 'balanced' && !BOT_LEVELS[level].elo ? ` · ${BOT_STYLES[style].he}` : ''), botElo: BOT_LEVELS[level].approxElo, outcome, ...(startFen ? { startFen } : {}), ...(hints || guardStops ? { assists: { hints, guardStops } } : {}) });
    }
  }, [userColor, level, style, hints, guardStops]); // eslint-disable-line react-hooks/exhaustive-deps

  const botTurn = useCallback(async (g: Chess) => {
    const my = ++token.current;
    setThinking(true); setError(null);
    const t0 = performance.now();
    let wait = thinkDelay(g.fen(), speed, tc.base ? clock.left[g.turn()] : undefined);
    try {
      const uci = await getPlayEngine().botMove(g.fen(), level, BOT_LEVELS[level].elo ? 'balanced' : style, { history: g.history(), startFen });
      if (my !== token.current) return;
      // Humans recapture and play theory quickly; they think longer about quiet decisions.
      const lastTo = g.history({ verbose: true }).pop()?.to;
      if (uci && lastTo && uci.slice(2, 4) === lastTo) wait *= 0.45;
      else if (g.history().length < 8) wait *= 0.75;
      const rest = wait - (performance.now() - t0);
      if (rest > 0) await new Promise((r) => setTimeout(r, rest));
      if (my !== token.current) return;
      const next = clone(g);
      const m = uci ? uciToMove(next, uci) : null;
      if (!m) throw new Error('The engine returned no legal move.');
      setGame(next); setLastMove([m.from, m.to]); clock.moved(g.turn());
      if (next.isGameOver()) finish(next);
    } catch (e) { if (my === token.current) setError((e as Error).message); }
    finally { if (my === token.current) setThinking(false); }
  }, [level, style, finish, speed, tc]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    token.current++;
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const g = new Chess(startFen);
    setUserColor(color); setGame(g); setResult(null); setLastMove(null); setError(null); setPhase('playing'); setHints(0); setGuardStops(0); setHint(null); setPending(null);
    clock.reset(tc, g.turn());
    if (color !== g.turn()) setTimeout(() => botTurn(g), 300);
  };

  useEffect(() => () => { token.current++; }, []);

  const clone = (g: Chess) => { const c = new Chess(startFen); for (const m of g.history({ verbose: true })) c.move(m); return c; };
  const playMove = (from: string, to: string, promotion?: string) => {
    const next = clone(game);
    try { next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setGame(next); setLastMove([from, to]); setHint(null); setPending(null); clock.moved(game.turn());
    if (next.isGameOver()) finish(next);
    else botTurn(next);
    return true;
  };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (phase !== 'playing' || thinking || game.turn() !== userColor || pending) return false;
    if (guard) {
      const w = blunderWarning(game, from, to, promotion);
      if (w) { setPending({ from, to, promotion, msg: w }); setGuardStops((n) => n + 1); return false; }
    }
    return playMove(from, to, promotion);
  };
  const askHint = async () => {
    setHintBusy(true);
    try {
      const l = (await getAnalysisEngine().analyse(game.fen(), { depth: 12 }))[0];
      if (l) { setHint({ uci: l.move, san: uciToSan(game.fen(), l.move) }); setHints((n) => n + 1); }
    } finally { setHintBusy(false); }
  };
  const clock = useClock((side) => { token.current++; setThinking(false); finish(gameRef.current, false, side); });
  const gameRef = useRef(game); gameRef.current = game;

  const takeBack = () => {
    // Undo the bot's reply and your last move (practice games only — not recorded as a feature of rated play).
    token.current++; setThinking(false);
    const next = clone(game);
    next.undo();
    if (next.turn() !== userColor) next.undo();
    setGame(next); setLastMove(null); setHint(null); setPending(null);
  };

  const history = game.history();
  const status = phase === 'playing' ? (thinking ? 'הבוט חושב…' : game.turn() === userColor ? (game.inCheck() ? 'אתם בשח — תורכם' : 'תורכם') : 'ממתין…') : null;

  if (phase === 'review') {
    return (
      <div>
        <div dir="rtl"><PageHeader eyebrow="ניתוח משחק" title={`אתם נגד בוט ${BOT_LEVELS[level].label}`} subtitle={result?.text} actions={<Button onClick={() => setPhase("setup")}>משחק חדש</Button>} /></div>
        <GameReviewView sanMoves={history} startFen={startFen} userColor={userColor} orientation={userColor === 'w' ? 'white' : 'black'}
          onReviewed={(r) => useProgress.getState().updateGame(gameId, { accuracy: r.accuracy[userColor], blunders: r.counts[userColor].blunder, mistakes: r.counts[userColor].mistake, errorTags: errorTagsOf(r, userColor) })} />
      </div>
    );
  }

  return (
    <div dir="rtl">
      <PageHeader eyebrow="משחקי אימון" title="משחק נגד בוטים" subtitle="יריבים אמיתיים מבוססי Stockfish ב־7 רמות (200–1500). אחרי המשחק — ניתוח מלא ו־3 הטעויות הגדולות שלכם." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <BoardArea>
            <PlayerBar name={`בוט ${BOT_LEVELS[level].label}`} sub={`~${BOT_LEVELS[level].approxElo}`} active={phase === 'playing' && game.turn() !== userColor} thinking={thinking} fen={game.fen()} side={userColor === 'w' ? 'b' : 'w'} bot clock={tc.base ? <Clock ms={clock.left[userColor === 'w' ? 'b' : 'w']} running={phase === 'playing' && clock.running === (userColor === 'w' ? 'b' : 'w')} /> : null} />
            <div className="relative">
              <Board fen={game.fen()} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={phase === 'playing' && !thinking && game.turn() === userColor && !pending} lastMove={lastMove} id="play-board" fit={false}
                arrows={hint ? [[hint.uci.slice(0, 2), hint.uci.slice(2, 4), 'rgba(74,222,128,0.85)']] : []}
                highlights={danger && phase === 'playing' && game.turn() === userColor ? Object.fromEntries(hangingSquares(game.fen(), userColor).map((sq) => [sq, 'rgba(239,68,68,0.45)'])) : {}} />
              {pending && (
                <div className="absolute inset-x-3 bottom-3 z-30 rounded-2xl border border-orange-400/40 bg-ink-950/95 p-4 shadow-2xl backdrop-blur pop-in" role="alertdialog">
                  <div className="flex items-start gap-2 text-sm text-orange-100"><ShieldAlert className="h-5 w-5 shrink-0 text-orange-300" /><div><b>רגע! שומר הטעויות:</b> {pending.msg}</div></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setPending(null)}>אחשוב שוב</Button>
                    <Button size="sm" variant="ghost" onClick={() => playMove(pending.from, pending.to, pending.promotion)}>לשחק בכל זאת</Button>
                  </div>
                </div>
              )}
            </div>
            <PlayerBar name={useProgress.getState().profile.name || 'אתם'} sub={status ?? undefined} active={phase === 'playing' && game.turn() === userColor && !thinking} fen={game.fen()} side={userColor} clock={tc.base ? <Clock ms={clock.left[userColor]} running={phase === 'playing' && clock.running === userColor} /> : null} />
          </BoardArea>
        </div>
        <div className="space-y-4">
          {phase === 'setup' && (
            <Card className="space-y-4">
              <div>
                <div className="label mb-2">יריב</div>
                <div className="space-y-1.5">
                  {(Object.keys(BOT_LEVELS) as BotLevel[]).map((k) => (
                    <button key={k} onClick={() => setLevel(k)} className={clsx('flex w-full items-start gap-3 rounded-xl border p-3 text-start transition', level === k ? 'border-jade-500 bg-jade-500/10' : 'border-ink-700 hover:border-ink-500')}>
                      <Bot className={clsx('mt-0.5 h-4 w-4 shrink-0', level === k ? 'text-jade-300' : 'text-ink-400')} />
                      <div><div className="text-sm font-medium text-white">{BOT_LEVELS[k].label} <span className="text-xs text-ink-400">~{BOT_LEVELS[k].approxElo}</span></div><div className="text-xs text-ink-300">{BOT_LEVELS[k].blurb}</div></div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="label mb-2">סגנון הבוט</div>
                {BOT_LEVELS[level].elo ? <p className="text-xs text-ink-400">בוט 1500 הוא Stockfish עם מגביל ה־Elo שלו — בלי סגנונות.</p> : (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {(Object.keys(BOT_STYLES) as BotStyle[]).map((k) => <button key={k} onClick={() => setStyle(k)} className={clsx('rounded-lg border py-2 text-sm', style === k ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{BOT_STYLES[k].he}</button>)}
                    </div>
                    <p className="mt-1.5 text-xs text-ink-400">{BOT_STYLES[style].blurb}</p>
                  </>
                )}
              </div>
              <div>
                <div className="label mb-2 flex items-center gap-1"><Timer className="h-3.5 w-3.5" />זמן</div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {TIME_CONTROLS.map((t) => <button key={t.id} onClick={() => setTc(t)} className={clsx('rounded-lg border py-2 text-xs', tc.id === t.id ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{t.he}</button>)}
                </div>
              </div>
              <div>
                <div className="label mb-2">קצב הבוט</div>
                <SpeedPicker speed={speed} setSpeed={setSpeed} />
              </div>
              <div className="space-y-2 rounded-xl bg-ink-850 p-3 text-sm">
                <div className="label">גלגלי עזר לאימון</div>
                <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={guard} onChange={(e) => { setGuard(e.target.checked); localStorage.setItem('cm-guard', e.target.checked ? '1' : '0'); }} /><span><b className="text-white">שומר טעויות</b> <span className="text-ink-400">— לפני מהלך שמשאיר כלי בסכנה או מאפשר מט, תקבלו אזהרה.</span></span></label>
                <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={danger} onChange={(e) => { setDanger(e.target.checked); localStorage.setItem('cm-danger', e.target.checked ? '1' : '0'); }} /><span><b className="text-white">הצג כלים בסכנה</b> <span className="text-ink-400">— הכלים שלכם שאפשר לזכות בהם מסומנים באדום בתורכם.</span></span></label>
                <p className="text-[11px] text-ink-500">משחק עם עזרים נשמר עם סימון "בעזרה". הדרך להשתפר: להתחיל איתם ולכבות אותם בהדרגה.</p>
              </div>
              {startFen && <Notice tone="info">המשחק יתחיל מהעמדה שבחרתם בניתוח.</Notice>}
              <div>
                <div className="label mb-2">הצבע שלכם</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['w', 'random', 'b'] as const).map((c) => <button key={c} onClick={() => setColorChoice(c)} className={clsx('rounded-lg border py-2 text-sm', colorChoice === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{c === 'w' ? 'לבן' : c === 'b' ? 'שחור' : 'אקראי'}</button>)}
                </div>
              </div>
              <Button className="w-full" size="lg" onClick={start}>התחילו משחק</Button>
              <p className="text-xs text-ink-400">הדירוגים משוערים. בוט 1500 משתמש במגביל ה־Elo הרשמי של Stockfish. הרמות 200–1200 משחקות כמו בני אדם: פותחות בתאוריה אמיתית (לפי הרמה), מכות בחזרה כמעט תמיד, מעדיפות הכאות ושחים, ועושות את סוג הטעויות שאנשים ברמה הזאת עושים — מפספסות מהלך שקט של היריב או נסיגה, ולא סתם משאירות כלים באוויר. Stockfish מעריך כל מהלך מועמד, כך שאין מהלכים אקראיים.</p>
            </Card>
          )}
          {phase !== 'setup' && (
            <Card>
              <div className="flex items-center justify-between">
                <div className="text-sm text-ink-200">נגד <b className="text-white">בוט {BOT_LEVELS[level].label}</b></div>
                <Badge>{userColor === 'w' ? 'אתם: לבן' : 'אתם: שחור'}</Badge>
              </div>
              <div dir="ltr" className="mt-3 max-h-56 overflow-y-auto rounded-xl bg-ink-850 p-2 font-mono text-xs leading-6 text-ink-200">
                {history.length ? Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => <span key={i} className="me-2 inline-block">{i + 1}. {history[2 * i]} {history[2 * i + 1] ?? ''}</span>) : <span className="text-ink-400">עוד אין מהלכים.</span>}
              </div>
              {hint && <p className="mt-2 text-xs text-jade-200">רמז מ־Stockfish: <b dir="ltr">{hint.san}</b> (חץ ירוק). נסו להבין למה לפני שמשחקים.</p>}
              {(hints > 0 || guardStops > 0) && <p className="mt-1 text-[11px] text-ink-400">עזרים במשחק הזה: {hints} רמזים · {guardStops} עצירות של שומר הטעויות.</p>}
              {error && <Notice tone="error" className="mt-3" title="שגיאת מנוע">{error} <button className="underline" onClick={() => botTurn(game)}>נסו שוב</button></Notice>}
              {phase === 'playing' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={<Undo2 className="h-3.5 w-3.5" />} disabled={history.length < (userColor === 'w' ? 1 : 2) || thinking} onClick={takeBack}>החזר מהלך</Button>
                  <Button size="sm" variant="secondary" icon={<Lightbulb className="h-3.5 w-3.5" />} loading={hintBusy} disabled={thinking || game.turn() !== userColor || Boolean(hint)} onClick={askHint}>רמז{hints ? ` (${hints})` : ''}</Button>
                  <Button size="sm" variant="danger" icon={<Flag className="h-3.5 w-3.5" />} onClick={() => { token.current++; setThinking(false); finish(game, true); }}>כניעה</Button>
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => { token.current++; setThinking(false); setPhase('setup'); setGame(new Chess(startFen)); clock.stop(); }}>מההתחלה</Button>
                </div>
              )}
              {phase === 'playing' && <div className="mt-3"><div className="mb-1 text-[11px] text-ink-400">קצב הבוט</div><SpeedPicker speed={speed} setSpeed={setSpeed} /></div>}
            </Card>
          )}
          {phase === 'over' && result && (
            <Card className="space-y-3 animate-fade-up">
              <div className={clsx('h-display text-xl', result.outcome === 'win' ? 'text-jade-300' : result.outcome === 'loss' ? 'text-red-300' : 'text-white')}>{result.text}</div>
              <p className="text-sm text-ink-300">{history.length >= 2 ? 'המשחק נשמר בהתקדמות שלכם.' : 'המשחק קצר מדי לשמירה.'}</p>
              <div className="flex flex-wrap gap-2">
                <Button icon={<LineChart className="h-4 w-4" />} disabled={history.length < 2} onClick={() => setPhase('review')}>ניתוח + 3 הטעויות הגדולות</Button>
                <Button variant="secondary" onClick={start}>משחק חוזר</Button>
                <Button variant="ghost" onClick={() => setPhase('setup')}>החלף בוט</Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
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

function SpeedPicker({ speed, setSpeed }: { speed: BotSpeed; setSpeed: (s: BotSpeed) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {(Object.keys(SPEEDS) as BotSpeed[]).map((k) => (
        <button key={k} type="button" onClick={() => { setSpeed(k); localStorage.setItem('cm-bot-speed', k); }} className={clsx('rounded-lg border py-2 text-sm', speed === k ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{SPEEDS[k].he}</button>
      ))}
    </div>
  );
}
