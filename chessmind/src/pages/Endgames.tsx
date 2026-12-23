import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Crown, CheckCircle2, PlayCircle, ArrowRight } from 'lucide-react';
import { PageHeader, Card, Badge, Button } from '../components/ui';
import { PositionChallenge } from '../components/PositionChallenge';
import { ENDGAME_UNITS } from '../data/endgames';
import { useProgress } from '../store/progress';
import { conceptById } from '../data/concepts';

export default function Endgames() {
  const progress = useProgress((s) => s.endgames);
  const concepts = useProgress((s) => s.concepts);
  const [active, setActive] = useState<string | null>(null);
  const unit = ENDGAME_UNITS.find((u) => u.id === active);
  const done = ENDGAME_UNITS.filter((u) => (progress[u.id]?.success ?? 0) > 0).length;

  if (unit) return (
    <div dir="rtl">
      <button onClick={() => setActive(null)} className="mb-3 flex items-center gap-1 text-sm text-jade-300 hover:underline"><ArrowRight className="h-4 w-4" />חזרה לקורס הסיומים</button>
      <PageHeader eyebrow={`סיומים · ${unit.level}`} title={unit.title} subtitle={unit.why} />
      {unit.concept && conceptById(unit.concept) && <div className="mb-3 text-sm"><Link className="text-jade-300 underline" to={`/concepts/${unit.concept}`}>לפני התרגיל: השיעור המונפש "{conceptById(unit.concept)!.he}"</Link></div>}
      <PositionChallenge key={unit.id} challenge={unit.drill} onDone={(r) => useProgress.getState().recordEndgame(unit.id, r.success)} />
      <p className="mt-3 text-xs text-ink-400">הבוט כאן משחק בעוצמת Stockfish מלאה כמגן. ההצלחה נקבעת לפי מט בפועל, או לפי הערכת Stockfish בסוף התרגיל.</p>
    </div>
  );

  return (
    <div dir="rtl">
      <PageHeader eyebrow="קורס" title="קורס הסיומים" subtitle={`ממט בסיסי ועד לוסנה. כל תרגיל משוחק מול Stockfish שמגן בכל הכוח — אם ניצחתם, זה אמיתי. הושלמו ${done}/${ENDGAME_UNITS.length}.`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ENDGAME_UNITS.map((u, i) => {
          const p = progress[u.id];
          const ok = (p?.success ?? 0) > 0;
          const lesson = u.concept ? concepts[u.concept] : undefined;
          return (
            <Card key={u.id} className={clsx('flex flex-col transition hover:-translate-y-0.5', ok && 'border-jade-500/40')}>
              <div className="flex items-center justify-between">
                <Badge tone={u.level === 'בסיס' ? 'green' : u.level === 'בינוני' ? 'yellow' : 'red'}>{`שיעור ${i + 1} · ${u.level}`}</Badge>
                {ok ? <CheckCircle2 className="h-5 w-5 text-jade-400" /> : <Crown className="h-5 w-5 text-ink-500" />}
              </div>
              <div className="mt-2 font-display text-lg font-semibold text-white">{u.title}</div>
              <p className="mt-1 flex-1 text-sm text-ink-300">{u.why}</p>
              <div className="mt-2 text-xs text-ink-400">{p ? `${p.success}/${p.attempts} הצלחות` : 'עוד לא ניסיתם'}{lesson?.seenDemo ? ' · צפיתם בשיעור' : ''}</div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" icon={<PlayCircle className="h-4 w-4" />} onClick={() => setActive(u.id)}>{ok ? 'שוב' : 'לתרגיל'}</Button>
                {u.concept && <Button size="sm" variant="secondary" to={`/concepts/${u.concept}`}>שיעור</Button>}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
