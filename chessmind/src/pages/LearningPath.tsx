import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, Circle, Lock, BookOpen, Puzzle, BookMarked, Swords } from 'lucide-react';
import { PageHeader, Card, Progress, Badge, Button } from '../components/ui';
import { useProgress } from '../store/progress';
import { learningPath, nextStep, detectWeaknesses } from '../lib/insights';

const ICON = { lesson: BookOpen, puzzles: Puzzle, opening: BookMarked, play: Swords };

export default function LearningPath() {
  const s = useProgress();
  const units = learningPath(s);
  const next = nextStep(s);
  const { weaknesses } = detectWeaknesses(s);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Learning path" title="Your personalised path" subtitle="Seven units of gradually increasing difficulty. Units unlock as you progress, and focus areas are added from the weaknesses detected in your training."
        actions={next ? <Button to={next.to}>Continue: {next.label}</Button> : undefined} />
      {weaknesses.length > 0 && (
        <Card className="mb-5">
          <div className="label mb-2 text-yellow-300">Focus areas from your training data</div>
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
                  <div className="label text-jade-400">Unit {i + 1}</div>
                  <div className="h-display text-lg text-white">{u.title}</div>
                  <p className="text-sm text-ink-300">{u.description}</p>
                </div>
                {u.unlocked ? <Badge tone={u.progress === 100 ? 'green' : 'neutral'}>{u.progress}%</Badge> : <Badge><Lock className="h-3 w-3" />Locked</Badge>}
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
