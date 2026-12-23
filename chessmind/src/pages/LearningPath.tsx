import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, Circle, Lock, BookOpen, Puzzle, BookMarked, Swords } from 'lucide-react';
import { PageHeader, Card, Progress, Badge, Button } from '../components/ui';
import { useProgress } from '../store/progress';
import { learningPath, nextStep, detectWeaknesses } from '../lib/insights';
import { ROADMAP, stageFor } from '../data/roadmap';

const ICON = { lesson: BookOpen, puzzles: Puzzle, opening: BookMarked, play: Swords };

export default function LearningPath() {
  const s = useProgress();
  const units = learningPath(s);
  const next = nextStep(s);
  const { weaknesses } = detectWeaknesses(s);
  const actual = s.profile.actualRating;
  const stage = stageFor(actual);
  return (
    <div className="mx-auto max-w-4xl" dir="rtl">
      <PageHeader eyebrow="מסלול למידה" title="המסלול האישי שלכם" subtitle="שבע יחידות בקושי עולה. יחידות נפתחות ככל שאתם מתקדמים, ונושאי חיזוק נוספים לפי החולשות שזוהו באימונים שלכם. (שמות הפריטים מגיעים מהקורסים באנגלית.)"
        actions={next ? <Button to={next.to}>המשיכו: {next.label}</Button> : undefined} />
      <Card className="mb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-display text-lg font-semibold text-white">מפת דרכים ל־90 יום</div>
          <span className="text-xs text-ink-400">{actual ? `לפי הדירוג שהזנתם (${actual}) — אתם בשלב: ${stage!.title}` : 'הזינו את הדירוג האמיתי שלכם בהגדרות כדי לסמן את השלב'}</span>
        </div>
        <p className="mt-1 text-xs text-ink-400">השלבים מוגדרים לפי מיומנויות, לא לפי תאריכים. אין הבטחה לדירוג בזמן מסוים — אצל כל אחד הקצב שונה. טווח הדירוג הוא הערכה גסה של איפה שחקנים עם המיומנויות האלה משחקים בדרך כלל.</p>
        <ol className="mt-3 space-y-2">
          {ROADMAP.map((st, i) => {
            const cur = stage?.id === st.id;
            const past = stage ? ROADMAP.indexOf(stage) > i : false;
            return (
              <li key={st.id} className={clsx('rounded-xl border p-3 transition', cur ? 'border-jade-400 bg-jade-500/10 ring-2 ring-jade-500/20' : past ? 'border-jade-500/30 bg-ink-900 opacity-80' : 'border-ink-700 bg-ink-900')}>
                <details open={cur}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                    {past ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : <Circle className={clsx('h-4 w-4', cur ? 'text-jade-300' : 'text-ink-500')} />}
                    <b className="text-white">שלב {i + 1}: {st.title}</b>
                    <Badge tone={cur ? 'green' : 'neutral'}>{st.range[0]}–{st.range[1]}</Badge>
                    <span className="text-xs text-ink-400">{st.weeks}</span>
                  </summary>
                  <div className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                    <div><div className="label mb-1">מה מתרגלים</div><ul className="list-disc space-y-0.5 ps-4 text-ink-200">{st.focus.map((f) => <li key={f}>{f}</li>)}</ul></div>
                    <div><div className="label mb-1">סימנים שאפשר להמשיך</div><ul className="list-disc space-y-0.5 ps-4 text-ink-200">{st.exit.map((f) => <li key={f}>{f}</li>)}</ul></div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">{st.links.map((l) => <Button key={l.to} size="sm" variant="secondary" to={l.to}>{l.label}</Button>)}</div>
                </details>
              </li>
            );
          })}
        </ol>
      </Card>
      {weaknesses.length > 0 && (
        <Card className="mb-5">
          <div className="label mb-2 text-yellow-300">נושאים לחיזוק לפי נתוני האימון</div>
          <div className="flex flex-wrap gap-2">{weaknesses.flatMap((w) => w.recs.slice(0, 1).map((r) => <Button key={w.id} size="sm" variant="secondary" to={r.to}>{w.title} → {r.label}</Button>))}</div>
        </Card>
      )}
      <ol className="relative space-y-4 border-s border-ink-700 ps-6">
        {units.map((u, i) => (
          <li key={u.id} className="relative">
            <span className={clsx('absolute -start-[33px] top-5 grid h-4 w-4 place-items-center rounded-full ring-4 ring-ink-950', u.progress === 100 ? 'bg-jade-400' : u.unlocked ? 'bg-jade-700' : 'bg-ink-600')} />
            <Card className={clsx(!u.unlocked && 'opacity-60')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="label text-jade-400">יחידה {i + 1}</div>
                  <div className="h-display text-lg text-white">{u.title}</div>
                  <p className="text-sm text-ink-300">{u.description}</p>
                </div>
                {u.unlocked ? <Badge tone={u.progress === 100 ? 'green' : 'neutral'}>{u.progress}%</Badge> : <Badge><Lock className="h-3 w-3" />נעול</Badge>}
              </div>
              <Progress className="mt-3" value={u.progress} />
              {u.unlocked ? (
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {u.items.map((it) => {
                    const Icon = ICON[it.kind];
                    return (
                      <li key={it.kind + it.id}>
                        <Link to={it.to} className="flex items-center gap-2 rounded-lg bg-ink-850 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800">
                          {it.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-jade-400" /> : <Circle className="h-4 w-4 shrink-0 text-ink-500" />}
                          <Icon className="h-3.5 w-3.5 shrink-0 text-ink-400" /><span className="truncate">{it.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-3 text-xs text-ink-400">{u.unlockHint}</p>}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}
