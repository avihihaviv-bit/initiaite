// "Think like a master": a guided thinking routine on a verified puzzle position.
// Each step is checked against facts computed from the position (chess.js) or against Stockfish:
//  1. which of my pieces can be won (hanging)?   2. what does the opponent threaten (null move + engine)?
//  3. how many checks / captures do I have?       4. play a candidate move (engine-graded)
//  5. predict the opponent's best reply (engine-graded).
// CalcDrill: enter a whole variation on a frozen board, then the line is checked move by move.
import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Chess, type Square } from 'chess.js';
import { CheckCircle2, XCircle, Brain, ArrowLeft, Check, Loader2, RotateCcw, Eye, X } from 'lucide-react';
import { Stage } from './Stage';
import { Banner, NextBtn, TONE, heb } from './PuzzleParts';
import { Board } from './Board';
import { Button, Spinner } from './ui';
import { Confetti } from './Confetti';
import type { PuzzleDef } from '../data/puzzles';
import { hangingSquares, nullMoveFen, forcingCounts, PIECE_HE } from '../lib/scan';
import { getAnalysisEngine, type EngineLine } from '../lib/engine';
import { uciToMove, uciToSan } from '../lib/chess-utils';
import { useProgress, type ThinkResult } from '../store/progress';

const evalOf = (l?: EngineLine) => (l ? (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.cp ?? 0) : 0);
const SEL = 'rgba(250, 204, 21, 0.55)';
const OK = 'rgba(74, 222, 128, 0.55)';
const BAD = 'rgba(239, 68, 68, 0.5)';

type Step = 'hanging' | 'threat' | 'forcing' | 'move' | 'reply' | 'done';

interface ThreatInfo { options: { uci: string; san: string }[]; correct: string; real: boolean; size: number }

export function ThinkDrill({ puzzle, onDone, onNext, nextLabel = 'הבא' }: { puzzle: PuzzleDef; onDone?: (r: ThinkResult) => void; onNext?: () => void; nextLabel?: string }) {
  const me = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const opp = me === 'w' ? 'b' : 'w';
  const orientation = me === 'w' ? 'white' : 'black';
  const facts = useMemo(() => ({ hanging: hangingSquares(puzzle.fen, me), forcing: forcingCounts(puzzle.fen), oppHanging: hangingSquares(puzzle.fen, opp) }), [puzzle.fen, me, opp]);
  const [step, setStep] = useState<Step>('hanging');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [res, setRes] = useState<Partial<Record<'hanging' | 'threat' | 'checks' | 'captures' | 'reply', boolean>> & { move?: 'best' | 'good' | 'bad' }>({});
  const [checked, setChecked] = useState(false);
  const [threat, setThreat] = useState<ThreatInfo | null | 'none' | 'error'>(null);
  const [threatPick, setThreatPick] = useState<string | null>(null);
  const [checksAns, setChecksAns] = useState<number | null>(null);
  const [capsAns, setCapsAns] = useState<number | null>(null);
  const [fen, setFen] = useState(puzzle.fen);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const [moveInfo, setMoveInfo] = useState<{ san: string; bestSan: string; bestUci: string; loss: number } | null>(null);
  const [replyInfo, setReplyInfo] = useState<{ san: string; bestSan: string; bestUci: string; ok: boolean } | null>(null);
  const [burst, setBurst] = useState(0);
  const [noEngine, setNoEngine] = useState(false);

  // Step 2 data: the opponent's best move if it were their turn (null move), graded by Stockfish.
  useEffect(() => {
    let live = true;
    const nf = nullMoveFen(puzzle.fen);
    if (!nf) { setThreat('none'); return; }
    (async () => {
      const eng = getAnalysisEngine();
      const [nowL, nullL] = await Promise.all([eng.analyse(puzzle.fen, { depth: 12 }), eng.analyse(nf, { depth: 12, multipv: 1 })]);
      if (!live) return;
      const best = nullL[0];
      if (!best) { setThreat('error'); return; }
      // Threat size: how much better the opponent's position is if they could move again now.
      const size = evalOf(best) + evalOf(nowL[0]);
      const c = new Chess(nf);
      const all = c.moves({ verbose: true });
      const bestSan = uciToSan(nf, best.move);
      const decoys = all.filter((m) => m.san !== bestSan && (m.captured || /[+#]/.test(m.san))).concat(all.filter((m) => m.san !== bestSan && !m.captured))
        .filter((m, i, a) => a.findIndex((x) => x.san === m.san) === i).slice(0, 2).map((m) => ({ uci: m.from + m.to + (m.promotion ?? ''), san: m.san }));
      const options = [{ uci: best.move, san: bestSan }, ...decoys].sort(() => Math.random() - 0.5);
      setThreat({ options, correct: size >= 120 ? best.move : 'none', real: size >= 120, size });
    })().catch(() => live && setThreat('error'));
    return () => { live = false; };
  }, [puzzle.fen]);

  const highlights: Record<string, string> = {};
  if (step === 'hanging') {
    for (const sq of picked) highlights[sq] = SEL;
    if (checked) { for (const sq of facts.hanging) highlights[sq] = OK; for (const sq of picked) if (!facts.hanging.includes(sq)) highlights[sq] = BAD; }
  }
  const arrows: [string, string, string?][] = [];
  if (step === 'threat' && checked && threat && typeof threat === 'object' && threat.real) arrows.push([threat.correct.slice(0, 2), threat.correct.slice(2, 4), 'rgba(239,68,68,0.85)']);
  if (step === 'move' && moveInfo && moveInfo.loss > 50) arrows.push([moveInfo.bestUci.slice(0, 2), moveInfo.bestUci.slice(2, 4), 'rgba(74,222,128,0.9)']);
  if (step === 'reply' && replyInfo && !replyInfo.ok) arrows.push([replyInfo.bestUci.slice(0, 2), replyInfo.bestUci.slice(2, 4), 'rgba(239,68,68,0.85)']);

  const next = (s: Step) => { setChecked(false); setStep(s); };

  const finish = (patch: typeof res) => {
    const r = { ...res, ...patch };
    setRes(r); setStep('done');
    const score = [r.hanging, r.threat, r.checks, r.captures, r.move !== 'bad', r.reply !== false].filter(Boolean).length;
    if (score >= 5) setBurst((b) => b + 1);
    const out: ThinkResult = { ts: Date.now(), puzzleId: puzzle.id, kind: 'think', hanging: Boolean(r.hanging), threat: Boolean(r.threat), checks: Boolean(r.checks), captures: Boolean(r.captures), move: r.move ?? 'bad', reply: r.reply ?? null };
    useProgress.getState().recordThink(out);
    onDone?.(out);
  };

  const onMove = (from: string, to: string, promotion?: string): boolean => {
    if (busy) return false;
    const back = fen;
    const c = new Chess(fen);
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    if (!m) return false;
    if (step === 'move') {
      setFen(c.fen()); setLast([from, to]); setBusy(true);
      const eng = getAnalysisEngine();
      Promise.all([eng.analyse(puzzle.fen, { depth: 14 }), c.isGameOver() ? Promise.resolve([] as EngineLine[]) : eng.analyse(c.fen(), { depth: 14 })]).then(([before, after]) => {
        const best = before[0];
        const mine = c.isCheckmate() ? 10000 : c.isDraw() ? 0 : -evalOf(after[0]);
        const loss = Math.max(0, evalOf(best) - mine);
        const isFirst = puzzle.solution[0] === m!.from + m!.to + (m!.promotion ?? '');
        const grade: 'best' | 'good' | 'bad' = isFirst || best?.move === m!.from + m!.to + (m!.promotion ?? '') || loss <= 30 ? 'best' : loss <= 120 && mine > 0 ? 'good' : 'bad';
        setRes((r) => ({ ...r, move: grade }));
        setMoveInfo({ san: m!.san, bestSan: best ? uciToSan(puzzle.fen, best.move) : '', bestUci: best?.move ?? '', loss });
        setBusy(false);
      }).catch(() => { setFen(back); setLast(null); setBusy(false); setNoEngine(true); });
      return true;
    }
    if (step === 'reply' && !replyInfo) {
      const before = fen;
      setFen(c.fen()); setLast([from, to]); setBusy(true);
      const eng = getAnalysisEngine();
      Promise.all([eng.analyse(before, { depth: 14 }), c.isGameOver() ? Promise.resolve([] as EngineLine[]) : eng.analyse(c.fen(), { depth: 14 })]).then(([b, a]) => {
        const best = b[0];
        const theirs = c.isCheckmate() ? 10000 : c.isDraw() ? 0 : -evalOf(a[0]);
        const ok = best?.move === m!.from + m!.to + (m!.promotion ?? '') || evalOf(best) - theirs <= 40;
        setReplyInfo({ san: m!.san, bestSan: best ? uciToSan(before, best.move) : '', bestUci: best?.move ?? '', ok });
        setBusy(false);
      }).catch(() => { setFen(back); setLast(null); setBusy(false); setNoEngine(true); });
      return true;
    }
    return false;
  };

  const steps: Exclude<Step, 'done'>[] = ['hanging', 'threat', 'forcing', 'move', 'reply'];
  const gameOverAfterMove = step === 'reply' && new Chess(fen).isGameOver() && !replyInfo;

  // Every step: a question in the banner, its answer controls, then one button. After checking, the verdict replaces the question.
  const name = (sqs: string[]) => sqs.map((x) => `${PIECE_HE[new Chess(puzzle.fen).get(x as Square)!.type]} ב־${x}`).join(', ');
  const go = (label: string, onClick: () => void, disabled = false) => <Button size="lg" className="w-full" disabled={disabled} onClick={onClick}>{label}</Button>;
  let q = '', sub = '', ok: boolean | null = null, info: React.ReactNode = null, act: React.ReactNode = null;
  if (step === 'hanging') {
    q = 'אילו כלים שלכם בסכנה?'; sub = 'לחצו על כלים שאפשר לקחת מכם. אם אין, לחצו "בדיקה".';
    if (checked) {
      ok = Boolean(res.hanging);
      info = <><p>{facts.hanging.length ? `בסכנה: ${name(facts.hanging)} (בירוק).` : 'אין לכם כרגע כלים בסכנה.'}</p>{facts.oppHanging.length > 0 && <p>אצל היריב לא מוגנים: {name(facts.oppHanging)}.</p>}</>;
      act = go('הבא', () => next('threat'));
    } else act = go('בדיקה', () => { setRes((r) => ({ ...r, hanging: facts.hanging.length === picked.size && facts.hanging.every((x) => picked.has(x)) })); setChecked(true); });
  } else if (step === 'threat') {
    q = 'מה היריב מאיים?'; sub = 'אם זה היה תורו, מה המהלך הכי חזק שלו?';
    if (threat === null) { info = <Spinner label="Stockfish בודק את איומי היריב…" />; act = go('בדיקה', () => undefined, true); }
    else if (typeof threat === 'string') { info = <p>{threat === 'none' ? 'אתם בשח, והאיום הוא השח עצמו. קודם מטפלים בו.' : 'המנוע לא זמין, אז אי אפשר לבדוק את השלב הזה.'}</p>; act = go('הבא', () => { if (threat === 'none') setRes((r) => ({ ...r, threat: true })); next('forcing'); }); }
    else {
      const t = threat;
      info = <>
        {checked && <p>{t.real ? <>האיום הוא <b dir="ltr">{t.options.find((o) => o.uci === t.correct)?.san}</b> (החץ האדום). {t.size >= 5000 ? 'הוא מוביל למט.' : `הוא היה משפר את מצב היריב בכ־${(t.size / 100).toFixed(1)} נקודות.`}</> : 'אין ליריב איום ממשי. אפשר להתמקד בתוכנית שלכם.'}</p>}
        <div className="grid gap-2">{[...t.options, { uci: 'none', san: 'אין איום ממשי' }].map((o) => (
          <button key={o.uci} type="button" disabled={checked} onClick={() => setThreatPick(o.uci)} aria-pressed={threatPick === o.uci}
            className={clsx('min-h-[44px] rounded-xl px-4 text-start font-semibold transition-colors', checked && o.uci === t.correct ? 'keep-white bg-[#5f8f36] text-[#fff]' : checked && threatPick === o.uci ? 'keep-white bg-[#b8473a] text-[#fff]' : threatPick === o.uci ? 'bg-ink-600 text-white' : 'bg-ink-800 text-ink-100 hover:bg-ink-700')}><span dir={o.uci === 'none' ? undefined : 'ltr'}>{o.san}</span></button>))}</div>
      </>;
      if (checked) { ok = Boolean(res.threat); act = go('הבא', () => next('forcing')); }
      else act = go('בדיקה', () => { setRes((r) => ({ ...r, threat: threatPick === t.correct })); setChecked(true); }, !threatPick);
    }
  } else if (step === 'forcing') {
    q = 'כמה שחים והכאות יש לכם?'; sub = 'ספרו את כל המהלכים החוקיים מכל סוג.';
    const line = (l: string, a: string[]) => <p>{l} ({a.length}): <b dir="ltr">{a.join(', ') || 'אין'}</b></p>;
    if (checked) { ok = Boolean(res.checks && res.captures); info = <>{line('שחים', facts.forcing.checks)}{line('הכאות', facts.forcing.captures)}</>; act = go('הבא', () => next('move')); }
    else {
      info = <><Counter label="שחים" value={checksAns} onChange={setChecksAns} disabled={false} /><Counter label="הכאות" value={capsAns} onChange={setCapsAns} disabled={false} /></>;
      act = go('בדיקה', () => { setRes((r) => ({ ...r, checks: checksAns === Math.min(6, facts.forcing.checks.length), captures: capsAns === Math.min(6, facts.forcing.captures.length) })); setChecked(true); }, checksAns === null || capsAns === null);
    }
  } else if (step === 'move') {
    q = 'עכשיו שחקו את המהלך שלכם'; sub = 'השתמשו במה שמצאתם.';
    if (moveInfo) {
      ok = res.move !== 'bad';
      info = <p>{heb(res.move === 'best' ? `${moveInfo.san} הוא המהלך הטוב ביותר, או שווה לו.` : res.move === 'good' ? `${moveInfo.san} סביר, אבל ${moveInfo.bestSan} חזק יותר (החץ הירוק).` : `${moveInfo.san} מפסיד כ־${(moveInfo.loss / 100).toFixed(1)} נקודות לעומת ${moveInfo.bestSan} (החץ הירוק).`)}</p>;
      act = go('הבא', () => next('reply'));
    } else info = noEngine ? <p>המנוע לא זמין, אז אי אפשר לבדוק את המהלך.</p> : null;
  } else if (step === 'reply') {
    q = 'מה היריב יענה?'; sub = 'שחקו את התשובה הכי טובה שלו.';
    if (gameOverAfterMove) { info = <p>המשחק נגמר אחרי המהלך שלכם. אין ליריב תשובה.</p>; act = go('לתוצאה', () => finish({ reply: undefined })); }
    else if (replyInfo) {
      ok = replyInfo.ok;
      info = <p>{heb(replyInfo.ok ? `${replyInfo.san} היא התשובה הטובה של היריב. כך מחשבים קדימה.` : `היריב היה משחק ${replyInfo.bestSan} (החץ האדום), לא ${replyInfo.san}. חשבו על התשובה הכי חזקה שלו, לא על זו שהייתם רוצים.`)}</p>;
      act = go('לתוצאה', () => finish({ reply: replyInfo.ok }));
    }
  } else {
    q = 'סיכום החשיבה'; sub = '';
    info = <>
      <div className="space-y-1.5">
        {([['hanging', 'כלים בסכנה'], ['threat', 'איום היריב'], ['checks', 'ספירת שחים'], ['captures', 'ספירת הכאות']] as const).map(([k, l]) => <Row key={k} ok={Boolean(res[k])} label={l} />)}
        <Row ok={res.move !== 'bad'} label={`המהלך שבחרתם${res.move === 'best' ? ' (הטוב ביותר)' : ''}`} />
        {res.reply !== undefined && <Row ok={res.reply} label="ניבוי תשובת היריב" />}
      </div>
      <p>{!res.hanging || !res.threat ? 'הכי חשוב לשפר: לבדוק לפני כל מהלך מה בסכנה ומה היריב מאיים.' : res.move === 'bad' ? 'הסריקה הייתה טובה. עכשיו השתמשו בה כדי לבחור: קודם שחים והכאות.' : 'כך כדאי לחשוב לפני כל מהלך במשחק.'}</p>
    </>;
    act = onNext && <div className="flex"><NextBtn onClick={onNext} label={nextLabel} /></div>;
  }
  const at = step === 'done' ? steps.length : steps.indexOf(step);
  return (
    <Stage
      ask={busy ? <Banner tone={TONE.busy} icon={<Loader2 className="animate-spin" />} title="בודק את המהלך…" text="Stockfish משווה אותו למהלך הטוב ביותר" />
        : ok !== null ? <Banner tone={ok ? TONE.good : TONE.bad} icon={ok ? <Check /> : <X />} title={ok ? 'נכון!' : 'לא בדיוק'} text={q} />
          : <Banner tone={TONE.idle} icon={<Brain />} title={q} text={sub} />}
      board={<div className="relative h-full"><Confetti trigger={burst} />
        <Board id={'think-' + puzzle.id} fit={false} fen={fen} orientation={orientation} lastMove={last} highlights={highlights} arrows={arrows}
          onMove={(step === 'move' && !moveInfo) || (step === 'reply' && !replyInfo) ? onMove : undefined} allowMoves={!busy}
          onSquareTap={(sq) => {
            if (step !== 'hanging' || checked) return;
            const p = new Chess(fen).get(sq as Square);
            if (!p || p.color !== me || p.type === 'k') return;
            setPicked((s) => { const n = new Set(s); if (n.has(sq)) n.delete(sq); else n.add(sq); return n; });
          }} /></div>}
      act={act}
      info={<div className="space-y-3 text-[15px] leading-relaxed text-ink-100">{info}{at < steps.length && <p className="text-[13px] text-ink-200">שלב {at + 1} מתוך {steps.length} · אתם {me === 'w' ? 'לבן' : 'שחור'}</p>}</div>} />
  );
}

function Counter({ label, value, onChange, disabled }: { label: string; value: number | null; onChange: (n: number) => void; disabled: boolean }) {
  return (
    <div>
      <div className="mb-1 text-ink-200">{label}</div>
      <div className="flex gap-1">{[0, 1, 2, 3, 4, 5, 6].map((n) => (
        <button key={n} disabled={disabled} onClick={() => onChange(n)} className={clsx('h-11 min-w-0 flex-1 rounded-lg text-sm font-semibold transition-colors', value === n ? 'keep-white bg-[#5f8f36] text-[#fff]' : 'bg-ink-800 text-ink-100 hover:bg-ink-700')}>{n === 6 ? '6+' : n}</button>
      ))}</div>
    </div>
  );
}
function Feedback({ ok, text, extra, onNext, nextLabel = 'הבא', ltr }: { ok: boolean; text: string; extra?: string; onNext: () => void; nextLabel?: string; ltr?: boolean }) {
  return (
    <div className="pop-in space-y-2">
      <div className={clsx('flex gap-2 rounded-xl p-3', ok ? 'bg-jade-500/10 text-jade-100' : 'bg-red-500/10 text-red-100')}>
        {ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
        <div><b>{ok ? 'נכון!' : 'לא בדיוק.'}</b> <span dir={ltr ? 'auto' : undefined}>{text}</span>{extra && <div className="mt-1 text-ink-200">{extra}</div>}</div>
      </div>
      <Button size="sm" icon={<ArrowLeft className="h-3.5 w-3.5" />} onClick={onNext}>{nextLabel}</Button>
    </div>
  );
}
const Row = ({ ok, label }: { ok: boolean; label: string }) => <div className="flex items-center gap-2">{ok ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : <XCircle className="h-4 w-4 text-red-400" />}<span className="text-ink-100">{label}</span></div>;

/** Calculation drill: the board stays frozen; the user enters the whole line (own moves and replies). */
export function CalcDrill({ puzzle, onDone }: { puzzle: PuzzleDef; onDone?: (ok: boolean) => void }) {
  const me = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const L = puzzle.solution.length;
  const [line, setLine] = useState<{ uci: string; san: string }[]>([]);
  const [from, setFrom] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{ ok: boolean; at: number | null; why: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shownPly, setShownPly] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);
  const internal = useMemo(() => { const c = new Chess(puzzle.fen); for (const m of line) uciToMove(c, m.uci); return c; }, [puzzle.fen, line]);
  const solSan = useMemo(() => { const c = new Chess(puzzle.fen); return puzzle.solution.map((u) => uciToMove(c, u)!.san); }, [puzzle]);

  const tap = (sq: string) => {
    if (verdict || line.length >= L || internal.isGameOver()) return;
    if (!from) { const p = internal.get(sq as Square); if (p && p.color === internal.turn()) setFrom(sq); return; }
    if (sq === from) { setFrom(null); return; }
    const c = new Chess(internal.fen());
    try {
      const m = c.move({ from: from as Square, to: sq as Square, promotion: 'q' });
      setLine((l) => [...l, { uci: m.from + m.to + (m.promotion ?? ''), san: m.san }]);
    } catch { const p = internal.get(sq as Square); setFrom(p && p.color === internal.turn() ? sq : null); return; }
    setFrom(null);
  };

  const check = async () => {
    setBusy(true);
    // Exact match with the verified solution is always right; otherwise every move is graded by Stockfish.
    const exact = line.length === L && line.every((m, i) => m.uci === puzzle.solution[i]);
    if (exact) { setVerdict({ ok: true, at: null, why: 'בדיוק הווריאציה הנכונה — חישבתם את כל הדרך!' }); setBurst((b) => b + 1); setBusy(false); useProgress.getState().recordThink(thinkCalc(puzzle.id, true)); onDone?.(true); return; }
    const eng = getAnalysisEngine();
    const c = new Chess(puzzle.fen);
    for (let i = 0; i < line.length; i++) {
      const before = await eng.analyse(c.fen(), { depth: 14 });
      const mover = c.turn();
      const mv = uciToMove(c, line[i].uci)!;
      const after = c.isGameOver() ? [] : await eng.analyse(c.fen(), { depth: 14 });
      const val = c.isCheckmate() ? 10000 : c.isDraw() ? 0 : -evalOf(after[0]);
      const loss = evalOf(before[0]) - val;
      const isMine = mover === me;
      if (loss > (isMine ? 60 : 40) && before[0]?.move !== line[i].uci) {
        const best = uciToSan(new Chess(fenAt(puzzle.fen, line.slice(0, i))).fen(), before[0].move);
        setVerdict({ ok: false, at: i, why: isMine ? `המהלך ${i + 1} (${mv.san}) חלש: עדיף היה ${best}.` : `המהלך ${i + 1}: היריב לא חייב לשחק ${mv.san} — התשובה החזקה שלו היא ${best}. בחישוב תמיד מניחים את התשובה הטובה ביותר של היריב.` });
        setBusy(false); useProgress.getState().recordThink(thinkCalc(puzzle.id, false)); onDone?.(false); return;
      }
    }
    const short = line.length < L && !c.isCheckmate();
    setVerdict(short ? { ok: false, at: line.length, why: `הווריאציה נכונה עד כאן, אבל צריך לחשב ${L} מהלךים (כולל תשובות היריב).` } : { ok: true, at: null, why: 'Stockfish מאשר את כל הווריאציה שלכם — מהלך אחרי מהלך.' });
    if (!short) setBurst((b) => b + 1);
    setBusy(false); useProgress.getState().recordThink(thinkCalc(puzzle.id, !short)); onDone?.(!short);
  };

  const boardFen = shownPly === null ? puzzle.fen : fenAt(puzzle.fen, puzzle.solution.slice(0, shownPly + 1), true);
  const arrows: [string, string, string?][] = shownPly === null ? line.map((m, i) => [m.uci.slice(0, 2), m.uci.slice(2, 4), i % 2 === 0 ? 'rgba(74,222,128,0.85)' : 'rgba(239,68,68,0.75)']) : [];
  return (
    <div dir="rtl" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="relative">
        <Confetti trigger={burst} />
        <Board id={'calc-' + puzzle.id} fen={boardFen} orientation={me === 'w' ? 'white' : 'black'} arrows={arrows} highlights={from ? { [from]: SEL } : {}} onSquareTap={tap}
          lastMove={shownPly !== null ? [puzzle.solution[shownPly].slice(0, 2), puzzle.solution[shownPly].slice(2, 4)] : null} />
      </div>
      <div className="card space-y-3 p-4 text-sm">
        <div className="flex items-center gap-2 text-jade-300"><Brain className="h-4 w-4" />חישוב וריאציות · {L} מהלךים</div>
        <p className="text-ink-200">הלוח <b>לא זז</b>. חשבו בראש את כל הווריאציה — המהלךים שלכם <span className="text-jade-300">וגם</span> התשובות של היריב — והזינו אותם בלחיצה על משבצת המוצא ואז משבצת היעד. {me === 'w' ? 'אתם לבן.' : 'אתם שחור.'}</p>
        <ol className="space-y-1">
          {Array.from({ length: L }, (_, i) => (
            <li key={i} className={clsx('flex items-center gap-2 rounded-lg px-2 py-1.5', verdict?.at === i ? 'bg-red-500/15' : 'bg-ink-850')}>
              <span className={clsx('grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold keep-white text-white', i % 2 === 0 ? 'bg-jade-600' : 'bg-red-600')}>{i + 1}</span>
              <span className="text-ink-400">{i % 2 === 0 ? 'אתם' : 'היריב'}</span>
              <span dir="ltr" className="font-mono text-white">{line[i]?.san ?? (i === line.length ? '…' : '')}</span>
            </li>
          ))}
        </ol>
        {!verdict && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={!line.length || busy} loading={busy} onClick={check}>בדיקה</Button>
            <Button variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} disabled={!line.length} onClick={() => { setLine((l) => l.slice(0, -1)); setFrom(null); }}>מחק אחרון</Button>
          </div>
        )}
        {verdict && (
          <div className="space-y-2 pop-in">
            <Feedback ok={verdict.ok} text={verdict.why} onNext={() => setShownPly(0)} nextLabel="הצג את הפתרון על הלוח" />
            {shownPly !== null && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="secondary" disabled={shownPly <= 0} onClick={() => setShownPly((p) => Math.max(0, (p ?? 0) - 1))}>→</Button>
                <span dir="ltr" className="font-mono text-xs text-ink-200">{solSan.map((s, i) => <span key={i} className={i === shownPly ? 'text-yellow-300' : ''}>{s} </span>)}</span>
                <Button size="sm" variant="secondary" disabled={shownPly >= L - 1} onClick={() => setShownPly((p) => Math.min(L - 1, (p ?? 0) + 1))}>←</Button>
                <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setShownPly(null)}>הקו שלי</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function fenAt(start: string, ucis: (string | { uci: string })[], _show = false) {
  const c = new Chess(start);
  for (const u of ucis) uciToMove(c, typeof u === 'string' ? u : u.uci);
  return c.fen();
}
const thinkCalc = (id: string, ok: boolean): ThinkResult => ({ ts: Date.now(), puzzleId: id, kind: 'calc', hanging: ok, threat: ok, checks: ok, captures: ok, move: ok ? 'best' : 'bad', reply: ok });
