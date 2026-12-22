import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { LESSONS, type Lesson } from '../data/lessons';
import { PageHeader, Tabs, Badge, Progress } from '../components/ui';
import { useProgress } from '../store/progress';

type Cat = 'all' | Lesson['category'];

export default function Academy() {
  const [cat, setCat] = useState<Cat>('all');
  const lessons = useProgress((s) => s.lessons);
  const level = useProgress((s) => s.profile.level);
  const list = useMemo(() => LESSONS.filter((l) => cat === 'all' || l.category === cat), [cat]);
  const done = LESSONS.filter((l) => lessons[l.id]).length;
  return (
    <div>
      <PageHeader eyebrow="Academy" title="Structured chess lessons"
        subtitle={`Each lesson has an explanation adapted to your level (${level}), board demonstrations, interactive exercises and a quiz.`} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={cat} onChange={setCat} items={(['all', 'Opening', 'Tactics', 'Strategy', 'Calculation', 'Endgame'] as Cat[]).map((c) => ({ value: c, label: c === 'all' ? 'All' : c }))} />
        <div className="w-48"><div className="mb-1 flex justify-between text-xs text-ink-300"><span>Completed</span><span>{done}/{LESSONS.length}</span></div><Progress value={(done / LESSONS.length) * 100} /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((l, i) => {
          const p = lessons[l.id];
          return (
            <Link key={l.id} to={`/academy/${l.id}`} className="card card-pad group flex flex-col transition hover:-translate-y-0.5 hover:border-jade-500/40" style={{ animationDelay: `${i * 30}ms` }}>
              <div className="flex items-center justify-between">
                <span className="label text-jade-400">{l.category}</span>
                {p ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : <span className="flex items-center gap-1 text-xs text-ink-400"><Clock className="h-3 w-3" />{l.minutes} min</span>}
              </div>
              <div className="mt-2 font-display text-lg font-semibold text-white group-hover:text-jade-300">{l.title}</div>
              <p className="mt-1 flex-1 text-sm text-ink-300">{l.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Badge tone={l.level === 'Beginner' ? 'green' : l.level === 'Intermediate' ? 'blue' : 'yellow'}>{l.level}</Badge>
                <Badge>{l.exercises.length} exercises</Badge>
                <Badge>{l.quiz.length}-question quiz</Badge>
                {p && <Badge tone="green">Quiz {p.quizScore}/{l.quiz.length}</Badge>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
