// "Think like a master": a guided thinking routine on a verified puzzle position.
// Each step is checked against facts computed from the position (chess.js) or against Stockfish:
//  1. which of my pieces can be won (hanging)?   2. what does the opponent threaten (null move + engine)?
//  3. how many checks / captures do I have?       4. play a candidate move (engine-graded)
//  5. predict the opponent's best reply (engine-graded).
// CalcDrill: enter a whole variation on a frozen board, then the line is checked move by move.
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Chess, type Square } from 'chess.js';
import { CheckCircle2, XCircle, Brain, ArrowLeft, RotateCcw, Eye } from 'lucide-react';
import { Board } from './Board';
import { Button, Spinner } from './ui';
import { Confetti } from './Confetti';
import type { PuzzleDef } from '../data/puzzles';
import { hangingSquares, nullMoveFen, forcingCounts, PIECE_HE } from '../lib/scan';
import { getAnalysisEngine, type EngineLine } from '../lib/engine';
import { uciToMove, uciToSan } from '../lib/chess-utils';
import { useProgress, type ThinkResult } from '../store/progress';
import { PUZZLES_HE } from '../data/puzzles-he';

const evalOf = (l?: EngineLine) => (l ? (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.cp ?? 0) : 0);
const SEL = 'rgba(250, 204, 21, 0.55)';
const OK = 'rgba(74, 222, 128, 0.55)';
const BAD = 'rgba(239, 68, 68, 0.5)';

type Step = 'hanging' | 'threat' | 'forcing' | 'move' | 'reply' | 'done';
const STEP_HE: Record<Exclude<Step, 'done'>, string> = { hanging: 'מה לא מוגן?', threat: 'מה היריב מאיים?', forcing: 'שחים והכאות', move: 'מהלך מועמד', reply: 'תגובת היריב' };

interface ThreatInfo { options: { uci: string; san: string }[]; correct: string; real: boolean; size: number }

export function ThinkDrill({ puzzle, onDone }: { puzzle: PuzzleDef; onDone?: (r: ThinkResult) => void }) {
  const me = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const opp = me === 'w' ? 'b' : 'w';
  const orientation = me === 'w' ? 'white' : 'black';
  const facts = useMemo(() => ({ hanging: hangingSquares(puzzle.fen, me), forcing: forcingCounts(puzzle.fen), oppHanging: hangingSquares(puzzle.fen, opp) }), [puzzle.fen, me, opp]);
  const [step, setStep] = useState<Step>('hanging');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [res, setRes] = useState<Partial<Record<'hanging' | 'threat' | 'checks' | 'captures' | 'reply', boolean>> & { move?: 'best' | 'good' | 'bad' }>({});
  const [checked, setChecked] = useState(false);
  const [threat, setThreat] = useState<ThreatInfo | null | 'none'>(null);
  const [threatPick, setThreatPick] = useState<string | null>(null);
  const [checksAns, setChecksAns] = useState<number | null>(null);
  const [capsAns, setCapsAns] = useState<number | null>(null);
  const [fen, setFen] = useState(puzzle.fen);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const [moveInfo, setMoveInfo] = useState<{ san: string; bestSan: string; bestUci: string; loss: number } | null>(null);
  const [replyInfo, setReplyInfo] = useState<{ san: string; bestSan: string; bestUci: string; ok: boolean } | null>(null);
  const [burst, setBurst] = useState(0);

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
      if (!best) { setThreat('none'); return; }
      // Threat size: how much better the opponent's position is if they could move again now.
      const size = evalOf(best) + evalOf(nowL[0]);
      const c = new Chess(nf);
      const all = c.moves({ verbose: true });
      const bestSan = uciToSan(nf, best.move);
      const decoys = all.filter((m) => m.san !== bestSan && (m.captured || /[+#]/.test(m.san))).concat(all.filter((m) => m.san !== bestSan && !m.captured))
        .filter((m, i, a) => a.findIndex((x) => x.san === m.san) === i).slice(0, 2).map((m) => ({ uci: m.from + m.to + (m.promotion ?? ''), san: m.san }));
      const options = [{ uci: best.move, san: bestSan }, ...decoys].sort(() => Math.random() - 0.5);
      setThreat({ options, correct: size >= 120 ? best.move : 'none', real: size >= 120, size });
    })().catch(() => live && setThreat('none'));
    return () => { live = false; };
  }, [puzzle.fen]);

  const highlights: Record<string, string> = {};
  if (step === 'hanging') {
    for (const sq of picked) highlights[sq] = SEL;
    if (checked) { for (const sq of facts.hanging) highlights[sq] = OK; for (const sq of picked) if (!facts.hanging.includes(sq)) highlights[sq] = BAD; }
  }
  const arrows: [string, string, string?][] = [];
  if (step === 'threat' && checked && threat && threat !== 'none' && threat.real) arrows.push([threat.correct.slice(0, 2), threat.correct.slice(2, 4), 'rgba(239,68,68,0.85)']);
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
      }).catch(() => setBusy(false));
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
      }).catch(() => setBusy(false));
      return true;
    }
    return false;
  };

  const steps: Exclude<Step, 'done'>[] = ['hanging', 'threat', 'forcing', 'move', 'reply'];
  const gameOverAfterMove = step === 'reply' && new Chess(fen).isGameOver() && !replyInfo;
  const he = PUZZLES_HE[puzzle.id];

  return (
    <div dir="rtl" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="relative">
        <Confetti trigger={burst} />
        <Board id={'think-' + puzzle.id} fen={fen} orientation={orientation} lastMove={last} highlights={highlights} arrows={arrows}
          onMove={(step === 'move' && !moveInfo) || (step === 'reply' && !replyInfo) ? onMove : undefined} allowMoves={!busy}
          onSquareTap={(sq) => {
            if (step !== 'hanging' || checked) return;
            const p = new Chess(fen).get(sq as Square);
            if (!p || p.color !== me || p.type === 'k') return;
            setPicked((s) => { const n = new Set(s); if (n.has(sq)) n.delete(sq); else n.add(sq); return n; });
          }} />
      </div>
      <div className="space-y-3">
        <div className="card p-4">
          <div className="flex items-center gap-2 text-sm text-jade-300"><Brain className="h-4 w-4" />חשוב כמו מאסטר · {me === 'w' ? 'אתם לבן' : 'אתם שחור'}</div>
          <ol className="mt-3 flex gap-1">{steps.map((s, i) => <li key={s} title={STEP_HE[s]} className={clsx('h-1.5 flex-1 rounded-full transition-all duration-300', step === 'done' || steps.indexOf(step as never) > i ? 'bg-jade-400' : step === s ? 'bg-yellow-300' : 'bg-ink-700')} />)}</ol>

          {step === 'hanging' && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="font-semibold text-white">1. אילו מהכלים <u>שלכם</u> היריב יכול לזכות בהם עכשיו?</div>
              <p className="text-ink-300">לחצו על הלוח על כל כלי שלכם שמותקף ולא מוגן (או מותקף על ידי כלי זול ממנו). אם אין — לחצו "בדיקה" בלי לסמן.</p>
              {!checked ? <Button onClick={() => { const ok = facts.hanging.length === picked.size && facts.hanging.every((s) => picked.has(s)); setRes((r) => ({ ...r, hanging: ok })); setChecked(true); }}>בדיקה</Button> : (
                <Feedback ok={Boolean(res.hanging)} text={facts.hanging.length ? `כלים בסכנה: ${facts.hanging.map((s) => `${PIECE_HE[new Chess(fen).get(s as Square)!.type]} ב־${s}`).join(', ')} (מסומנים בירוק).` : 'אין לכם כרגע כלים בסכנה.'}
                  extra={facts.oppHanging.length ? `ושימו לב: אצל היריב לא מוגנים — ${facts.oppHanging.map((s) => `${PIECE_HE[new Chess(fen).get(s as Square)!.type]} ב־${s}`).join(', ')}.` : undefined}
                  onNext={() => next('threat')} />
              )}
            </div>
          )}

          {step === 'threat' && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="font-semibold text-white">2. אם היה עכשיו תור היריב — מה המהלך הכי חזק שלו?</div>
              {threat === null ? <Spinner label="Stockfish בודק את איומי היריב…" /> : threat === 'none' ? (
                <><p className="text-ink-300">אתם בשח — האיום הוא השח עצמו. חייבים לטפל בו קודם.</p><Button onClick={() => { setRes((r) => ({ ...r, threat: true })); next('forcing'); }}>הבנתי</Button></>
              ) : (
                <>
                  <div className="grid gap-2">
                    {[...threat.options, { uci: 'none', san: 'אין איום ממשי' }].map((o) => (
                      <button key={o.uci} disabled={checked} onClick={() => setThreatPick(o.uci)}
                        className={clsx('rounded-xl border px-3 py-2 text-start transition', checked && o.uci === threat.correct ? 'border-jade-500 bg-jade-500/15' : checked && threatPick === o.uci ? 'border-red-500 bg-red-500/10' : threatPick === o.uci ? 'border-yellow-400 bg-yellow-400/10' : 'border-ink-600 hover:border-ink-400')}>
                        <span dir="ltr" className="font-mono">{o.uci === 'none' ? '' : o.san}</span>{o.uci === 'none' && o.san}
                      </button>
                    ))}
                  </div>
                  {!checked ? <Button disabled={!threatPick} onClick={() => { setRes((r) => ({ ...r, threat: threatPick === threat.correct })); setChecked(true); }}>בדיקה</Button> : (
                    <Feedback ok={Boolean(res.threat)} text={threat.real ? `האיום: ${threat.options.find((o) => o.uci === threat.correct)?.san} (חץ אדום). לפי Stockfish הוא היה משפר את מצב היריב בכ־${(threat.size / 100).toFixed(1)} נקודות.` : 'Stockfish לא מוצא ליריב איום ממשי (שיפור של פחות מנקודה אחת) — אפשר להתמקד בתוכנית שלכם.'} onNext={() => next('forcing')} />
                  )}
                </>
              )}
            </div>
          )}

          {step === 'forcing' && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="font-semibold text-white">3. ספרו את המהלכים הכופים שלכם</div>
              <Counter label="כמה שחים חוקיים יש לכם?" value={checksAns} onChange={setChecksAns} disabled={checked} />
              <Counter label="כמה הכאות חוקיות יש לכם?" value={capsAns} onChange={setCapsAns} disabled={checked} />
              {!checked ? <Button disabled={checksAns === null || capsAns === null} onClick={() => {
                const cOk = checksAns === Math.min(6, facts.forcing.checks.length); const kOk = capsAns === Math.min(6, facts.forcing.captures.length);
                setRes((r) => ({ ...r, checks: cOk, captures: kOk })); setChecked(true);
              }}>בדיקה</Button> : (
                <Feedback ok={Boolean(res.checks && res.captures)} text={`שחים (${facts.forcing.checks.length}): ${facts.forcing.checks.join(', ') || 'אין'}. הכאות (${facts.forcing.captures.length}): ${facts.forcing.captures.join(', ') || 'אין'}.`} ltr onNext={() => next('move')} />
              )}
            </div>
          )}

          {step === 'move' && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="font-semibold text-white">4. עכשיו בחרו מהלך ושחקו אותו על הלוח</div>
              {!moveInfo ? (busy ? <Spinner label="Stockfish בודק…" /> : <p className="text-ink-300">השתמשו במה שמצאתם: כלים תלויים, האיום של היריב, השחים וההכאות. {he?.hint && <span className="text-ink-400">רמז: {he.hint}</span>}</p>) : (
                <Feedback ok={res.move !== 'bad'} text={res.move === 'best' ? `${moveInfo.san} — מצוין, זה המהלך הטוב ביותר (או שווה לו).` : res.move === 'good' ? `${moveInfo.san} — מהלך סביר, אבל ${moveInfo.bestSan} חזק יותר (חץ ירוק).` : `${moveInfo.san} מפסיד כ־${(moveInfo.loss / 100).toFixed(1)} נקודות לעומת ${moveInfo.bestSan} (חץ ירוק).`}
                  onNext={() => { setChecked(false); setStep('reply'); }} nextLabel="לשלב האחרון" />
              )}
            </div>
          )}

          {step === 'reply' && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="font-semibold text-white">5. מה היריב יענה? שחקו את המהלך שלו</div>
              {gameOverAfterMove ? (<><p className="text-jade-200">המשחק נגמר אחרי המהלך שלכם — אין ליריב תשובה.</p><Button onClick={() => finish({ reply: null as never })}>לסיכום</Button></>) :
                !replyInfo ? (busy ? <Spinner label="Stockfish בודק…" /> : <p className="text-ink-300">הזיזו כלי של היריב: מה התשובה הכי טובה שלו למהלך שלכם?</p>) : (
                  <Feedback ok={replyInfo.ok} text={replyInfo.ok ? `נכון — ${replyInfo.san} היא התשובה הטובה של היריב. ככה מחשבים קדימה!` : `היריב היה משחק ${replyInfo.bestSan} (חץ אדום), לא ${replyInfo.san}. חשבו תמיד על התשובה הכי חזקה של היריב — לא על זו שאתם מקווים לה.`}
                    onNext={() => finish({ reply: replyInfo.ok })} nextLabel="לסיכום" />
                )}
            </div>
          )}

          {step === 'done' && (
            <div className="mt-3 space-y-2 text-sm pop-in">
              <div className="font-semibold text-white">סיכום החשיבה</div>
              {([['hanging', 'כלים בסכנה'], ['threat', 'איום היריב'], ['checks', 'ספירת שחים'], ['captures', 'ספירת הכאות']] as const).map(([k, l]) => <Row key={k} ok={Boolean(res[k])} label={l} />)}
              <Row ok={res.move !== 'bad'} label={`המהלך שבחרתם${res.move === 'best' ? ' (הטוב ביותר)' : ''}`} />
              {res.reply !== undefined && res.reply !== null && <Row ok={res.reply} label="ניבוי תשובת היריב" />}
              <p className="pt-1 text-xs text-ink-400">{!res.hanging || !res.threat ? 'הכי חשוב לשפר: הסריקה לפני המהלך — מה בסכנה ומה היריב מאיים. זה מה שמונע את רוב הטעויות.' : res.move === 'bad' ? 'הסריקה הייתה טובה — עכשיו השתמשו בה כדי לבחור: מהלכים כופים קודם.' : 'תהליך חשיבה מצוין. כך משחקים בכל מהלך במשחק אמיתי.'}</p>
            </div>
          )}
        </div>
        <div className="text-[11px] text-ink-500">העמדה היא חידה מאומתת ({he?.title ?? puzzle.title}). התשובות בשלבים 1 ו־3 מחושבות מהעמדה עצמה; שלבים 2, 4 ו־5 נבדקים עם Stockfish.</div>
      </div>
    </div>
  );
}

function Counter({ label, value, onChange, disabled }: { label: string; value: number | null; onChange: (n: number) => void; disabled: boolean }) {
  return (
    <div>
      <div className="mb-1 text-ink-200">{label}</div>
      <div className="flex flex-wrap gap-1.5">{[0, 1, 2, 3, 4, 5, 6].map((n) => (
        <button key={n} disabled={disabled} onClick={() => onChange(n)} className={clsx('h-9 w-10 rounded-lg border text-sm font-semibold transition', value === n ? 'border-yellow-400 bg-yellow-400/15 text-white' : 'border-ink-600 text-ink-200 hover:border-ink-400')}>{n === 6 ? '6+' : n}</button>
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
