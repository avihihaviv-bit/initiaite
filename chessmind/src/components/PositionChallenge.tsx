import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowRight, Check, CheckCircle2, Lightbulb, LineChart, Loader2, Play, RotateCcw, Swords, X, XCircle } from 'lucide-react';
import { Stage, StagePage } from './Stage';
import { Banner, NextBtn, TONE, heb } from './PuzzleParts';
import { Act } from './RoomShell';
import { Board } from './Board';
import { Button } from './ui';
import { Confetti } from './Confetti';
import { GameReviewView } from './GameReview';
import { BOT_LEVELS, getAnalysisEngine, getPlayEngine } from '../lib/engine';
import { uciToMove } from '../lib/chess-utils';
import type { Challenge } from '../lib/training';
import { useProgress } from '../store/progress';

export interface ChallengeResult { success: boolean; summary: string; checks: { label: string; ok: boolean }[]; evalCp: number | null }

const HOME: Record<'w' | 'b', string[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

/** Opening-principle checks computed from the moves actually played (no guessing). */
function openingChecks(startFen: string, sans: string[], me: 'w' | 'b', finalFen: string) {
  const mine = sans.filter((_, i) => (startFen.split(' ')[1] === me ? i % 2 === 0 : i % 2 === 1));
  const castled = mine.some((m) => m.startsWith('O-O'));
  const board = new Chess(finalFen);
  const developed = HOME[me].filter((sq) => { const p = board.get(sq as never); return !p || p.color !== me || (p.type !== 'n' && p.type !== 'b'); }).length;
  const earlyQueen = mine.slice(0, 4).some((m) => m.startsWith('Q'));
  const center = mine.slice(0, 3).some((m) => /^[de][45]/.test(m) || /^[cdef]x?[de][45]/.test(m));
  return [
    { label: 'רגלי למרכז בשלושת המהלכים הראשונים', ok: center },
    { label: `פיתחתם ${developed}/4 פרשים ורצים (מטרה: 3)`, ok: developed >= 3 },
    { label: castled ? 'הצרחתם' : 'לא הצרחתם', ok: castled },
    { label: earlyQueen ? 'המלכה יצאה מוקדם מדי' : 'המלכה לא יצאה מוקדם', ok: !earlyQueen },
  ];
}

export function PositionChallenge({ challenge, onDone, onNext, nextLabel = 'הבא' }: { challenge: Challenge; onDone?: (r: ChallengeResult) => void; onNext?: () => void; nextLabel?: string }) {
  const me = challenge.fen.split(' ')[1] as 'w' | 'b';
  const [fen, setFen] = useState(challenge.fen);
  const [sans, setSans] = useState<string[]>([]);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'thinking' | 'evaluating' | 'done'>('ready');
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tip, setTip] = useState(0);
  const [review, setReview] = useState(false);
  const [burst, setBurst] = useState(0);
  const cbRef = useRef(onDone); cbRef.current = onDone;
  // A restart (or leaving) cancels a bot move or a check that is still on its way.
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  const userMovesPlayed = sans.filter((_, i) => i % 2 === 0).length;

  useEffect(() => { getPlayEngine().init().catch(() => setError('מנוע Stockfish לא נטען בדפדפן הזה, ולכן אי אפשר לשחק נגד הבוט כרגע.')); }, []);

  const finish = async (finalFen: string, allSans: string[]) => {
    const t = run.current;
    setPhase('evaluating');
    const c = new Chess(finalFen);
    let success = false; let summary = ''; let evalCp: number | null = null;
    let checks: ChallengeResult['checks'] = [];
    const iMated = c.isCheckmate() && c.turn() !== me;
    const gotMated = c.isCheckmate() && c.turn() === me;
    if (challenge.kind === 'mate') {
      success = iMated;
      summary = iMated ? `מט ב־${allSans.filter((_, i) => i % 2 === 0).length} מהלכים!` : c.isStalemate() ? 'פט — תיקו. זכרו להשאיר למלך משבצת עד המט.' : `לא הספקתם לתת מט ב־${challenge.maxMoves} מהלכים. נסו שוב — דחפו את המלך לקצה.`;
    } else {
      if (!c.isGameOver()) {
        try {
          const l = (await getAnalysisEngine().analyse(finalFen, { depth: 14 }))[0];
          if (l) evalCp = (c.turn() === me ? 1 : -1) * (l.mate !== null ? (l.mate > 0 ? 10000 : -10000) : l.cp ?? 0);
        } catch { evalCp = null; }
      }
      if (challenge.kind === 'convert') {
        success = iMated || (evalCp !== null && evalCp >= (challenge.threshold ?? 200));
        summary = iMated ? 'נתתם מט — מושלם!' : gotMated ? 'קיבלתם מט. בדקו את איומי היריב בכל מהלך.' : evalCp === null ? 'המנוע לא זמין לבדיקת התוצאה.' : `הערכת Stockfish בסוף: ${evalCp >= 9000 ? 'מט בכוח' : `${evalCp > 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}`} (מטרה: +${((challenge.threshold ?? 200) / 100).toFixed(1)} לפחות).`;
      } else {
        checks = challenge.maxMoves <= 12 ? openingChecks(challenge.fen, allSans, me, finalFen) : [];
        const evalOk = iMated || (evalCp !== null && evalCp >= -100 && !gotMated);
        checks.push({ label: iMated ? 'ניצחתם במט!' : gotMated ? 'קיבלתם מט' : evalCp === null ? 'אין הערכת מנוע' : `הערכת Stockfish בסוף: ${(Math.max(-9999, Math.min(9999, evalCp)) / 100).toFixed(1)}`, ok: evalOk });
        success = checks.filter((x) => x.ok).length >= checks.length - 1 && evalOk;
        summary = success ? 'שיחקתם לפי העקרונות — כל הכבוד!' : 'יש מה לשפר — ראו את הרשימה.';
      }
    }
    if (t !== run.current) return;
    const r = { success, summary, checks, evalCp };
    setResult(r); setPhase('done');
    if (success) setBurst((b) => b + 1);
    useProgress.getState().addActivity({ type: 'game', label: `אתגר: ${challenge.title} — ${success ? 'הצלחה' : 'לא הצליח'}` });
    cbRef.current?.(r);
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    if (phase !== 'playing') return false;
    const c = new Chess(fen);
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const nextSans = [...sans, m.san];
    setFen(c.fen()); setLast([m.from, m.to]); setSans(nextSans);
    const played = nextSans.filter((_, i) => i % 2 === 0).length;
    if (c.isGameOver() || played >= challenge.maxMoves) { void finish(c.fen(), nextSans); return true; }
    setPhase('thinking');
    const t = run.current;
    const delay = 1800 + Math.random() * 1700; // time to look at the position before it changes
    getPlayEngine().botMove(c.fen(), challenge.bot).then((uci) => setTimeout(() => {
      if (t !== run.current) return;
      if (!uci) { void finish(c.fen(), nextSans); return; }
      const bm = uciToMove(c, uci);
      if (!bm) { void finish(c.fen(), nextSans); return; }
      const all = [...nextSans, bm.san];
      setFen(c.fen()); setLast([bm.from, bm.to]); setSans(all);
      if (c.isGameOver()) void finish(c.fen(), all); else setPhase('playing');
    }, delay)).catch(() => { if (t !== run.current) return; setError('הבוט לא הצליח לחשב מהלך (המנוע לא זמין).'); setPhase('done'); });
    return true;
  };

  const restart = () => { run.current++; setError(null); setTip(0); setFen(challenge.fen); setSans([]); setLast(null); setResult(null); setPhase('playing'); setReview(false); };

  if (review) return (
    <StagePage wide act={<Button size="lg" variant="secondary" className="w-full" icon={<ArrowRight className="h-4 w-4" />} onClick={() => setReview(false)}>חזרה לאתגר</Button>}>
      <div dir="ltr"><GameReviewView sanMoves={sans} startFen={challenge.fen} orientation={me === 'w' ? 'white' : 'black'} userColor={me} depth={11} /></div>
    </StagePage>
  );

  const moveText = `מהלך ${Math.min(challenge.maxMoves, userMovesPlayed + 1)} מתוך ${challenge.maxMoves}`;
  const banner = error ? <Banner tone={TONE.bad} icon={<X />} title="המנוע לא זמין" text={error} />
    : result ? <Banner tone={result.success ? TONE.good : TONE.bad} icon={result.success ? <Check /> : <X />} title={result.success ? 'הצלחתם!' : 'לא הפעם'} text={result.summary} />
      : phase === 'ready' ? <Banner tone={TONE.idle} icon={<Swords />} title={challenge.title} text={`נגד בוט ברמת ${BOT_LEVELS[challenge.bot].label}`} />
        : phase === 'evaluating' ? <Banner tone={TONE.busy} icon={<Loader2 className="animate-spin" />} title="בודק את העמדה…" text="Stockfish מעריך את התוצאה" />
          : phase === 'thinking' ? <Banner tone={TONE.busy} icon={<Loader2 className="animate-spin" />} title="הבוט חושב…" text={`שיחקתם ${userMovesPlayed} מתוך ${challenge.maxMoves}`} />
            : <Banner tone={TONE.idle} icon={<Swords />} title="תורכם" text={moveText} />;
  return (
    <Stage ask={banner}
      board={<div className="relative h-full"><Confetti trigger={burst} />
        <Board id="challenge" fit={false} fen={fen} orientation={me === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={phase === 'playing'} lastMove={last} /></div>}
      act={<div className="flex gap-2">
        {phase === 'ready' ? <Button size="lg" className="flex-1" disabled={Boolean(error)} icon={<Play className="h-4 w-4" />} onClick={() => setPhase('playing')}>התחילו</Button>
          : phase === 'done' ? <><Act icon={<RotateCcw />} label="שוב" onClick={restart} />{sans.length >= 4 && <Act icon={<LineChart />} label="ניתוח" onClick={() => setReview(true)} />}</>
            : <><Act icon={<Lightbulb />} label="טיפ" disabled={tip >= challenge.tips.length} onClick={() => setTip((x) => x + 1)} /><Act icon={<RotateCcw />} label="מחדש" disabled={!sans.length || phase === 'evaluating'} onClick={restart} /></>}
        {onNext && phase === 'done' && <NextBtn onClick={onNext} label={nextLabel} />}
      </div>}
      info={<div className="space-y-3 text-[15px] leading-relaxed text-ink-100">
        {result && result.checks.length > 0 && <ul className="space-y-1.5">{result.checks.map((c) => <li key={c.label} className="flex items-start gap-2">{c.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-jade-400" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />}{heb(c.label)}</li>)}</ul>}
        {!result && challenge.tips.slice(0, tip).reverse().map((x) => <p key={x} className="pop-in rounded-xl bg-yellow-400/15 p-3"><b className="text-yellow-300">טיפ: </b>{heb(x)}</p>)}
        <p><b className="text-white">המטרה: </b>{heb(challenge.goal)}</p>
        {sans.length > 0 && <div dir="ltr" className="flex flex-wrap gap-x-2.5 gap-y-1 text-sm">{sans.map((x, i) => <span key={i} className={i % 2 === 0 ? 'font-semibold text-white' : 'text-ink-200'}>{i % 2 === 0 ? `${i / 2 + 1}. ` : ''}{x}</span>)}</div>}
      </div>} />
  );
}
