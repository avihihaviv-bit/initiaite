import { useEffect, useMemo, useRef, useState } from 'react';

import clsx from 'clsx';
import { Zap, BookOpen, Hand, Swords, ClipboardCheck, Clock, CheckCircle2, XCircle, ArrowLeft, RotateCcw, Trophy, Flame, Brain, Crown, Sparkles, Target } from 'lucide-react';
import { useProgress, dayKey, type SessionRecord } from '../store/progress';
import { PROGRAM, planFor, currentDay, conceptFor, pickPuzzles, allPuzzles, pickDrillPuzzle } from '../lib/training';
import { ThinkDrill } from '../components/ThinkDrill';
import { ENDGAME_UNITS } from '../data/endgames';
import { sessionReport } from '../lib/coach';
import { duePuzzles } from '../lib/srs';
import { conceptById } from '../data/concepts';
import { PuzzleSolver } from '../components/PuzzleSolver';
import { DemoPlayer, ConceptPractice, ConceptQuiz } from '../components/ConceptLesson';
import { PositionChallenge } from '../components/PositionChallenge';
import { Button, Badge } from '../components/ui';
import { Confetti } from '../components/Confetti';
import { tacticById } from '../data/tactics';

type SegKey = 'tactics' | 'concept' | 'practice' | 'think' | 'challenge' | 'endgame' | 'review';
type Mode = 'quick' | 'normal' | 'full';
const SEG: Record<SegKey, { he: string; icon: typeof Zap; desc: string }> = {
  tactics: { he: 'טקטיקות', icon: Zap, desc: 'חידות — קודם החזרות מהמחברת, אחר כך נושאי היום' },
  concept: { he: 'נושא חדש', icon: BookOpen, desc: 'הדגמה מונפשת צעד אחר צעד' },
  practice: { he: 'תרגול', icon: Hand, desc: 'עכשיו אתם — ומבחן קצר' },
  think: { he: 'חשיבה', icon: Brain, desc: 'סריקת עמדה כמו מאסטר' },
  challenge: { he: 'אתגר', icon: Swords, desc: 'עמדה אמיתית נגד הבוט' },
  endgame: { he: 'סיום', icon: Crown, desc: 'תרגיל סיום נגד Stockfish' },
  review: { he: 'סיכום', icon: ClipboardCheck, desc: 'המאמן: מה טוב, מה לשפר, תרגיל אישי' },
};
const MODES: Record<Mode, { he: string; total: number; segs: [SegKey, number][]; puzzles: number; desc: string }> = {
  quick: { he: 'מהיר', total: 5, puzzles: 5, segs: [['tactics', 4], ['review', 1]], desc: 'חזרות מהמחברת + חידות בנקודות התורפה. לא מקדם את יום התוכנית.' },
  normal: { he: 'רגיל', total: 20, puzzles: 8, segs: [['tactics', 4], ['concept', 4], ['practice', 5], ['challenge', 5], ['review', 2]], desc: 'האימון היומי המלא של התוכנית.' },
  full: { he: 'מלא', total: 30, puzzles: 8, segs: [['tactics', 5], ['concept', 4], ['practice', 4], ['think', 5], ['challenge', 5], ['endgame', 5], ['review', 2]], desc: 'כמו הרגיל + אימון חשיבה ותרגיל סיום.' },
};
const segsOf = (s: SessionRecord): SegKey[] => (s.segs as SegKey[] | undefined) ?? MODES[s.mode ?? 'normal'].segs.map((x) => x[0]);
const minOf = (s: SessionRecord, k: SegKey) => MODES[s.mode ?? 'normal'].segs.find((x) => x[0] === k)?.[1] ?? 4;
const SEGMENTS = MODES.normal.segs.map(([key, min]) => ({ key, min, ...SEG[key] }));

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Today() {
  const st = useProgress();
  const today = dayKey();
  // Today's programme session, or an unfinished quick one.
  const existing = st.sessions.find((s) => (s.id === today || s.id === today + '-quick') && !s.completedAt) ?? st.sessions.find((s) => s.id === today);
  const day = existing?.day ?? currentDay(st.sessions);
  const plan = useMemo(() => planFor(day, st.attempts, st.concepts), [day]); // eslint-disable-line react-hooks/exhaustive-deps
  const [session, setSession] = useState<SessionRecord | null>(existing ?? null);
  const [segStart, setSegStart] = useState(Date.now());
  const [segElapsed, setSegElapsed] = useState(0);
  const pendingSec = useRef(0);

  const update = (patch: Partial<SessionRecord>) => setSession((s) => {
    if (!s) return s;
    const next = { ...s, ...patch };
    useProgress.getState().saveSession(next);
    return next;
  });

  const start = (mode: Mode = session?.mode ?? 'normal') => {
    const cur = useProgress.getState();
    const conceptId = conceptFor(plan, cur.concepts);
    const m = MODES[mode];
    // Quick sessions target the weakest themes; programme sessions the themes of the day.
    const queue = pickPuzzles({ themes: mode === 'quick' ? [] : plan.themes, attempts: cur.attempts, rating: cur.puzzleRating, n: m.puzzles }).map((p) => p.id);
    const used = new Set(cur.thinkResults.map((r) => r.puzzleId));
    const eg = ENDGAME_UNITS.find((u) => !(cur.endgames[u.id]?.success)) ?? ENDGAME_UNITS[0];
    const r: SessionRecord = { id: mode === 'quick' ? today + '-quick' : today, date: today, day, startedAt: Date.now(), seconds: 0, segment: 0, puzzles: [], conceptId, queue, mode, segs: m.segs.map((x) => x[0]),
      ...(mode === 'full' ? { thinkPuzzle: pickDrillPuzzle('think', cur.puzzleRating, new Set([...used, ...queue]))?.id, endgameId: eg.id } : {}) };
    useProgress.getState().saveSession(r);
    setSession(r); setSegStart(Date.now());
  };

  // Count time only while the tab is visible; save to the store every 10 s.
  useEffect(() => {
    if (!session || session.completedAt) return;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setSegElapsed(Math.round((Date.now() - segStart) / 1000));
      pendingSec.current += 1;
      if (pendingSec.current >= 10) {
        const add = pendingSec.current; pendingSec.current = 0;
        setSession((s) => { if (!s) return s; const n = { ...s, seconds: s.seconds + add }; useProgress.getState().saveSession(n); return n; });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [session?.id, session?.completedAt, segStart]); // eslint-disable-line react-hooks/exhaustive-deps

  const goto = (seg: number) => { update({ segment: seg }); setSegStart(Date.now()); setSegElapsed(0); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  if (!session) return <StartScreen day={day} plan={plan} onStart={start} />;

  const segs = segsOf(session);
  const key = segs[Math.min(session.segment, segs.length - 1)];
  const nextOf = (k: SegKey) => segs.indexOf(k) + 1;
  const remaining = minOf(session, key) * 60 - segElapsed;
  const quick = session.mode === 'quick';
  const thinkP = session.thinkPuzzle ? allPuzzles.find((p) => p.id === session.thinkPuzzle) : undefined;
  const egUnit = session.endgameId ? ENDGAME_UNITS.find((u) => u.id === session.endgameId) : undefined;
  const concept = conceptById(session.conceptId);

  return (
    <div dir="rtl" className="mx-auto max-w-6xl space-y-4 page-in">
      {/* Stepper */}
      <div className="card p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-jade-300">{quick ? 'אימון מהיר · 5 דקות' : <>יום {day}{day <= 7 ? ' מתוך 7' : ' · מותאם אישית'}{session.mode === 'full' ? ' · אימון מלא 30′' : ''}</>}</div>
            <div className="truncate font-display text-lg font-semibold text-white">{quick ? 'חזרות + נקודות תורפה' : plan.title}</div>
          </div>
          {!session.completedAt && (
            <div className={clsx('flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm tabular-nums', remaining < 0 ? 'bg-orange-500/15 text-orange-200' : 'bg-ink-850 text-ink-100')}>
              <Clock className="h-4 w-4" />{remaining >= 0 ? fmt(remaining) : `+${fmt(-remaining)}`}
            </div>
          )}
        </div>
        <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${segs.length}, minmax(0, 1fr))` }}>
          {segs.map((k, i) => {
            const s = { key: k, min: minOf(session, k), ...SEG[k] };
            const Icon = s.icon;
            const done = i < session.segment || Boolean(session.completedAt);
            const active = i === session.segment && !session.completedAt;
            return (
              <button key={s.key} onClick={() => (done || active) && goto(i)} disabled={!done && !active}
                className={clsx('group flex flex-col items-center gap-1 rounded-xl p-1.5 text-[11px] transition-all duration-300 sm:flex-row sm:justify-center sm:gap-2 sm:text-sm',
                  active ? 'bg-jade-500/15 text-white ring-1 ring-jade-500/60' : done ? 'text-jade-200 hover:bg-ink-800' : 'text-ink-500')}>
                <span className={clsx('grid h-7 w-7 place-items-center rounded-full transition-all duration-300', active ? 'bg-jade-500 text-white keep-white scale-110' : done ? 'bg-jade-500/25' : 'bg-ink-800')}>
                  {done && !active ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className="truncate">{s.he}<span className="hidden text-ink-400 lg:inline"> · {s.min}′</span></span>
              </button>
            );
          })}
        </div>
        {remaining < 0 && !session.completedAt && session.segment < segs.length - 1 && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-orange-500/10 px-3 py-1.5 text-xs text-orange-100 pop-in">
            <span>הזמן של החלק הזה נגמר — אפשר לסיים את מה שאתם באמצע או להמשיך.</span>
            <Button size="sm" variant="secondary" onClick={() => goto(session.segment + 1)}>הבא</Button>
          </div>
        )}
      </div>

      <div key={session.segment} className="page-in">
        {key === 'tactics' && <TacticsBlock session={session} quick={quick} onResult={(id, solved, ms, themes) => update({ puzzles: [...session.puzzles.filter((p) => p.id !== id), { id, solved, ms, themes }] })} onNext={() => goto(nextOf('tactics'))} timeUp={remaining < 0} />}
        {key === 'concept' && concept && (
          <section className="card p-4 sm:p-5">
            <div className="mb-1 flex flex-wrap items-center gap-2"><h2 className="font-display text-2xl font-bold text-white">{concept.he}</h2><span className="text-sm text-ink-400" dir="ltr">{concept.en}</span></div>
            <p className="mb-4 max-w-3xl text-[15px] leading-relaxed text-ink-100">{concept.simple}</p>
            <DemoPlayer concept={concept} onFinished={() => useProgress.getState().recordConcept(concept.id, { seenDemo: true })} />
            <div className="mt-4 rounded-xl border border-orange-400/25 bg-orange-400/5 p-3 text-sm text-orange-50"><b className="text-orange-200">טעות נפוצה: </b>{concept.mistake}</div>
            <div className="mt-4 flex justify-end"><Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => goto(nextOf('concept'))}>לתרגול</Button></div>
          </section>
        )}
        {key === 'practice' && concept && (
          <div className="space-y-4">
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 font-display text-lg font-semibold text-white">עכשיו תורכם: {concept.he} {session.practiceSolved && <CheckCircle2 className="inline h-4 w-4 text-jade-400" />}</h2>
              <ConceptPractice concept={concept} onSolved={(ok) => { if (ok) { update({ practiceSolved: true }); useProgress.getState().recordConcept(concept.id, { practiceSolved: true }); } }} />
            </section>
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 font-display text-lg font-semibold text-white">מבחן קצר</h2>
              <ConceptQuiz concept={concept} onDone={(c, t) => { update({ quiz: { correct: c, total: t } }); useProgress.getState().recordConcept(concept.id, { quizCorrect: c, quizTotal: t }); }} />
            </section>
            <div className="flex justify-end"><Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => goto(nextOf('practice'))}>הבא</Button></div>
          </div>
        )}
        {key === 'think' && (
          <section className="card p-4 sm:p-5">
            <h2 className="mb-1 font-display text-lg font-semibold text-white">חשוב כמו מאסטר</h2>
            <p className="mb-3 text-sm text-ink-300">לפני שמחפשים מהלך: מה בסכנה? מה היריב מאיים? אילו שחים והכאות יש? כל שלב נבדק.</p>
            {thinkP ? <ThinkDrill puzzle={thinkP} onDone={(r) => update({ think: { done: true, score: [r.hanging, r.threat, r.checks, r.captures, r.move !== 'bad'].filter(Boolean).length } })} /> : <p className="text-ink-300">אין עמדה זמינה.</p>}
            <div className="mt-4 flex justify-end"><Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => goto(nextOf('think'))}>{session.think?.done ? 'הבא' : 'דלגו'}</Button></div>
          </section>
        )}
        {key === 'endgame' && egUnit && (
          <section className="card p-4 sm:p-5">
            <h2 className="mb-1 font-display text-lg font-semibold text-white">סיום: {egUnit.title}</h2>
            <p className="mb-3 text-sm text-ink-300">{egUnit.why}</p>
            <PositionChallenge challenge={egUnit.drill} onDone={(r) => { useProgress.getState().recordEndgame(egUnit.id, r.success); update({ endgame: { done: true, success: r.success } }); }} />
            <div className="mt-4 flex justify-end"><Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => goto(nextOf('endgame'))}>{session.endgame?.done ? 'לסיכום' : 'דלגו לסיכום'}</Button></div>
          </section>
        )}
        {key === 'challenge' && (
          <section className="card p-4 sm:p-5">
            <PositionChallenge challenge={plan.challenge} onDone={(r) => update({ challenge: { done: true, success: r.success, summary: r.summary } })} />
            <div className="mt-4 flex justify-end"><Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => goto(nextOf('challenge'))}>{session.challenge?.done ? 'הבא' : 'דלגו'}</Button></div>
          </section>
        )}
        {key === 'review' && <ReviewBlock session={session} day={day} onFinish={(passed) => update({ completedAt: session.completedAt ?? Date.now(), passed })} onRetry={() => start()} onNewSession={() => setSession(null)} />}
      </div>
    </div>
  );
}

function StartScreen({ day, plan, onStart }: { day: number; plan: ReturnType<typeof planFor>; onStart: (m: Mode) => void }) {
  const sessions = useProgress((s) => s.sessions);
  const attempts = useProgress((s) => s.attempts);
  const [mode, setMode] = useState<Mode>('normal');
  const programmeDone = sessions.some((x) => x.id === dayKey() && x.completedAt);
  const quickDone = sessions.some((x) => x.id === dayKey() + '-quick' && x.completedAt);
  const due = duePuzzles(attempts).length;
  const m = MODES[programmeDone ? 'quick' : mode];
  const shown = m.segs.map(([key, min]) => ({ key, min, ...SEG[key] }));
  return (
    <div dir="rtl" className="mx-auto max-w-5xl space-y-5 page-in">
      <section className="relative overflow-hidden rounded-3xl border border-ink-700 bg-gradient-to-bl from-jade-900/50 via-ink-900 to-ink-900 p-6 sm:p-8">
        <div className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-jade-500/15 blur-3xl" />
        <div className="relative">
          <Badge tone="green">יום {day}{day <= 7 ? ' מתוך 7' : ''}</Badge>
          <h1 className="h-display mt-3 text-3xl text-white sm:text-4xl">{programmeDone ? 'האימון של היום הושלם ✓' : plan.title}</h1>
          <p className="mt-2 text-ink-200">{programmeDone ? 'רוצים עוד 5 דקות? אימון מהיר של חזרות ונקודות תורפה (לא מקדם את יום התוכנית).' : plan.subtitle}</p>
          {!programmeDone && (
            <div className="mt-4 inline-flex rounded-xl border border-ink-700 bg-ink-950/60 p-1" role="radiogroup" aria-label="אורך האימון">
              {(['quick', 'normal', 'full'] as Mode[]).map((k) => (
                <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
                  className={clsx('rounded-lg px-3 py-1.5 text-sm transition-all duration-200', mode === k ? 'bg-jade-500 text-white keep-white shadow' : 'text-ink-300 hover:text-white')}>
                  {MODES[k].total} דק׳ · {MODES[k].he}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-ink-400">{m.desc}{due > 0 ? ` · ${due} חידות מחכות לחזרה במחברת הטעויות.` : ''}</p>
          <div className="mt-4 grid gap-2 stagger" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(110px, 1fr))` }}>
            {shown.map((s, i) => { const Icon = s.icon; return (
              <div key={s.key} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-950/50 p-3 sm:flex-col sm:items-start">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-jade-500/15 text-jade-300"><Icon className="h-4 w-4" /></span>
                <div><div className="text-sm font-semibold text-white">{i + 1}. {s.he} · {s.min} דק׳</div><div className="text-xs text-ink-400">{s.desc}</div></div>
              </div>
            ); })}
          </div>
          {programmeDone && quickDone ? <p className="mt-6 text-jade-200">עשיתם היום גם אימון מהיר. מחר נמשיך! אפשר תמיד לפתור עוד חידות או לשחק.</p> :
            <Button size="lg" className="mt-6 pulse-ring" onClick={() => onStart(programmeDone ? 'quick' : mode)}>{programmeDone || mode === 'quick' ? 'התחילו אימון מהיר (5 דקות)' : `התחילו את האימון של היום (${m.total} דקות)`}</Button>}
          <p className="mt-3 text-xs text-ink-400">ההתקדמות נשמרת אוטומטית — אפשר לסגור ולחזור באמצע.</p>
        </div>
      </section>
      <WeekPath day={day} sessions={sessions} />
    </div>
  );
}

export function WeekPath({ day, sessions }: { day: number; sessions: SessionRecord[] }) {
  return (
    <section className="card p-4 sm:p-5" dir="rtl">
      <h2 className="mb-3 font-display text-lg font-semibold text-white">מסלול 7 הימים</h2>
      <ol className="grid gap-2 sm:grid-cols-7">
        {PROGRAM.map((p) => {
          const recs = sessions.filter((s) => s.day === p.day && s.completedAt && s.mode !== 'quick');
          const passed = recs.some((s) => s.passed !== false);
          const current = p.day === day;
          return (
            <li key={p.day} className={clsx('rounded-xl border p-3 text-sm transition-all duration-300', passed ? 'border-jade-500/40 bg-jade-500/10' : current ? 'border-jade-400 bg-ink-850 ring-2 ring-jade-500/30' : 'border-ink-700 bg-ink-900 opacity-70')}>
              <div className="flex items-center justify-between"><span className="text-xs text-ink-400">יום {p.day}</span>{passed ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : recs.length ? <RotateCcw className="h-3.5 w-3.5 text-orange-300" /> : null}</div>
              <div className="mt-1 font-medium leading-snug text-white">{p.title}</div>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[11px] text-ink-400">עוברים ליום הבא רק אחרי שמראים הבנה (לפחות 50% בחידות ו־2/3 במבחן). אחרת — חוזרים על היום עם חידות אחרות.</p>
    </section>
  );
}

function TacticsBlock({ session, quick, onResult, onNext, timeUp }: { session: SessionRecord; quick?: boolean; onResult: (id: string, solved: boolean, ms: number, themes: string[]) => void; onNext: () => void; timeUp: boolean }) {
  const queue = useMemo(() => (session.queue ?? []).map((id) => allPuzzles.find((p) => p.id === id)).filter(Boolean) as typeof allPuzzles, [session.queue]);
  const doneIds = new Set(session.puzzles.map((p) => p.id));
  const [idx, setIdx] = useState(() => Math.max(0, queue.findIndex((p) => !doneIds.has(p.id))));
  const puzzle = queue[idx];
  const solved = session.puzzles.filter((p) => p.solved).length;
  const finished = !puzzle || idx >= queue.length;
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-white">חימום טקטי</h2>
        <div className="flex items-center gap-1">{queue.map((p, i) => { const r = session.puzzles.find((x) => x.id === p.id); return <span key={p.id} className={clsx('h-2.5 w-6 rounded-full transition-all duration-300', r ? (r.solved ? 'bg-jade-400' : 'bg-red-400') : i === idx ? 'bg-ink-300' : 'bg-ink-700')} />; })}</div>
      </div>
      {finished ? (
        <div className="py-6 text-center pop-in">
          <div className="font-display text-3xl font-bold text-white">{solved}/{session.puzzles.length}</div>
          <p className="mt-1 text-ink-300">חידות נפתרו</p>
          <Button className="mt-4" icon={<ArrowLeft className="h-4 w-4" />} onClick={onNext}>{quick ? 'לסיכום' : 'לנושא החדש'}</Button>
        </div>
      ) : (
        <>
          <PuzzleSolver key={puzzle.id} puzzle={puzzle} onResult={(ok, ms) => onResult(puzzle.id, ok, ms, puzzle.themes)}
            onNext={() => (timeUp ? onNext() : setIdx((i) => i + 1))} nextLabel={timeUp || idx + 1 >= queue.length ? (quick ? 'לסיכום ←' : 'לנושא החדש ←') : 'החידה הבאה'} />
          <div className="mt-3 flex justify-end"><Button size="sm" variant="ghost" onClick={onNext}>{quick ? 'דלגו לסיכום' : 'דלגו לנושא החדש'}</Button></div>
        </>
      )}
    </section>
  );
}

function ReviewBlock({ session, day, onFinish, onRetry, onNewSession }: { session: SessionRecord; day: number; onFinish: (passed: boolean) => void; onRetry: () => void; onNewSession: () => void }) {
  const [retry, setRetry] = useState<string | null>(null);
  const [exercise, setExercise] = useState(false);
  const [burst, setBurst] = useState(0);
  const quick = session.mode === 'quick';
  const total = session.puzzles.length;
  const solved = session.puzzles.filter((p) => p.solved).length;
  const acc = total ? Math.round((solved / total) * 100) : 0;
  const quizOk = session.quiz ? session.quiz.correct / Math.max(1, session.quiz.total) >= 0.67 : false;
  const passed = quick ? acc >= 50 : (total === 0 || acc >= 50) && quizOk;
  const missed = session.puzzles.filter((p) => !p.solved);
  const concept = conceptById(session.conceptId);
  const nextPlan = planFor(passed && !quick ? day + 1 : day, useProgress.getState().attempts, useProgress.getState().concepts);
  const streak = useProgress((s) => s.sessions.filter((x) => x.completedAt && x.mode !== 'quick').length);
  // The coach report is computed once, from this session's real results.
  const report = useMemo(() => sessionReport(session, useProgress.getState().attempts, useProgress.getState().puzzleRating), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!session.completedAt) { onFinish(passed); if (passed) setBurst(1); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const retryPuzzle = retry ? allPuzzles.find((p) => p.id === retry) : null;
  return (
    <div className="space-y-4">
      <section className="relative card overflow-hidden p-5 text-center sm:p-7">
        <Confetti trigger={burst} />
        <Trophy className={clsx('mx-auto h-12 w-12', passed ? 'text-yellow-300 pop-in' : 'text-ink-500')} />
        <h2 className="h-display mt-2 text-2xl text-white sm:text-3xl">{quick ? 'אימון מהיר הושלם' : passed ? `יום ${day} הושלם!` : `יום ${day} — עוד קצת תרגול`}</h2>
        <p className="mt-1 text-ink-300">{quick ? 'כל חידה שפספסתם נכנסה למחברת הטעויות ותחזור אליכם.' : passed ? 'הראיתם הבנה של הנושא. מחר ממשיכים הלאה.' : 'מחר נחזור על הנושא עם חידות אחרות — כך לומדים באמת.'}</p>
        <div className="mx-auto mt-5 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4 stagger">
          <Mini label="חידות" value={`${solved}/${total}`} ok={total === 0 || acc >= 50} />
          {!quick && <Mini label="מבחן" value={session.quiz ? `${session.quiz.correct}/${session.quiz.total}` : '—'} ok={quizOk} />}
          {!quick && <Mini label="תרגול" value={session.practiceSolved ? '✓' : '—'} ok={Boolean(session.practiceSolved)} />}
          {!quick && <Mini label="אתגר" value={session.challenge?.done ? (session.challenge.success ? '✓' : '✗') : '—'} ok={Boolean(session.challenge?.success)} />}
          {session.think && <Mini label="חשיבה" value={`${session.think.score}/5`} ok={session.think.score >= 4} />}
          {session.endgame?.done && <Mini label="סיום" value={session.endgame.success ? '✓' : '✗'} ok={session.endgame.success} />}
        </div>
        {!passed && !quick && <Button className="mt-4" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={onRetry}>נסו את היום שוב עכשיו (חידות חדשות)</Button>}
        <div className="mt-4 flex items-center justify-center gap-2 text-sm text-ink-300"><Flame className="flame h-5 w-5 text-orange-400" />{streak} אימונים יומיים הושלמו · {Math.round(session.seconds / 60)} דקות {quick ? 'באימון הזה' : 'היום'}</div>
      </section>

      {/* Coach report: four parts, each derived from what actually happened in this session. */}
      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-white"><Sparkles className="h-5 w-5 text-jade-300" />דוח המאמן</div>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-jade-500/25 bg-jade-500/5 p-3 text-sm">
            <div className="mb-1 font-semibold text-jade-200">מה עבד טוב</div>
            {report.good.length ? <ul className="list-disc space-y-1 ps-4 text-ink-100">{report.good.map((g) => <li key={g}>{g}</li>)}</ul> : <p className="text-ink-300">הפעם לא היו הצלחות נקיות — וזה בסדר, בשביל זה מתאמנים.</p>}
          </div>
          <div className="rounded-xl border border-orange-400/25 bg-orange-400/5 p-3 text-sm">
            <div className="mb-1 font-semibold text-orange-200">הטעות המרכזית</div>
            <p className="text-ink-100">{report.main ?? 'לא נמצאה טעות חוזרת באימון הזה.'}</p>
          </div>
          <div className="rounded-xl border border-sky-400/25 bg-sky-400/5 p-3 text-sm">
            <div className="mb-1 font-semibold text-sky-200">מה לעשות אחרת</div>
            <p className="text-ink-100">{report.improve}</p>
          </div>
        </div>
        {report.exercise && (
          <div className="mt-3 rounded-xl bg-ink-850 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm"><b className="text-white"><Target className="me-1 inline h-4 w-4 text-jade-300" />התרגיל האישי שלכם:</b> <span className="text-ink-200">{report.exerciseWhy}</span></div>
              {!exercise && <Button size="sm" onClick={() => setExercise(true)}>פתרו עכשיו</Button>}
            </div>
            {exercise && <div className="mt-3"><PuzzleSolver key={report.exercise.id + 'x'} puzzle={report.exercise} onNext={() => setExercise(false)} nextLabel="סגור" /></div>}
          </div>
        )}
        {concept && !quick && <p className="mt-3 text-sm text-ink-300"><b className="text-jade-300">נלמד היום — {concept.he}:</b> {concept.simple}</p>}
        {session.challenge?.summary && <p className="mt-1 text-sm text-ink-300">אתגר: {session.challenge.summary}</p>}
      </section>

      {missed.length > 0 && (
        <section className="card p-4">
          <div className="mb-2 font-semibold text-white">נסו שוב את החידות שפספסתם</div>
          <div className="flex flex-wrap gap-2">{missed.map((m) => { const p = allPuzzles.find((x) => x.id === m.id); return p ? <Button key={m.id} size="sm" variant={retry === m.id ? 'primary' : 'secondary'} onClick={() => setRetry(m.id)}>{tacticById(p.themes[0])?.he ?? 'חידה'} · {p.rating}</Button> : null; })}</div>
          {retryPuzzle && <div className="mt-4"><PuzzleSolver key={retryPuzzle.id + 'r'} puzzle={retryPuzzle} onNext={() => setRetry(null)} nextLabel="סגור" /></div>}
          <p className="mt-2 text-xs text-ink-400">הן גם נשמרו במחברת הטעויות ויחזרו אליכם מחר, ואז אחרי 3, 7 ו־16 ימים.</p>
        </section>
      )}

      <section className="card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div><div className="text-xs text-ink-400">{quick ? 'האימון הבא בתוכנית' : 'מחר'}</div><div className="font-semibold text-white">יום {nextPlan.day}: {nextPlan.title}</div></div>
        <div className="flex flex-wrap gap-2">{!quick && <Button variant="secondary" onClick={onNewSession}>עוד 5 דקות</Button>}<Button variant="secondary" to="/progress">ההתקדמות שלי</Button><Button to="/puzzles">עוד חידות</Button></div>
      </section>
    </div>
  );
}

function Mini({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className={clsx('rounded-xl border p-3', ok ? 'border-jade-500/30 bg-jade-500/5' : 'border-ink-700 bg-ink-850')}>
      <div className="text-xs text-ink-400">{label}</div>
      <div className="mt-0.5 flex items-center justify-center gap-1 font-display text-xl font-bold text-white">{value}{ok ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : <XCircle className="h-4 w-4 text-ink-500" />}</div>
    </div>
  );
}

export { SEGMENTS };
