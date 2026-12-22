import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Bot, CheckCircle2, XCircle, RotateCcw, Lightbulb, LineChart } from 'lucide-react';
import { Board } from './Board';
import { Button, Badge, Notice, Spinner } from './ui';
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

export function PositionChallenge({ challenge, onDone }: { challenge: Challenge; onDone?: (r: ChallengeResult) => void }) {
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
  const myMoves = Math.ceil(sans.length / 2) - (me === challenge.fen.split(' ')[1] ? 0 : 0);
  const userMovesPlayed = sans.filter((_, i) => i % 2 === 0).length;

  useEffect(() => { getPlayEngine().init().catch(() => setError('מנוע Stockfish לא נטען בדפדפן הזה, ולכן אי אפשר לשחק נגד הבוט כרגע.')); }, []);

  const finish = async (finalFen: string, allSans: string[]) => {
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
        summary = iMated ? 'נתתם מט — מושלם!' : gotMated ? 'קיבלתם מט. בדקו את איומי היריב בכל מהלך.' : evalCp === null ? 'המנוע לא זמין לבדיקת התוצאה.' : `הערכת Stockfish בסוף: ${evalCp >= 9000 ? 'מט בכוח' : (evalCp / 100).toFixed(1)} (מטרה: +${((challenge.threshold ?? 200) / 100).toFixed(1)} לפחות).`;
      } else {
        checks = challenge.maxMoves <= 12 ? openingChecks(challenge.fen, allSans, me, finalFen) : [];
        const evalOk = iMated || (evalCp !== null && evalCp >= -100 && !gotMated);
        checks.push({ label: iMated ? 'ניצחתם במט!' : gotMated ? 'קיבלתם מט' : evalCp === null ? 'אין הערכת מנוע' : `הערכת Stockfish בסוף: ${(Math.max(-9999, Math.min(9999, evalCp)) / 100).toFixed(1)}`, ok: evalOk });
        success = checks.filter((x) => x.ok).length >= checks.length - 1 && evalOk;
        summary = success ? 'שיחקתם לפי העקרונות — כל הכבוד!' : 'יש מה לשפר — ראו את הרשימה.';
      }
    }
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
    const delay = 350 + Math.random() * 400; // feels less robotic
    getPlayEngine().botMove(c.fen(), challenge.bot).then((uci) => setTimeout(() => {
      if (!uci) { void finish(c.fen(), nextSans); return; }
      const bm = uciToMove(c, uci);
      if (!bm) { void finish(c.fen(), nextSans); return; }
      const all = [...nextSans, bm.san];
      setFen(c.fen()); setLast([bm.from, bm.to]); setSans(all);
      if (c.isGameOver()) void finish(c.fen(), all); else setPhase('playing');
    }, delay)).catch(() => { setError('הבוט לא הצליח לחשב מהלך (המנוע לא זמין).'); setPhase('playing'); });
    return true;
  };

  const restart = () => { setFen(challenge.fen); setSans([]); setLast(null); setResult(null); setPhase('playing'); setReview(false); };
  void myMoves;

  if (review) return (
    <div dir="ltr" className="space-y-3">
      <Button variant="secondary" size="sm" onClick={() => setReview(false)}>← חזרה לאתגר</Button>
      <GameReviewView sanMoves={sans} startFen={challenge.fen} orientation={me === 'w' ? 'white' : 'black'} userColor={me} depth={11} />
    </div>
  );

  return (
    <div dir="rtl" className="grid gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
      <div className="relative">
        <Confetti trigger={burst} />
        <Board id="challenge" fen={fen} orientation={me === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={phase === 'playing'} lastMove={last} />
      </div>
      <div className="space-y-3">
        <div className="card p-4">
          <div className="flex items-center justify-between gap-2"><div className="font-semibold text-white">{challenge.title}</div><Badge tone="blue"><Bot className="ml-1 inline h-3 w-3" />{BOT_LEVELS[challenge.bot].label}</Badge></div>
          <p className="mt-2 text-sm leading-relaxed text-ink-100">{challenge.goal}</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-300">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-jade-400 transition-all duration-500" style={{ width: `${(userMovesPlayed / challenge.maxMoves) * 100}%` }} /></div>
            <span className="tabular-nums">{userMovesPlayed}/{challenge.maxMoves} מהלכים</span>
          </div>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {phase === 'ready' && !error && <Button className="w-full pulse-ring" size="lg" onClick={() => setPhase('playing')}>התחילו את האתגר</Button>}
        {phase === 'thinking' && <div className="flex items-center gap-2 text-sm text-ink-300"><Spinner />הבוט חושב…</div>}
        {phase === 'evaluating' && <div className="flex items-center gap-2 text-sm text-ink-300"><Spinner />Stockfish בודק את העמדה הסופית…</div>}
        {(phase === 'playing' || phase === 'thinking') && (
          <div className="space-y-2">
            {tip > 0 && challenge.tips.slice(0, tip).map((t, i) => <div key={i} className="pop-in flex gap-2 rounded-xl bg-ink-850 p-2.5 text-sm text-ink-200"><Lightbulb className="h-4 w-4 shrink-0 text-yellow-300" />{t}</div>)}
            <div className="flex gap-2">
              {tip < challenge.tips.length && <Button size="sm" variant="ghost" icon={<Lightbulb className="h-4 w-4" />} onClick={() => setTip((t) => t + 1)}>טיפ</Button>}
              {sans.length > 0 && <Button size="sm" variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={restart}>התחל מחדש</Button>}
            </div>
          </div>
        )}
        {result && (
          <div className={clsx('pop-in rounded-2xl border p-4', result.success ? 'border-jade-500/40 bg-jade-500/10' : 'border-red-500/30 bg-red-500/5')}>
            <div className="flex items-center gap-2 font-semibold text-white">{result.success ? <CheckCircle2 className="h-5 w-5 text-jade-400" /> : <XCircle className="h-5 w-5 text-red-400" />}{result.success ? 'הצלחתם!' : 'לא הפעם'}</div>
            <p className="mt-1 text-sm text-ink-100">{result.summary}</p>
            {result.checks.length > 0 && <ul className="mt-2 space-y-1 text-sm">{result.checks.map((c) => <li key={c.label} className="flex items-center gap-1.5">{c.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-jade-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}<span className="text-ink-200">{c.label}</span></li>)}</ul>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={restart}>שוב</Button>
              {sans.length >= 4 && <Button size="sm" variant="secondary" icon={<LineChart className="h-4 w-4" />} onClick={() => setReview(true)}>3 הטעויות הגדולות</Button>}
            </div>
          </div>
        )}
        {sans.length > 0 && (
          <div className="flex flex-wrap gap-1 text-xs" dir="ltr">{sans.map((s, i) => <span key={i} className={clsx('rounded px-1.5 py-0.5 font-mono', i % 2 === 0 ? 'bg-ink-700 text-white' : 'bg-ink-850 text-ink-300')}>{i % 2 === 0 ? `${i / 2 + 1}.` : ''}{s}</span>)}</div>
        )}
        <p className="text-[11px] text-ink-500">הבוט הוא Stockfish אמיתי עם מודל טעויות לפי רמה — הדירוג משוער.</p>
      </div>
    </div>
  );
}
