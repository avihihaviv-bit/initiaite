// The daily session, full screen: a top bar (exit, current part, time, skip) and one part at a time.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Flame, SkipForward, XCircle } from 'lucide-react';
import { StagePage, StageTop } from './Stage';
import { iconBtn } from './RoomShell';
import { Button } from './ui';
import { Confetti } from './Confetti';
import { PuzzleSolver } from './PuzzleSolver';
import { DemoPlayer, ConceptPractice, ConceptQuiz } from './ConceptLesson';
import { PositionChallenge } from './PositionChallenge';
import { ThinkDrill } from './ThinkDrill';
import { heb } from './PuzzleParts';
import { SEG, minOf, segsOf } from '../lib/day';
import { planFor, allPuzzles } from '../lib/training';
import { sessionReport } from '../lib/coach';
import { conceptById } from '../data/concepts';
import { ENDGAME_UNITS } from '../data/endgames';
import { tacticById } from '../data/tactics';
import { useProgress, type SessionRecord } from '../store/progress';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const read = (id: string) => useProgress.getState().sessions.find((s) => s.id === id);
/** Always patch the stored record, never a copy from an older render. */
const patch = (id: string, p: Partial<SessionRecord>) => { const cur = read(id); if (cur) useProgress.getState().saveSession({ ...cur, ...p }); };

export function DayRoom({ id, onExit, onRestart, onQuick }: { id: string; onExit: () => void; onRestart: () => void; onQuick: () => void }) {
  const session = useProgress((s) => s.sessions.find((x) => x.id === id))!;
  const plan = useMemo(() => planFor(session.day, useProgress.getState().attempts, useProgress.getState().concepts), [session.day, session.startedAt]);
  const segs = segsOf(session);
  const seg = Math.min(session.segment, segs.length - 1);
  const key = segs[seg];
  const over = Boolean(session.completedAt);
  const [quiz, setQuiz] = useState(Boolean(session.practiceSolved));
  const update = (p: Partial<SessionRecord>) => patch(id, p);

  // Time counts only while this screen is open and the tab is visible.
  const [spent, setSpent] = useState({ seg, sec: 0 });
  const unsaved = useRef(0);
  const flush = () => { const cur = read(id); const add = unsaved.current; unsaved.current = 0; if (cur && add) patch(id, { seconds: cur.seconds + add }); };
  useEffect(() => {
    if (over) return;
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setSpent((s) => (s.seg === seg ? { seg, sec: s.sec + 1 } : { seg, sec: 1 }));
      if (++unsaved.current >= 10) flush();
    }, 1000);
    return () => { window.clearInterval(t); flush(); };
  }, [id, seg, over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = old; }; }, []);

  const goto = (n: number) => { flush(); setQuiz(false); update({ segment: Math.min(n, segs.length - 1) }); };
  const next = () => goto(seg + 1);
  const left = minOf(session, key) * 60 - (spent.seg === seg ? spent.sec : 0);
  const nextName = segs[seg + 1] ? `ל${SEG[segs[seg + 1]].to}` : 'סיום';
  const concept = conceptById(session.conceptId);
  const thinkP = allPuzzles.find((p) => p.id === session.thinkPuzzle);
  const unit = ENDGAME_UNITS.find((u) => u.id === session.endgameId);
  const queue = session.queue?.length ?? 0;
  const part = key === 'tactics' && queue ? session.puzzles.length / queue : key === 'practice' && quiz ? 0.5 : key === 'review' ? 1 : 0;

  const top = (
    <div className="w-full">
      <div className="flex h-10 items-center gap-1">
        <button type="button" className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-ink-200 hover:bg-ink-700 hover:text-white" onClick={onExit}><ArrowRight className="h-5 w-5" />יציאה</button>
        <div className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold text-white">{SEG[key].he}</div>
        {!over && <span className={clsx('flex items-center gap-1 text-sm font-semibold tabular-nums', left < 0 ? 'text-orange-300' : 'text-ink-100')} title={left < 0 ? 'הזמן של החלק הזה עבר. אפשר לסיים או להמשיך הלאה' : 'הזמן שנשאר לחלק הזה'}><Clock className="h-4 w-4" /><span dir="ltr">{left >= 0 ? fmt(left) : `+${fmt(-left)}`}</span></span>}
        {seg < segs.length - 1 && <button type="button" className={iconBtn} aria-label={`דלגו ${nextName}`} title={`דלגו ${nextName}`} onClick={next}><SkipForward className="h-5 w-5 -scale-x-100" /></button>}
      </div>
      <div className="flex gap-1">
        {segs.map((k, i) => {
          const open = i <= seg || over;
          return <button key={k} type="button" disabled={!open || i === seg} onClick={() => goto(i)} aria-label={SEG[k].he} aria-current={i === seg ? 'step' : undefined} title={SEG[k].he} className="h-[18px] flex-1">
            <span className="block h-1.5 overflow-hidden rounded-full bg-ink-700"><span className="block h-full rounded-full bg-jade-400 transition-[width] duration-500" style={{ width: `${i < seg || over ? 100 : i === seg ? Math.max(8, part * 100) : 0}%` }} /></span>
          </button>;
        })}
      </div>
    </div>
  );

  let body: ReactNode = null;
  if (key === 'tactics') body = <Tactics session={session} late={left < 0} nextName={nextName} onNext={next} onResult={(r) => update({ puzzles: [...(read(id)?.puzzles ?? []).filter((p) => p.id !== r.id), r] })} />;
  else if (key === 'concept' && concept) body = <DemoPlayer concept={concept} onFinished={() => useProgress.getState().recordConcept(concept.id, { seenDemo: true })} onNext={next} />;
  else if (key === 'practice' && concept && !quiz) body = <ConceptPractice concept={concept} onNext={() => setQuiz(true)} nextLabel="למבחן קצר" onSolved={(ok) => { if (ok) { update({ practiceSolved: true }); useProgress.getState().recordConcept(concept.id, { practiceSolved: true }); } }} />;
  else if (key === 'practice' && concept) body = <ConceptQuiz concept={concept} onNext={next} nextLabel={nextName} onDone={(c, t) => { update({ quiz: { correct: c, total: t } }); useProgress.getState().recordConcept(concept.id, { quizCorrect: c, quizTotal: t }); }} />;
  else if (key === 'think' && thinkP) body = <ThinkDrill puzzle={thinkP} onNext={next} nextLabel={nextName} onDone={(r) => update({ think: { done: true, score: [r.hanging, r.threat, r.checks, r.captures, r.move !== 'bad'].filter(Boolean).length } })} />;
  else if (key === 'challenge') body = <PositionChallenge key="challenge" challenge={plan.challenge} onNext={next} nextLabel={nextName} onDone={(r) => update({ challenge: { done: true, success: r.success, summary: r.summary } })} />;
  else if (key === 'endgame' && unit) body = <PositionChallenge key="endgame" challenge={unit.drill} onNext={next} nextLabel={nextName} onDone={(r) => { useProgress.getState().recordEndgame(unit.id, r.success); update({ endgame: { done: true, success: r.success } }); }} />;
  else if (key === 'review') body = <Review key={session.startedAt} session={session} onFinish={(passed) => update({ completedAt: Date.now(), passed })} onExit={onExit} onRestart={onRestart} onQuick={onQuick} />;
  else body = <StagePage act={<Button size="lg" className="w-full" onClick={next}>המשיכו {nextName}</Button>}><p className="text-center text-lg">אין תרגיל זמין לחלק הזה.</p></StagePage>;

  return createPortal(<StageTop.Provider value={top}>{body}</StageTop.Provider>, document.body);
}

function Tactics({ session, late, nextName, onResult, onNext }: { session: SessionRecord; late: boolean; nextName: string; onResult: (r: SessionRecord['puzzles'][number]) => void; onNext: () => void }) {
  const queue = useMemo(() => (session.queue ?? []).map((id) => allPuzzles.find((p) => p.id === id)).filter((p) => p !== undefined), [session.queue]);
  const [idx, setIdx] = useState(() => { const i = queue.findIndex((p) => !session.puzzles.some((x) => x.id === p.id)); return i < 0 ? queue.length : i; });
  const puzzle = queue[idx];
  if (!puzzle) return (
    <StagePage act={<Button size="lg" className="w-full" onClick={onNext}>{nextName}<ArrowLeft className="h-4 w-4" /></Button>}>
      <div className="text-center"><div className="font-display text-6xl font-semibold text-white">{session.puzzles.filter((p) => p.solved).length}/{session.puzzles.length}</div><p className="mt-2 text-lg">חידות נפתרו</p></div>
    </StagePage>
  );
  const last = late || idx + 1 >= queue.length;
  return <PuzzleSolver puzzle={puzzle} lead={`חידה ${idx + 1} מתוך ${queue.length}`} onNext={() => (last ? onNext() : setIdx(idx + 1))} nextLabel={last ? nextName : undefined}
    onResult={(solved, ms) => onResult({ id: puzzle.id, solved, ms, themes: puzzle.themes })} />;
}

function Review({ session, onFinish, onExit, onRestart, onQuick }: { session: SessionRecord; onFinish: (passed: boolean) => void; onExit: () => void; onRestart: () => void; onQuick: () => void }) {
  const [again, setAgain] = useState<string | null>(null);
  const quick = session.mode === 'quick'; const { day } = session;
  const total = session.puzzles.length; const solved = session.puzzles.filter((p) => p.solved).length;
  const puzzlesOk = total === 0 || solved / total >= 0.5;
  const quizOk = session.quiz ? session.quiz.correct / Math.max(1, session.quiz.total) >= 0.67 : false;
  const passed = session.passed ?? (quick ? puzzlesOk : puzzlesOk && quizOk);
  const missed = session.puzzles.filter((p) => !p.solved).map((m) => allPuzzles.find((p) => p.id === m.id)).filter((p) => p !== undefined);
  const count = useProgress((s) => s.sessions.filter((x) => x.completedAt && x.mode !== 'quick').length);
  const [fresh] = useState(!session.completedAt);
  // The coach report is computed once, from this session's real results.
  const report = useMemo(() => sessionReport(session, useProgress.getState().attempts, useProgress.getState().puzzleRating), []); // eslint-disable-line react-hooks/exhaustive-deps
  const tomorrow = useMemo(() => planFor(passed && !quick ? day + 1 : day, useProgress.getState().attempts, useProgress.getState().concepts), [passed, quick, day]);
  useEffect(() => { if (!session.completedAt) onFinish(passed); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const puzzle = again ? allPuzzles.find((p) => p.id === again) ?? (report.exercise?.id === again ? report.exercise : null) : null;
  if (puzzle) return <PuzzleSolver puzzle={puzzle} onNext={() => setAgain(null)} nextLabel="חזרה לסיכום" />;

  const rows: [string, string, boolean][] = [['חידות', `${solved}/${total}`, puzzlesOk]];
  if (!quick) rows.push(['מבחן', session.quiz ? `${session.quiz.correct}/${session.quiz.total}` : 'דילגתם', quizOk], ['תרגול', session.practiceSolved ? 'נפתר' : 'לא נפתר', Boolean(session.practiceSolved)], ['אתגר', session.challenge?.done ? (session.challenge.success ? 'הצליח' : 'לא הצליח') : 'דילגתם', Boolean(session.challenge?.success)]);
  if (session.think) rows.push(['חשיבה', `${session.think.score}/5`, session.think.score >= 4]);
  if (session.endgame?.done) rows.push(['סיום', session.endgame.success ? 'הצליח' : 'לא הצליח', session.endgame.success]);
  return (
    <StagePage act={<div className="flex gap-2">{!quick && !passed ? <Button size="lg" variant="secondary" className="flex-1" onClick={onRestart}>נסו שוב היום</Button> : !quick && <Button size="lg" variant="secondary" className="flex-1" onClick={onQuick}>עוד 5 דקות</Button>}<Button size="lg" className="flex-1" onClick={onExit}>סיום</Button></div>}>
      <div className="space-y-5 py-2">
        <div className="relative text-center">
          <Confetti trigger={fresh && passed ? 1 : 0} />
          <h1 className="font-display text-3xl font-semibold text-white">{quick ? 'האימון המהיר הושלם' : passed ? `יום ${day} הושלם!` : `יום ${day}: עוד קצת תרגול`}</h1>
          <p className="mt-1.5 text-base">{quick ? 'חידות שפספסתם יחזרו אליכם במחברת הטעויות.' : passed ? 'הראיתם שהבנתם את הנושא.' : 'כדי לעבור יום צריך לפתור חצי מהחידות ולענות נכון על שני שלישים מהמבחן.'}</p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-ink-200"><Flame className="h-4 w-4 text-orange-400" />{count === 1 ? 'אימון אחד הושלם' : `${count} אימונים הושלמו`} · {Math.max(1, Math.round(session.seconds / 60))} דק׳ באימון הזה</p>
        </div>
        <ul className="grid grid-cols-2 gap-x-6 rounded-2xl bg-ink-850 px-4 py-1.5">{rows.map(([l, v, ok]) => <li key={l} className="flex items-center gap-2 py-2">{ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-jade-400" /> : <XCircle className="h-5 w-5 shrink-0 text-ink-400" />}<span>{l}</span><b className="ms-auto text-white">{v}</b></li>)}</ul>
        <section>
          <h2 className="font-display text-xl font-semibold text-white">מה אומר המאמן</h2>
          <dl className="mt-2 space-y-3 text-[15px] leading-relaxed">
            {report.good.length > 0 && <div><dt className="font-semibold text-jade-300">מה עבד טוב</dt>{report.good.map((g) => <dd key={g}>{heb(g)}</dd>)}</div>}
            {report.main && <div><dt className="font-semibold text-orange-300">הטעות המרכזית</dt><dd>{heb(report.main)}</dd></div>}
            <div><dt className="font-semibold text-sky-300">מה לעשות אחרת</dt><dd>{heb(report.improve)}</dd></div>
            {session.challenge?.summary && <div><dt className="font-semibold text-white">האתגר</dt><dd>{heb(session.challenge.summary)}</dd></div>}
          </dl>
        </section>
        {report.exercise && <button type="button" onClick={() => setAgain(report.exercise!.id)} className="flex w-full items-center gap-3 rounded-2xl bg-ink-800 px-4 py-3 text-start transition hover:bg-ink-700"><span className="min-w-0 flex-1"><b className="block text-white">התרגיל האישי שלכם</b><span className="text-sm">{report.exerciseWhy}</span></span><ArrowLeft className="h-5 w-5 shrink-0 text-jade-300" /></button>}
        {missed.length > 0 && <section><h2 className="font-semibold text-white">לנסות שוב את מה שפספסתם</h2><div className="mt-2 flex flex-wrap gap-2">{missed.map((p) => <Button key={p.id} variant="secondary" onClick={() => setAgain(p.id)}>{tacticById(p.themes[0])?.he ?? 'חידה'}</Button>)}</div></section>}
        <p className="text-[15px]"><span className="text-ink-200">{quick ? 'האימון הבא בתוכנית: ' : 'מחר: '}</span><b className="text-white">{tomorrow.title}</b></p>
      </div>
    </StagePage>
  );
}
