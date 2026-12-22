import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, Lightbulb, XCircle, ArrowRight, Trophy } from 'lucide-react';
import { lessonById, LESSONS, type Lesson, type LessonExercise } from '../data/lessons';
import { openingById } from '../data/openings';
import { Board } from '../components/Board';
import { MovePlayer } from '../components/MovePlayer';
import { Button, Card, Badge, Notice, PageHeader } from '../components/ui';
import { useProgress } from '../store/progress';
import { themeLabel } from '../lib/insights';

export default function LessonPage() {
  const { id } = useParams();
  const lesson = lessonById(id ?? '');
  if (!lesson) return <Notice tone="error" title="Lesson not found"><Link to="/academy" className="underline">Back to the academy</Link></Notice>;
  return <LessonView key={lesson.id} lesson={lesson} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const level = useProgress((s) => s.profile.level);
  const prev = useProgress((s) => s.lessons[lesson.id]);
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const [quiz, setQuiz] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState(false);
  const quizDone = Object.keys(quiz).length === lesson.quiz.length;
  const quizScore = lesson.quiz.filter((q, i) => quiz[i] === q.answer).length;
  const exercisesSolved = Object.values(solved).filter(Boolean).length;
  const idx = LESSONS.findIndex((l) => l.id === lesson.id);
  const next = LESSONS[idx + 1];

  const complete = () => {
    useProgress.getState().completeLesson(lesson.id, { quizScore, exercisesSolved, exercisesTotal: lesson.exercises.length }, lesson.title);
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/academy" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-300 hover:text-white"><ArrowLeft className="h-4 w-4" />Academy</Link>
      <PageHeader eyebrow={`${lesson.category} · ${lesson.level} · ${lesson.minutes} min`} title={lesson.title} subtitle={lesson.summary}
        actions={prev ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Completed · quiz {prev.quizScore}/{lesson.quiz.length}</Badge> : undefined} />

      <div className="space-y-5">
        {lesson.sections.map((s, i) => (
          <Card key={i} className="animate-fade-up">
            <div className={clsx('grid gap-5', s.fen && 'md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]')}>
              <div>
                <div className="h-display text-lg text-white">{s.heading}</div>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-100">{s.text}</p>
                {level === 'beginner' && s.beginner && <div className="mt-3 rounded-xl border border-jade-500/20 bg-jade-500/5 p-3 text-sm text-jade-100"><b>In simple terms:</b> {s.beginner}</div>}
                {level !== 'beginner' && s.advanced && <div className="mt-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm text-sky-100"><b>Going deeper:</b> {s.advanced}</div>}
                {level === 'intermediate' && s.beginner && !s.advanced && <div className="mt-3 rounded-xl border border-jade-500/20 bg-jade-500/5 p-3 text-sm text-jade-100">{s.beginner}</div>}
              </div>
              {s.fen && (
                <Board fen={s.fen} arrows={(s.arrows ?? []).map(([a, b]) => [a, b])} highlights={Object.fromEntries((s.highlights ?? []).map((h) => [h, 'rgba(74,222,128,0.35)']))}
                  orientation={s.fen.split(' ')[1] === 'b' && !s.arrows?.length ? 'black' : 'white'} id={`sec-${i}`} className="md:order-first" />
              )}
            </div>
          </Card>
        ))}

        {lesson.examples.length > 0 && (
          <section>
            <h2 className="h-display mb-3 text-xl text-white">Examples</h2>
            <div className="space-y-4">
              {lesson.examples.map((ex, i) => (
                <Card key={i}>
                  <div className="font-semibold text-white">{ex.title}</div>
                  <p className="mb-4 mt-1 text-sm text-ink-300">{ex.caption}</p>
                  <MovePlayer moves={ex.moves} startFen={ex.fen} orientation={ex.fen?.split(' ')[1] === 'b' ? 'black' : 'white'} id={`ex-${i}`} />
                </Card>
              ))}
            </div>
          </section>
        )}

        {lesson.exercises.length > 0 && (
          <section>
            <h2 className="h-display mb-3 text-xl text-white">Exercises <span className="text-sm font-normal text-ink-400">{exercisesSolved}/{lesson.exercises.length} solved</span></h2>
            <div className="space-y-4">{lesson.exercises.map((ex, i) => <Exercise key={i} ex={ex} n={i + 1} onSolved={() => setSolved((s) => ({ ...s, [i]: true }))} />)}</div>
          </section>
        )}

        <section>
          <h2 className="h-display mb-3 text-xl text-white">Quiz</h2>
          <div className="space-y-3">
            {lesson.quiz.map((q, i) => {
              const ans = quiz[i];
              return (
                <Card key={i}>
                  <div className="font-medium text-white">{i + 1}. {q.q}</div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.map((o, k) => {
                      const chosen = ans === k;
                      const show = ans !== undefined;
                      return (
                        <button key={k} disabled={show} onClick={() => setQuiz((x) => ({ ...x, [i]: k }))}
                          className={clsx('rounded-xl border p-3 text-start text-sm transition', !show && 'border-ink-600 hover:border-jade-500/60 hover:bg-ink-800',
                            show && k === q.answer && 'border-jade-500 bg-jade-500/10 text-jade-100', show && chosen && k !== q.answer && 'border-red-500/60 bg-red-500/10 text-red-200', show && !chosen && k !== q.answer && 'border-ink-700 text-ink-400')}>{o}</button>
                      );
                    })}
                  </div>
                  {ans !== undefined && <p className={clsx('mt-3 text-sm', ans === q.answer ? 'text-jade-300' : 'text-red-300')}>{ans === q.answer ? 'Correct. ' : 'Not quite. '}<span className="text-ink-200">{q.why}</span></p>}
                </Card>
              );
            })}
          </div>
        </section>

        <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="h-display flex items-center gap-2 text-white"><Trophy className="h-4 w-4 text-jade-400" />Finish the lesson</div>
            <p className="text-sm text-ink-300">{quizDone ? `Quiz: ${quizScore}/${lesson.quiz.length}. Exercises: ${exercisesSolved}/${lesson.exercises.length}.` : 'Answer every quiz question to complete the lesson.'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!quizDone || saved} onClick={complete}>{saved ? 'Saved ✓' : 'Mark complete'}</Button>
            {next && <Button variant="secondary" to={`/academy/${next.id}`} icon={<ArrowRight className="h-4 w-4" />}>Next: {next.title}</Button>}
          </div>
        </Card>

        {(lesson.related.puzzleThemes.length > 0 || lesson.related.openings.length > 0) && (
          <Card>
            <div className="label mb-2">Keep practising</div>
            <div className="flex flex-wrap gap-2">
              {lesson.related.puzzleThemes.map((t) => <Button key={t} size="sm" variant="secondary" to={`/puzzles?theme=${t}`}>{themeLabel(t)} puzzles</Button>)}
              {lesson.related.openings.map((o) => <Button key={o} size="sm" variant="secondary" to={`/openings/${o}`}>{openingById(o)?.name ?? o}</Button>)}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function Exercise({ ex, n, onSolved }: { ex: LessonExercise; n: number; onSolved: () => void }) {
  const [fen, setFen] = useState(ex.fen);
  const [state, setState] = useState<'idle' | 'right' | 'wrong' | 'shown'>('idle');
  const [hint, setHint] = useState(false);
  const [played, setPlayed] = useState<string | null>(null);
  const orientation = useMemo(() => (new Chess(ex.fen).turn() === 'w' ? 'white' : 'black'), [ex.fen]);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (state === 'right' || state === 'shown') return false;
    const c = new Chess(ex.fen);
    let m;
    try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setPlayed(m.san);
    const strip = (s: string) => s.replace(/[+#!?]/g, '');
    if (ex.accept.some((a) => strip(a) === strip(m.san))) { setFen(c.fen()); setState('right'); onSolved(); }
    else setState('wrong');
    return true;
  };
  const retry = () => { setFen(ex.fen); setState('idle'); setPlayed(null); };

  return (
    <Card>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
        <div className="space-y-3">
          <div className="flex items-center gap-2"><Badge>Exercise {n}</Badge><Badge tone={ex.kind === 'tactic' ? 'yellow' : 'blue'}>{ex.kind === 'tactic' ? 'Tactic · engine-verified' : 'Concept · several good moves'}</Badge></div>
          <p className="text-[15px] text-white">{ex.prompt}</p>
          {state === 'idle' && <p className="text-sm text-ink-400">Make your move on the board.</p>}
          {state === 'wrong' && <Notice tone="warn" title={`${played} isn't what we're looking for`}>{ex.kind === 'concept' ? 'It may be playable, but it does not follow this lesson\'s idea.' : 'The engine finds something stronger here.'} <button className="underline" onClick={retry}>Try again</button></Notice>}
          {state === 'right' && <Notice tone="success" title={`${played} — correct!`}>{ex.explanation}</Notice>}
          {state === 'shown' && <Notice tone="info" title={`Solution: ${ex.accept.join(' or ')}`}>{ex.explanation}</Notice>}
          {state !== 'right' && state !== 'shown' && (hint ? <div className="flex gap-2 rounded-xl bg-ink-850 p-3 text-sm text-ink-200"><Lightbulb className="h-4 w-4 shrink-0 text-yellow-300" />{ex.hint}</div>
            : <Button size="sm" variant="ghost" icon={<Lightbulb className="h-4 w-4" />} onClick={() => setHint(true)}>Show hint</Button>)}
          {state === 'wrong' && <Button size="sm" variant="ghost" onClick={() => setState('shown')} icon={<XCircle className="h-4 w-4" />}>Show solution</Button>}
          {state === 'right' && ex.accept.length > 1 && <p className="text-xs text-ink-400">Accepted moves: {ex.accept.join(', ')}</p>}
        </div>
        <Board fen={fen} orientation={orientation} onMove={onMove} allowMoves={state !== 'right' && state !== 'shown'} id={`exb-${n}`} className="md:order-first" />
      </div>
    </Card>
  );
}
