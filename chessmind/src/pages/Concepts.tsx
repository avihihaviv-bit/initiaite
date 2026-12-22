import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, Circle, PlayCircle, ArrowRight } from 'lucide-react';
import { CONCEPTS, CONCEPT_GROUP_HE, conceptById, type Concept } from '../data/concepts';
import { ConceptLesson } from '../components/ConceptLesson';
import { useProgress } from '../store/progress';
import { conceptMastered } from '../lib/training';
import { Button } from '../components/ui';

const GROUPS: Concept['group'][] = ['tactic', 'mate', 'principle', 'endgame'];

export default function Concepts() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const progress = useProgress((s) => s.concepts);
  const [group, setGroup] = useState<Concept['group'] | 'all'>('all');

  // /concepts?theme=fork → the lesson for that tactic theme
  useEffect(() => {
    const t = params.get('theme');
    if (!t) return;
    const c = CONCEPTS.find((x) => x.theme === t || x.id === t);
    nav(c ? `/concepts/${c.id}` : '/concepts', { replace: true });
  }, [params, nav]);

  if (id) {
    const c = conceptById(id);
    if (!c) return <div className="card card-pad text-center" dir="rtl">השיעור לא נמצא. <Link className="text-jade-300 underline" to="/concepts">לכל השיעורים</Link></div>;
    const idx = CONCEPTS.indexOf(c);
    const next = CONCEPTS[idx + 1];
    return (
      <div className="mx-auto max-w-6xl space-y-4 page-in" dir="rtl">
        <Link to="/concepts" className="inline-flex items-center gap-1 text-sm text-ink-300 hover:text-white"><ArrowRight className="h-4 w-4" />כל השיעורים</Link>
        <ConceptLesson key={c.id} concept={c} />
        {next && <div className="flex justify-end"><Button to={`/concepts/${next.id}`}>השיעור הבא: {next.he} ←</Button></div>}
      </div>
    );
  }

  const mastered = CONCEPTS.filter((c) => conceptMastered(progress[c.id])).length;
  return (
    <div className="space-y-5 page-in" dir="rtl">
      <div>
        <h1 className="h-display text-2xl text-white sm:text-3xl">אקדמיית המושגים</h1>
        <p className="mt-1 text-ink-300">{CONCEPTS.length} שיעורים מונפשים — כל אחד עם הסבר פשוט, הדגמה, תרגול ומבחן. שלטתם ב־{mastered} מהם.</p>
        <div className="mt-3 h-2 max-w-md overflow-hidden rounded-full bg-ink-800"><div className="h-full rounded-full bg-jade-400 transition-all duration-700" style={{ width: `${(mastered / CONCEPTS.length) * 100}%` }} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {(['all', ...GROUPS] as const).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={clsx('rounded-full border px-3 py-1.5 text-sm transition', group === g ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-700 text-ink-300 hover:border-ink-500')}>
            {g === 'all' ? 'הכל' : CONCEPT_GROUP_HE[g]}
          </button>
        ))}
      </div>
      {GROUPS.filter((g) => group === 'all' || group === g).map((g) => (
        <section key={g}>
          <h2 className="mb-2 font-display text-lg font-semibold text-white">{CONCEPT_GROUP_HE[g]}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 stagger">
            {CONCEPTS.filter((c) => c.group === g).map((c) => {
              const p = progress[c.id];
              const done = conceptMastered(p);
              return (
                <Link key={c.id} to={`/concepts/${c.id}`} className={clsx('lift card group flex items-start gap-3 p-4', done && 'border-jade-500/40')}>
                  <span className={clsx('mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full', done ? 'bg-jade-500/20 text-jade-300' : 'bg-ink-800 text-ink-300 group-hover:text-white')}>
                    {done ? <CheckCircle2 className="h-5 w-5" /> : p?.seenDemo ? <Circle className="h-5 w-5" /> : <PlayCircle className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{c.he} <span className="text-xs font-normal text-ink-400" dir="ltr">{c.en}</span></div>
                    <p className="mt-0.5 line-clamp-2 text-sm text-ink-300">{c.simple}</p>
                    <div className="mt-1.5 text-[11px] text-ink-400">{done ? 'שולט ✓' : p ? `${p.seenDemo ? 'הדגמה ✓' : ''} ${p.practiceSolved ? 'תרגול ✓' : ''} ${p.quizTotal ? `מבחן ${p.quizCorrect}/${p.quizTotal}` : ''}` : 'לא התחלתם'}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
