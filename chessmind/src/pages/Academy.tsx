import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { LESSONS, type Lesson } from '../data/lessons';
import { PageHeader, Tabs, Badge, Progress } from '../components/ui';
import { useProgress } from '../store/progress';

type Cat = 'all' | Lesson['category'];
const CAT_HE: Record<string, string> = { Opening: 'פתיחה', Tactics: 'טקטיקה', Strategy: 'אסטרטגיה', Calculation: 'חישוב', Endgame: 'סיום' };
const LVL_HE: Record<string, string> = { Beginner: 'מתחילים', Intermediate: 'בינוני', Advanced: 'מתקדם' };

export default function Academy() {
  const [cat, setCat] = useState<Cat>('all');
  const lessons = useProgress((s) => s.lessons);
  const level = useProgress((s) => s.profile.level);
  const list = useMemo(() => LESSONS.filter((l) => cat === 'all' || l.category === cat), [cat]);
  const done = LESSONS.filter((l) => lessons[l.id]).length;
  return (
    <div dir="rtl">
      <PageHeader eyebrow="קורסים" title="קורסים מובנים (באנגלית)"
        subtitle={`כל שיעור כולל הסבר שמותאם לרמה שלכם (${level}), הדגמות על הלוח, תרגילים אינטראקטיביים ומבחן. תוכן הקורסים כתוב כרגע באנגלית — לשיעורים בעברית עברו ל"שיעורים מונפשים".`} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={cat} onChange={setCat} items={(['all', 'Opening', 'Tactics', 'Strategy', 'Calculation', 'Endgame'] as Cat[]).map((c) => ({ value: c, label: c === 'all' ? 'הכול' : CAT_HE[c] }))} />
        <div className="w-48"><div className="mb-1 flex justify-between text-xs text-ink-300"><span>הושלמו</span><span>{done}/{LESSONS.length}</span></div><Progress value={(done / LESSONS.length) * 100} /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((l, i) => {
          const p = lessons[l.id];
          return (
            <Link key={l.id} to={`/academy/${l.id}`} className="card card-pad group flex flex-col transition hover:-translate-y-0.5 hover:border-jade-500/40" style={{ animationDelay: `${i * 30}ms` }}>
              <div className="flex items-center justify-between">
                <span className="label text-jade-400">{CAT_HE[l.category]}</span>
                {p ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : <span className="flex items-center gap-1 text-xs text-ink-400"><Clock className="h-3 w-3" />{l.minutes} דק׳</span>}
              </div>
              <div className="mt-2 font-display text-lg font-semibold text-white group-hover:text-jade-300"><span dir="ltr">{l.title}</span></div>
              <p className="mt-1 flex-1 text-sm text-ink-300" dir="ltr">{l.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Badge tone={l.level === 'Beginner' ? 'green' : l.level === 'Intermediate' ? 'blue' : 'yellow'}>{LVL_HE[l.level]}</Badge>
                <Badge>{l.exercises.length} תרגילים</Badge>
                <Badge>מבחן: {l.quiz.length} שאלות</Badge>
                {p && <Badge tone="green">מבחן {p.quizScore}/{l.quiz.length}</Badge>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
