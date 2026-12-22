import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Play, Pause, ChevronRight, ChevronLeft, RotateCcw, AlertTriangle, CheckCircle2, XCircle, Lightbulb } from 'lucide-react';
import { Board } from './Board';
import { Button, Badge } from './ui';
import { PuzzleSolver } from './PuzzleSolver';
import { Confetti } from './Confetti';
import { ARROW, MARK_COLOR, CONCEPT_GROUP_HE, type Concept } from '../data/concepts';
import { practicePuzzle } from '../lib/training';
import { useProgress } from '../store/progress';
import { playSound } from '../lib/sound';

interface Frame { fen: string; lastMove: [string, string] | null; say: string; arrows: [string, string, string][]; highlights: Record<string, string>; san?: string }

function buildFrames(c: Concept): Frame[] {
  let board = new Chess(c.demo.fen);
  const frames: Frame[] = [];
  for (const st of c.demo.steps) {
    let lastMove: [string, string] | null = null;
    let san: string | undefined;
    if (st.fen) board = new Chess(st.fen);
    if (st.move) { const m = board.move(st.move); lastMove = [m.from, m.to]; san = m.san; }
    frames.push({
      fen: board.fen(), lastMove, san,
      say: st.say || (san ? `${board.turn() === 'w' ? 'שחור' : 'לבן'} משחק ${san}.` : ''),
      arrows: (st.arrows ?? []).map(([a, b, col]) => [a, b, ARROW[col]]),
      highlights: Object.fromEntries(Object.entries(st.marks ?? {}).map(([sq, m]) => [sq, MARK_COLOR[m]])),
    });
  }
  return frames;
}

/** Step-by-step animated demonstration with narration, autoplay, and keyboard-free controls. */
export function DemoPlayer({ concept, onFinished }: { concept: Concept; onFinished?: () => void }) {
  const frames = useMemo(() => buildFrames(concept), [concept]);
  const [i, setI] = useState(-1); // -1 = start position
  const [playing, setPlaying] = useState(false);
  const finishedRef = useRef(false);
  const frame = i >= 0 ? frames[i] : { fen: new Chess(concept.demo.fen).fen(), lastMove: null, say: 'לחצו ▶ כדי לראות את ההדגמה צעד אחר צעד.', arrows: [], highlights: {} } as Frame;
  const orientation = concept.demo.orientation ?? (concept.demo.fen.split(' ')[1] === 'b' && concept.group !== 'tactic' ? 'black' : 'white');

  useEffect(() => {
    if (!playing) return;
    if (i >= frames.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => x + 1), i < 0 ? 300 : Math.max(2200, frames[i].say.length * 55));
    return () => clearTimeout(t);
  }, [playing, i, frames]);
  useEffect(() => {
    if (i === frames.length - 1 && !finishedRef.current) { finishedRef.current = true; onFinished?.(); }
  }, [i, frames.length, onFinished]);

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
      <div>
        <Board id={'demo-' + concept.id} fen={frame.fen} orientation={orientation} lastMove={frame.lastMove} arrows={frame.arrows} highlights={frame.highlights} fit={false} />
      </div>
      <div className="flex flex-col">
        <div className="mb-2 flex items-center gap-1.5">
          {frames.map((_, k) => (
            <button key={k} onClick={() => { setPlaying(false); setI(k); }} aria-label={`שלב ${k + 1}`}
              className={clsx('h-2 flex-1 rounded-full transition-all duration-300', k <= i ? 'bg-jade-400' : 'bg-ink-700 hover:bg-ink-600')} />
          ))}
        </div>
        <div key={i} className="caption-in min-h-[96px] rounded-2xl border border-ink-700 bg-ink-850 p-4 text-[15px] leading-relaxed text-ink-50">
          {frame.san && <span className="mb-1 inline-block rounded-md bg-ink-700 px-1.5 py-0.5 font-mono text-xs text-white" dir="ltr">{frame.san}</span>}
          <p>{frame.say}</p>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" variant="secondary" aria-label="הקודם" icon={<ChevronRight className="h-4 w-4" />} disabled={i < 0} onClick={() => { setPlaying(false); setI((x) => Math.max(-1, x - 1)); }} />
          <Button size="sm" className={clsx(!playing && i < 0 && 'pulse-ring')} icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            onClick={() => { if (i >= frames.length - 1) setI(-1); setPlaying((p) => !p); }}>{playing ? 'השהה' : i >= frames.length - 1 ? 'מההתחלה' : i < 0 ? 'הפעל הדגמה' : 'המשך'}</Button>
          <Button size="sm" variant="secondary" aria-label="הבא" icon={<ChevronLeft className="h-4 w-4" />} disabled={i >= frames.length - 1} onClick={() => { setPlaying(false); setI((x) => x + 1); }} />
          {i >= 0 && <Button size="sm" variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setPlaying(false); setI(-1); }}>איפוס</Button>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-ink-400">
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: MARK_COLOR.piece }} />הכלי החשוב</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: MARK_COLOR.target }} />מטרה / מותקף</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: MARK_COLOR.safe }} />הצלחה / בטוח</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: MARK_COLOR.line }} />קו / משבצת חשובה</span>
        </div>
      </div>
    </div>
  );
}

/** "Now you try": a verified puzzle for tactics, or a position with accepted moves for principles. */
export function ConceptPractice({ concept, onSolved }: { concept: Concept; onSolved?: (ok: boolean) => void }) {
  if (!('fen' in concept.tryIt)) {
    const p = practicePuzzle(concept.tryIt, concept.demo.fen);
    if (!p) return null;
    return <PuzzleSolver puzzle={p} compact onResult={(ok) => onSolved?.(ok)} />;
  }
  return <AcceptMove t={concept.tryIt} onSolved={onSolved} />;
}

function AcceptMove({ t, onSolved }: { t: { fen: string; prompt: string; accept: string[]; success: string; hint: string }; onSolved?: (ok: boolean) => void }) {
  const [fen, setFen] = useState(t.fen);
  const [state, setState] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [last, setLast] = useState<[string, string] | null>(null);
  const [hint, setHint] = useState(false);
  const [burst, setBurst] = useState(0);
  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen);
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setFen(c.fen()); setLast([m.from, m.to]);
    if (t.accept.includes(m.san.replace(/[+#]$/, '')) || t.accept.includes(m.san)) { setState('right'); setBurst((b) => b + 1); playSound('success'); onSolved?.(true); }
    else { setState('wrong'); playSound('error'); }
    return true;
  };
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
      <div className="relative">
        <Confetti trigger={burst} />
        <Board id="accept-move" fen={fen} orientation={t.fen.split(' ')[1] === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={state === 'idle'} lastMove={last}
          badge={last ? { square: last[1], kind: state === 'right' ? 'correct' : 'wrong' } : null} fit={false} />
      </div>
      <div className="space-y-3">
        <p className="text-[15px] text-white">{t.prompt}</p>
        {state === 'right' && <div className="pop-in flex gap-2 rounded-xl bg-jade-500/10 p-3 text-sm text-jade-100"><CheckCircle2 className="h-4 w-4 shrink-0" />{t.success} מהלכים טובים כאן: <span dir="ltr">{t.accept.join(', ')}</span></div>}
        {state === 'wrong' && <div className="pop-in flex gap-2 rounded-xl bg-red-500/10 p-3 text-sm text-red-100"><XCircle className="h-4 w-4 shrink-0" />המהלך הזה חוקי, אבל לא מתאים לרעיון של השיעור. נסו שוב.</div>}
        {hint && state !== 'right' && <div className="pop-in flex gap-2 rounded-xl bg-ink-850 p-3 text-sm text-ink-200"><Lightbulb className="h-4 w-4 shrink-0 text-yellow-300" />{t.hint}</div>}
        <div className="flex gap-2">
          {state === 'wrong' && <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setFen(t.fen); setLast(null); setState('idle'); }}>נסו שוב</Button>}
          {state !== 'right' && !hint && <Button size="sm" variant="ghost" icon={<Lightbulb className="h-4 w-4" />} onClick={() => setHint(true)}>רמז</Button>}
        </div>
      </div>
    </div>
  );
}

/** Quick knowledge test with instant feedback. */
export function ConceptQuiz({ concept, onDone }: { concept: Concept; onDone?: (correct: number, total: number) => void }) {
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const q = concept.quiz[qi];
  const choose = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.correct;
    playSound(ok ? 'success' : 'error');
    if (ok) setScore((s) => s + 1);
  };
  const next = () => {
    if (qi + 1 >= concept.quiz.length) { setDone(true); onDone?.(score, concept.quiz.length); return; }
    setQi((x) => x + 1); setPicked(null);
  };
  if (done) return (
    <div className="pop-in rounded-2xl border border-ink-700 bg-ink-850 p-5 text-center">
      <div className="font-display text-3xl font-bold text-white">{score}/{concept.quiz.length}</div>
      <p className="mt-1 text-sm text-ink-300">{score === concept.quiz.length ? 'מושלם! הבנתם את הנושא.' : 'כמעט! כדאי לצפות שוב בהדגמה.'}</p>
      <Button size="sm" variant="ghost" className="mt-3" onClick={() => { setQi(0); setPicked(null); setScore(0); setDone(false); }}>שוב</Button>
    </div>
  );
  return (
    <div key={qi} className="pop-in">
      <div className="mb-2 flex items-center justify-between text-xs text-ink-400"><span>שאלה {qi + 1} מתוך {concept.quiz.length}</span><span>{score} נכונות</span></div>
      <p className="mb-3 text-[15px] font-medium text-white">{q.q}</p>
      <div className="grid gap-2">
        {q.options.map((o, k) => (
          <button key={k} onClick={() => choose(k)} disabled={picked !== null}
            className={clsx('rounded-xl border p-3 text-right text-sm transition-all duration-200',
              picked === null ? 'border-ink-600 bg-ink-850 hover:-translate-y-0.5 hover:border-jade-500/60' :
              k === q.correct ? 'border-jade-500 bg-jade-500/15 text-jade-100' : k === picked ? 'shake border-red-500 bg-red-500/10 text-red-100' : 'border-ink-700 opacity-60')}>
            {o}
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className="pop-in mt-3 rounded-xl bg-ink-850 p-3 text-sm text-ink-200">
          <b className={picked === q.correct ? 'text-jade-300' : 'text-red-300'}>{picked === q.correct ? 'נכון! ' : 'לא בדיוק. '}</b>{q.why}
          <div className="mt-2"><Button size="sm" onClick={next}>{qi + 1 >= concept.quiz.length ? 'סיום' : 'השאלה הבאה'}</Button></div>
        </div>
      )}
    </div>
  );
}

/** Full concept lesson: explanation → animated demo → common mistake → try it → quiz. */
export function ConceptLesson({ concept }: { concept: Concept }) {
  const recordConcept = useProgress((s) => s.recordConcept);
  const progress = useProgress((s) => s.concepts[concept.id]);
  return (
    <div dir="rtl" className="space-y-5 stagger">
      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="h-display text-2xl text-white sm:text-3xl">{concept.he}</h1>
          <span className="text-sm text-ink-400" dir="ltr">{concept.en}</span>
          <Badge>{CONCEPT_GROUP_HE[concept.group]}</Badge>
        </div>
        <p className="mt-3 max-w-3xl text-[16px] leading-relaxed text-ink-100">{concept.simple}</p>
      </div>
      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-display text-lg font-semibold text-white">1. הדגמה מונפשת</h2>
        <DemoPlayer concept={concept} onFinished={() => recordConcept(concept.id, { seenDemo: true })} />
      </section>
      <section className="flex gap-3 rounded-2xl border border-orange-400/25 bg-orange-400/5 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-300" />
        <div><h2 className="font-semibold text-orange-100">טעות נפוצה</h2><p className="mt-1 text-sm leading-relaxed text-orange-50/90">{concept.mistake}</p></div>
      </section>
      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-display text-lg font-semibold text-white">2. עכשיו תורכם {progress?.practiceSolved && <CheckCircle2 className="inline h-4 w-4 text-jade-400" />}</h2>
        <ConceptPractice concept={concept} onSolved={(ok) => ok && recordConcept(concept.id, { practiceSolved: true })} />
      </section>
      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-display text-lg font-semibold text-white">3. מבחן קצר</h2>
        <ConceptQuiz concept={concept} onDone={(c, t) => recordConcept(concept.id, { quizCorrect: c, quizTotal: t })} />
      </section>
    </div>
  );
}
