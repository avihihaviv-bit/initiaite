import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Flag, RotateCcw, Bot, LineChart, Undo2 } from 'lucide-react';
import { Board, MaterialStrip } from '../components/Board';
import { Button, Card, Notice, PageHeader, Badge, Spinner } from '../components/ui';
import { GameReviewView } from '../components/GameReview';
import { BOT_LEVELS, BOT_STYLES, LEGACY_BOT, getPlayEngine, type BotLevel, type BotStyle } from '../lib/engine';
import { uciToMove } from '../lib/chess-utils';
import { errorTagsOf } from '../lib/coach';
import { useProgress, type GameRecord } from '../store/progress';

type Phase = 'setup' | 'playing' | 'over' | 'review';

export default function Play() {
  const [params] = useSearchParams();
  const rawLevel = params.get('level') ?? ''; const initialLevel: BotLevel = rawLevel in BOT_LEVELS ? (rawLevel as BotLevel) : LEGACY_BOT[rawLevel] ?? 'b400';
  const [level, setLevel] = useState<BotLevel>(initialLevel);
  const [style, setStyle] = useState<BotStyle>('balanced');
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [phase, setPhase] = useState<Phase>('setup');
  const [game, setGame] = useState(() => new Chess());
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; outcome: GameRecord['outcome'] } | null>(null);
  const [gameId, setGameId] = useState('');
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const token = useRef(0);

  const finish = useCallback((g: Chess, resigned = false) => {
    let res: GameRecord['result'] = '*';
    let outcome: GameRecord['outcome'] = 'abandoned';
    let text = '';
    if (resigned) { res = userColor === 'w' ? '0-1' : '1-0'; outcome = 'loss'; text = 'נכנעתם.'; }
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
    if (g.history().length >= 2 || resigned) {
      g.header('White', userColor === 'w' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Black', userColor === 'b' ? 'You' : `${BOT_LEVELS[level].label} bot`, 'Result', res);
      useProgress.getState().recordGame({ id, ts: Date.now(), pgn: g.pgn(), sanMoves: g.history(), result: res, userColor, bot: BOT_LEVELS[level].label + (style !== 'balanced' && !BOT_LEVELS[level].elo ? ` · ${BOT_STYLES[style].he}` : ''), botElo: BOT_LEVELS[level].approxElo, outcome });
    }
  }, [userColor, level]);

  const botTurn = useCallback(async (g: Chess) => {
    const my = ++token.current;
    setThinking(true); setError(null);
    try {
      const uci = await getPlayEngine().botMove(g.fen(), level, BOT_LEVELS[level].elo ? 'balanced' : style);
      if (my !== token.current) return;
      const next = new Chess();
      next.loadPgn(g.pgn());
      const m = uci ? uciToMove(next, uci) : null;
      if (!m) throw new Error('The engine returned no legal move.');
      setGame(next); setLastMove([m.from, m.to]);
      if (next.isGameOver()) finish(next);
    } catch (e) { if (my === token.current) setError((e as Error).message); }
    finally { if (my === token.current) setThinking(false); }
  }, [level, style, finish]);

  const start = () => {
    token.current++;
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const g = new Chess();
    setUserColor(color); setGame(g); setResult(null); setLastMove(null); setError(null); setPhase('playing');
    if (color === 'b') setTimeout(() => botTurn(g), 300);
  };

  useEffect(() => () => { token.current++; }, []);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (phase !== 'playing' || thinking || game.turn() !== userColor) return false;
    const next = new Chess();
    next.loadPgn(game.pgn());
    try { next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setGame(next); setLastMove([from, to]);
    if (next.isGameOver()) finish(next);
    else botTurn(next);
    return true;
  };

  const takeBack = () => {
    // Undo the bot's reply and your last move (practice games only — not recorded as a feature of rated play).
    token.current++; setThinking(false);
    const next = new Chess();
    next.loadPgn(game.pgn());
    next.undo();
    if (next.turn() !== userColor) next.undo();
    setGame(next); setLastMove(null);
  };

  const history = game.history();
  const status = phase === 'playing' ? (thinking ? 'הבוט חושב…' : game.turn() === userColor ? (game.inCheck() ? 'אתם בשח — תורכם' : 'תורכם') : 'ממתין…') : null;

  if (phase === 'review') {
    return (
      <div>
        <div dir="rtl"><PageHeader eyebrow="ניתוח משחק" title={`אתם נגד בוט ${BOT_LEVELS[level].label}`} subtitle={result?.text} actions={<Button onClick={() => setPhase("setup")}>משחק חדש</Button>} /></div>
        <GameReviewView sanMoves={history} userColor={userColor} orientation={userColor === 'w' ? 'white' : 'black'}
          onReviewed={(r) => useProgress.getState().updateGame(gameId, { accuracy: r.accuracy[userColor], blunders: r.counts[userColor].blunder, mistakes: r.counts[userColor].mistake, errorTags: errorTagsOf(r, userColor) })} />
      </div>
    );
  }

  return (
    <div dir="rtl">
      <PageHeader eyebrow="משחקי אימון" title="משחק נגד בוטים" subtitle="יריבים אמיתיים מבוססי Stockfish ב־7 רמות (200–1500). אחרי המשחק — ניתוח מלא ו־3 הטעויות הגדולות שלכם." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mx-auto" style={{ maxWidth: 'min(100%, max(320px, calc(100dvh - 250px)))' }}>
            <PlayerBar name={`בוט ${BOT_LEVELS[level].label}`} sub={`~${BOT_LEVELS[level].approxElo}`} active={phase === 'playing' && game.turn() !== userColor} thinking={thinking} fen={game.fen()} side={userColor === 'w' ? 'b' : 'w'} bot />
            <Board fen={game.fen()} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={phase === 'playing' && !thinking && game.turn() === userColor} lastMove={lastMove} id="play-board" fit={false} />
            <PlayerBar name={useProgress.getState().profile.name || 'אתם'} sub={status ?? undefined} active={phase === 'playing' && game.turn() === userColor && !thinking} fen={game.fen()} side={userColor} />
          </div>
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
                <div className="label mb-2">הצבע שלכם</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['w', 'random', 'b'] as const).map((c) => <button key={c} onClick={() => setColorChoice(c)} className={clsx('rounded-lg border py-2 text-sm', colorChoice === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{c === 'w' ? 'לבן' : c === 'b' ? 'שחור' : 'אקראי'}</button>)}
                </div>
              </div>
              <Button className="w-full" size="lg" onClick={start}>התחילו משחק</Button>
              <p className="text-xs text-ink-400">הדירוגים משוערים. בוט 1500 משתמש במגביל ה־Elo הרשמי של Stockfish. הרמות 200–1200 מחפשות לעומק קטן ובוחרות לפעמים מהלך חלש יותר או טעות אמיתית, לפי מודל טעויות אנושי. הן לא בוחרות מהלכים אקראיים.</p>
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
              {error && <Notice tone="error" className="mt-3" title="שגיאת מנוע">{error} <button className="underline" onClick={() => botTurn(game)}>נסו שוב</button></Notice>}
              {phase === 'playing' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={<Undo2 className="h-3.5 w-3.5" />} disabled={history.length < (userColor === 'w' ? 1 : 2) || thinking} onClick={takeBack}>החזר מהלך</Button>
                  <Button size="sm" variant="danger" icon={<Flag className="h-3.5 w-3.5" />} onClick={() => { token.current++; setThinking(false); finish(game, true); }}>כניעה</Button>
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => { token.current++; setThinking(false); setPhase('setup'); setGame(new Chess()); }}>מההתחלה</Button>
                </div>
              )}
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

function PlayerBar({ name, sub, active, thinking, fen, side, bot }: { name: string; sub?: string; active: boolean; thinking?: boolean; fen: string; side: 'w' | 'b'; bot?: boolean }) {
  return (
    <div className={clsx('my-2 flex items-center gap-3 rounded-xl border px-3 py-2 transition', active ? 'border-jade-500/50 bg-jade-500/10' : 'border-transparent')}>
      <div className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', side === 'w' ? 'bg-ink-100 text-ink-900' : 'bg-ink-700 text-ink-100')}>{bot ? <Bot className="h-4 w-4" /> : <span className="text-sm font-bold">{name.slice(0, 1).toUpperCase()}</span>}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-medium text-white">{name}{thinking && bot && <Spinner />}</div>
        {sub && <div className="truncate text-xs text-ink-300">{sub}</div>}
      </div>
      <MaterialStrip fen={fen} side={side} />
    </div>
  );
}
