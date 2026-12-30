import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Play, Pause, ChevronRight, ChevronLeft, RotateCcw, AlertTriangle, BookOpen, Check, CheckCircle2, Hand, Lightbulb, X } from 'lucide-react';
import { Stage, StagePage } from './Stage';
import { Banner, NextBtn, TONE, heb } from './PuzzleParts';
import { Act } from './RoomShell';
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
export function DemoPlayer({ concept, onFinished, onNext }: { concept: Concept; onFinished?: () => void; onNext?: () => void }) {
  const frames = useMemo(() => buildFrames(concept), [concept]);
  const [i, setI] = useState(-1); // -1 = start position
  const [playing, setPlaying] = useState(false);
  const finishedRef = useRef(false);
  const frame = i >= 0 ? frames[i] : { fen: new Chess(concept.demo.fen).fen(), lastMove: null, say: onNext ? concept.simple : 'לחצו על "הפעילו" כדי לראות את הרעיון צעד אחר צעד.', arrows: [], highlights: {} } as Frame;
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

  const end = i >= frames.length - 1;
  const step = (n: number) => { setPlaying(false); setI(Math.max(-1, Math.min(frames.length - 1, n))); };
  const used = new Set(Object.values(frame.highlights));
  return (
    <Stage
      ask={<Banner tone={TONE.idle} icon={<BookOpen />} title={concept.he} text={i < 0 ? `הדגמה ב־${frames.length} צעדים` : `צעד ${i + 1} מתוך ${frames.length}`} />}
      board={<Board id={'demo-' + concept.id} fen={frame.fen} orientation={orientation} lastMove={frame.lastMove} arrows={frame.arrows} highlights={frame.highlights} allowMoves={false} fit={false} />}
      act={<div className="flex gap-2">
        <Act icon={<ChevronRight />} label="הקודם" disabled={i < 0} onClick={() => step(i - 1)} />
        {end && onNext ? <><Act icon={<RotateCcw />} label="שוב" onClick={() => { setI(-1); setPlaying(true); }} /><NextBtn onClick={onNext} label="לתרגול" /></>
          : <><Button size="lg" className="min-w-0 flex-[1.3] !px-2" icon={playing ? <Pause className="h-4 w-4" /> : end ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={() => { if (end) setI(-1); setPlaying((p) => !p); }}>{playing ? 'עצרו' : end ? 'מההתחלה' : i < 0 ? 'הפעילו' : 'המשיכו'}</Button><Act icon={<ChevronLeft />} label="הבא" disabled={end} onClick={() => step(i + 1)} /></>}
      </div>}
      info={<div className="space-y-3 text-[16px] leading-relaxed text-ink-100">
        <p key={i} className="caption-in">{frame.san && <b className="me-1.5 rounded-md bg-ink-700 px-1.5 py-0.5 text-sm text-white" dir="ltr">{frame.san}</b>}{heb(frame.say)}</p>
        {used.size > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-200">{(['piece', 'target', 'safe', 'line'] as const).filter((k) => used.has(MARK_COLOR[k])).map((k) => <span key={k} className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: MARK_COLOR[k] }} />{{ piece: 'הכלי החשוב', target: 'מטרה', safe: 'בטוח', line: 'קו חשוב' }[k]}</span>)}</div>}
        {end && onNext && <p className="pop-in rounded-xl bg-orange-400/10 p-3 text-[15px]"><b className="text-orange-300">טעות נפוצה: </b>{heb(concept.mistake.replace(/^טעות נפוצה:\s*/, ''))}</p>}
      </div>} />
  );
}

/** "Now you try": a verified puzzle for tactics, or a position with accepted moves for principles. */
interface PracticeProps { onSolved?: (ok: boolean) => void; onNext?: () => void; nextLabel?: string }
export function ConceptPractice({ concept, ...rest }: { concept: Concept } & PracticeProps) {
  if (!('fen' in concept.tryIt)) {
    const p = practicePuzzle(concept.tryIt, concept.demo.fen);
    if (!p) return null;
    return <PuzzleSolver puzzle={p} onResult={rest.onSolved} onNext={rest.onNext} nextLabel={rest.nextLabel} />;
  }
  return <AcceptMove t={concept.tryIt} {...rest} />;
}

function AcceptMove({ t, onSolved, onNext, nextLabel = 'הבא' }: PracticeProps & { t: { fen: string; prompt: string; accept: string[]; success: string; hint: string } }) {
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
  const retry = () => { setFen(t.fen); setLast(null); setState('idle'); };
  return (
    <Stage
      ask={state === 'right' ? <Banner tone={TONE.good} icon={<Check />} title="נכון!" text="" /> : state === 'wrong' ? <Banner tone={TONE.bad} icon={<X />} title="לא המהלך הזה" text="הוא חוקי, אבל לא מתאים לרעיון של השיעור." /> : <Banner tone={TONE.idle} icon={<Hand />} title="עכשיו תורכם" text={t.prompt} />}
      board={<div className="relative h-full"><Confetti trigger={burst} />
        <Board id="accept-move" fen={fen} orientation={t.fen.split(' ')[1] === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={state === 'idle'} lastMove={last}
          badge={last ? { square: last[1], kind: state === 'right' ? 'correct' : 'wrong' } : null} fit={false} /></div>}
      act={<div className="flex gap-2">
        {state === 'wrong' ? <Button size="lg" className="flex-[1.6]" icon={<RotateCcw className="h-4 w-4" />} onClick={retry}>נסו שוב</Button> : state === 'idle' ? <Act icon={<Lightbulb />} label="רמז" disabled={hint} onClick={() => setHint(true)} /> : <Act icon={<RotateCcw />} label="שוב" onClick={retry} />}
        {onNext && (state === 'right' ? <NextBtn onClick={onNext} label={nextLabel} /> : <Act icon={<ChevronLeft />} label="דלגו" onClick={onNext} />)}
      </div>}
      info={<div className="space-y-3 text-[15px] leading-relaxed text-ink-100">
        {state === 'wrong' && <p>{t.prompt}</p>}
        {state === 'right' && <p className="pop-in">{heb(t.success)} מהלכים טובים כאן: <b dir="ltr">{t.accept.join(', ')}</b></p>}
        {hint && state !== 'right' && <p className="pop-in rounded-xl bg-yellow-400/15 p-3"><b className="text-yellow-300">רמז: </b>{heb(t.hint)}</p>}
      </div>} />
  );
}

/** Quick knowledge test with instant feedback. */
export function ConceptQuiz({ concept, onDone, onNext, nextLabel = 'הבא' }: { concept: Concept; onDone?: (correct: number, total: number) => void; onNext?: () => void; nextLabel?: string }) {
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
  const restart = () => { setQi(0); setPicked(null); setScore(0); setDone(false); };
  if (done) return (
    <StagePage act={<div className="flex gap-2"><Button size="lg" variant="secondary" className="flex-1" onClick={restart}>שוב</Button>{onNext && <NextBtn onClick={onNext} label={nextLabel} />}</div>}>
      <div className="pop-in text-center">
        <div className="font-display text-6xl font-semibold text-white">{score}/{concept.quiz.length}</div>
        <p className="mt-2 text-lg text-ink-100">{score === concept.quiz.length ? 'הכול נכון. הבנתם את הנושא.' : 'כדאי לצפות שוב בהדגמה.'}</p>
      </div>
    </StagePage>
  );
  return (
    <StagePage act={picked !== null && <Button size="lg" className="w-full" onClick={next}>{qi + 1 >= concept.quiz.length ? 'לתוצאה' : 'השאלה הבאה'}</Button>}>
      <div key={qi} className="pop-in">
        <p className="text-sm font-medium text-ink-200">שאלה {qi + 1} מתוך {concept.quiz.length}</p>
        <h2 className="mt-1 font-display text-2xl font-semibold leading-snug text-white">{heb(q.q)}</h2>
        <div className="mt-4 grid gap-2.5">
          {q.options.map((o, k) => (
            <button key={k} type="button" onClick={() => choose(k)} disabled={picked !== null}
              className={clsx('flex min-h-[52px] items-center gap-3 rounded-xl px-4 py-2.5 text-start text-base transition-colors',
                picked === null ? 'bg-ink-800 text-white hover:bg-ink-700 active:scale-[.99]' : k === q.correct ? 'keep-white bg-[#5f8f36] text-[#fff]' : k === picked ? 'keep-white shake bg-[#b8473a] text-[#fff]' : 'bg-ink-850 text-ink-300')}>
              <span className="flex-1">{heb(o)}</span>{picked !== null && (k === q.correct ? <Check className="h-5 w-5" /> : k === picked ? <X className="h-5 w-5" /> : null)}
            </button>
          ))}
        </div>
        {picked !== null && <p className="pop-in mt-4 text-base leading-relaxed text-ink-100"><b className={picked === q.correct ? 'text-jade-300' : 'text-red-300'}>{picked === q.correct ? 'נכון. ' : 'לא בדיוק. '}</b>{heb(q.why)}</p>}
      </div>
    </StagePage>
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
