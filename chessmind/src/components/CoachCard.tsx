import { useMemo } from 'react';
import { Sparkles, AlertTriangle, ThumbsUp, ArrowLeft } from 'lucide-react';
import { Button } from './ui';
import { useProgress } from '../store/progress';
import { analyseProfile } from '../lib/coach';

/** The personal coach's diagnosis: the top problems with the evidence behind each. Nothing is shown without data. */
export function CoachCard({ max = 3 }: { max?: number }) {
  const attempts = useProgress((s) => s.attempts);
  const games = useProgress((s) => s.games);
  const thinkResults = useProgress((s) => s.thinkResults);
  const { findings, strengths } = useMemo(() => analyseProfile({ attempts, games, thinkResults }), [attempts, games, thinkResults]);
  const recent = attempts.slice(-60).length;

  return (
    <section dir="rtl" className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-lg font-semibold text-white"><Sparkles className="h-5 w-5 text-jade-300" />המאמן האישי שלכם</div>
        <span className="text-[11px] text-ink-500">מבוסס על {recent} חידות אחרונות, {games.length} משחקים ו־{thinkResults.length} אימוני חשיבה</span>
      </div>
      {recent < 8 && games.length === 0 && thinkResults.length < 3 ? (
        <p className="text-sm text-ink-300">עוד אין מספיק נתונים כדי לאבחן דפוסים — המאמן לא ממציא. פתרו לפחות 8 חידות (או שחקו משחק ונתחו אותו), ותקבלו כאן אבחון אישי.</p>
      ) : (
        <div className="space-y-2.5">
          {findings.slice(0, max).map((f, i) => (
            <div key={f.id} className="rounded-xl border border-orange-400/20 bg-orange-400/5 p-3 stagger">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-orange-100"><AlertTriangle className="h-4 w-4 shrink-0" />{i === 0 ? 'הכי חשוב: ' : ''}{f.title}</div>
                  <div className="mt-1 text-xs text-ink-300">{f.evidence}</div>
                  <div className="mt-1.5 text-sm text-ink-100">{f.tip}</div>
                </div>
                <Button size="sm" variant={i === 0 ? 'primary' : 'secondary'} to={f.action.to} icon={<ArrowLeft className="h-3.5 w-3.5" />} className="shrink-0">{f.action.label}</Button>
              </div>
            </div>
          ))}
          {!findings.length && <p className="text-sm text-jade-200">לא נמצא דפוס טעויות חוזר בנתונים האחרונים. המשיכו כך — והעלו את הקושי.</p>}
          {strengths.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {strengths.slice(0, 3).map((s) => <span key={s.title} title={s.evidence} className="flex items-center gap-1 rounded-full bg-jade-500/10 px-3 py-1 text-xs text-jade-200"><ThumbsUp className="h-3.5 w-3.5" />חוזקה: {s.title} <span className="text-jade-400/80">· {s.evidence}</span></span>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
