import { useState } from 'react';
import clsx from 'clsx';
import { useProgress, type Level } from '../store/progress';
import { Button } from './ui';

const LEVELS: { value: Level; rating: number; title: string; desc: string }[] = [
  { value: 'beginner', rating: 300, title: 'מתחיל לגמרי', desc: 'יודע איך הכלים זזים (בערך 100–600)' },
  { value: 'beginner', rating: 800, title: 'מתחיל', desc: 'משחק כבר קצת (600–1000)' },
  { value: 'intermediate', rating: 1200, title: 'בינוני', desc: 'מכיר טקטיקות ופתיחות (1000–1600)' },
  { value: 'advanced', rating: 1700, title: 'מתקדם', desc: 'משחק במועדון או ברשת (1600+)' },
];

export function Onboarding() {
  const setProfile = useProgress((s) => s.setProfile);
  const [name, setName] = useState('');
  const [pick, setPick] = useState(0);
  const [rating, setRating] = useState('');
  const [target, setTarget] = useState('1500');
  const submit = () => {
    const l = LEVELS[pick];
    const r = Number(rating) || l.rating;
    setProfile({ name: name.trim(), level: l.value, dailyGoalMinutes: 20, onboarded: true, actualRating: Number(rating) || undefined, targetRating: Number(target) || 1500 });
    if (!Number(rating)) setProfile({ actualRating: undefined });
    // Seed the starting puzzle level from the chosen band when no real rating was given.
    if (!Number(rating) && !useProgress.getState().attempts.length) useProgress.setState({ puzzleRating: Math.max(300, r + 150) });
  };
  return (
    <div dir="rtl" className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <div className="card my-auto w-full max-w-lg p-5 sm:p-8 animate-fade-up">
        <div className="text-sm text-jade-400">ברוכים הבאים ל־ChessMind</div>
        <h2 id="onb-title" className="h-display mt-1 text-2xl text-white">בואו נבנה לכם תוכנית אימון</h2>
        <p className="mt-1 text-sm text-ink-300">20 דקות ביום, 7 ימים, ומשם האימון מתאים את עצמו אליכם. ההתקדמות נשמרת במכשיר הזה.</p>
        <label className="mt-5 block text-sm font-medium text-ink-200">השם שלכם (לא חובה)
          <input className="input mt-1.5" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <div className="mt-4 text-sm font-medium text-ink-200">הרמה שלכם</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {LEVELS.map((l, i) => (
            <button key={i} onClick={() => setPick(i)} className={clsx('rounded-xl border p-3 text-start transition', pick === i ? 'border-jade-500/60 bg-jade-500/10' : 'border-ink-600 bg-ink-850 hover:border-ink-500')}>
              <div className="text-sm font-semibold text-white">{l.title}</div>
              <div className="mt-0.5 text-xs text-ink-300">{l.desc}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-sm text-ink-200">הדירוג האמיתי שלכם (chess.com/lichess)
            <input className="input mt-1.5" inputMode="numeric" placeholder="למשל 300" value={rating} onChange={(e) => setRating(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="block text-sm text-ink-200">דירוג יעד
            <input className="input mt-1.5" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, ''))} />
          </label>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-400">בכנות: עלייה מ־300 ל־1500 לוקחת בדרך כלל חודשים של אימון. האפליקציה תמדוד את ההתקדמות האמיתית שלכם ותתאים את התוכנית — בלי הבטחות מזויפות.</p>
        <Button className="mt-6 w-full" size="lg" onClick={submit}>יאללה, מתחילים</Button>
      </div>
    </div>
  );
}
