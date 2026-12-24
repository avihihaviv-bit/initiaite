import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Flame, Puzzle, Clock, Target, TrendingUp, TrendingDown, Play, Lightbulb, Swords, Pencil, Info } from 'lucide-react';
import { useProgress, estimateElo, streakDays, dayKey, themeStats } from '../store/progress';
import { planFor, currentDay, conceptMastered, PROGRAM } from '../lib/training';
import { CONCEPTS, conceptById } from '../data/concepts';
import { tacticById } from '../data/tactics';
import { Button, Ring } from '../components/ui';
import { WeekPath } from './Today';
import { CoachCard } from '../components/CoachCard';
import { duePuzzles } from '../lib/srs';
import { BookMarked } from 'lucide-react';

const DAYS_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const themeHe = (t: string) => tacticById(t)?.he ?? t;

export default function Dashboard() {
  const s = useProgress();
  const elo = estimateElo(s);
  const streak = streakDays(s.trainingSeconds, s.activity);
  const today = dayKey();
  const todayMin = Math.round((s.trainingSeconds[today] ?? 0) / 60);
  const totalMin = Math.round(Object.values(s.trainingSeconds).reduce((a, b) => a + b, 0) / 60);
  const attempts = s.attempts;
  const accuracy = attempts.length ? Math.round((attempts.filter((a) => a.solved && !a.usedHint).length / attempts.length) * 100) : null;
  const stats = themeStats(attempts).filter((t) => t.attempts >= 3);
  const strongest = [...stats].sort((a, b) => b.accuracy - a.accuracy).slice(0, 2);
  const weakest = [...stats].sort((a, b) => a.accuracy - b.accuracy).filter((t) => t.accuracy < 70).slice(0, 2);
  const todaySession = s.sessions.find((x) => x.id === today);
  const day = todaySession?.day ?? currentDay(s.sessions);
  const plan = planFor(day, attempts, s.concepts);
  const mastered = CONCEPTS.filter((c) => conceptMastered(s.concepts[c.id])).length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'בוקר טוב' : hour < 18 ? 'צהריים טובים' : 'ערב טוב';

  // Last 7 days of real training minutes.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { k, label: DAYS_HE[d.getDay()], min: Math.round((s.trainingSeconds[k] ?? 0) / 60), today: k === today };
  });
  const maxMin = Math.max(20, ...week.map((w) => w.min));

  const recs: { to: string; label: string; icon: typeof Play }[] = [];
  if (!todaySession?.completedAt) recs.push({ to: '/today', label: `האימון של היום: ${plan.title}`, icon: Play });
  for (const w of weakest) recs.push({ to: `/puzzles?theme=${w.theme}`, label: `חידות ${themeHe(w.theme)} (${w.accuracy}% דיוק)`, icon: Target });
  for (const w of weakest) { const c = CONCEPTS.find((x) => x.theme === w.theme); if (c) recs.push({ to: `/concepts/${c.id}`, label: `שיעור: ${c.he}`, icon: Lightbulb }); }
  if (!s.games.length) recs.push({ to: '/play?level=b400', label: 'משחק ראשון נגד בוט 400', icon: Swords });
  const firstNotMastered = CONCEPTS.find((c) => !conceptMastered(s.concepts[c.id]));
  if (recs.length < 4 && firstNotMastered) recs.push({ to: `/concepts/${firstNotMastered.id}`, label: `שיעור: ${firstNotMastered.he}`, icon: Lightbulb });

  const due = duePuzzles(attempts).length;
  return (
    <div dir="rtl" className="space-y-5">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-ink-700 bg-gradient-to-bl from-jade-900/50 via-ink-900 to-ink-900 p-5 sm:p-8 animate-fade-up">
        <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-jade-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="text-sm text-jade-300">{greet}{s.profile.name ? `, ${s.profile.name}` : ''}</div>
            <h1 className="h-display mt-1 text-2xl text-white sm:text-4xl">{todaySession?.completedAt ? 'האימון של היום הושלם!' : `יום ${day}: ${plan.title}`}</h1>
            <p className="mt-2 max-w-xl text-sm text-ink-300">{todaySession?.completedAt ? 'כל הכבוד. אפשר להמשיך עם חידות או משחק — או לחזור מחר ליום הבא.' : plan.subtitle}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="lg" className={clsx(!todaySession?.completedAt && 'pulse-ring')} to="/today" icon={<Play className="h-4 w-4" />}>
                {todaySession && !todaySession.completedAt ? 'המשיכו את האימון' : todaySession?.completedAt ? 'סיכום האימון' : 'התחילו את האימון היומי של 20 דקות'}
              </Button>
              <Button size="lg" variant="secondary" to="/puzzles">חידות</Button>
            </div>
          </div>
          <RatingCard elo={elo} />
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatCard label="היום" icon={<Clock className="h-4 w-4 text-jade-300" />} value={<>{todayMin}<span className="text-base text-ink-400">/20 דק׳</span></>}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-jade-400 transition-all duration-700" style={{ width: `${Math.min(100, (todayMin / 20) * 100)}%` }} /></div>
        </StatCard>
        <StatCard label="רצף ימים" icon={<Flame className={clsx('h-4 w-4 text-orange-400', streak > 0 && 'flame')} />} value={streak} sub={streak ? 'ימים ברצף' : 'התאמנו היום כדי להתחיל רצף'} />
        <StatCard label="דיוק בחידות" icon={<Puzzle className="h-4 w-4 text-sky-300" />} value={accuracy === null ? '—' : `${accuracy}%`} sub={attempts.length ? `${attempts.filter((a) => a.solved).length} נפתרו מתוך ${attempts.length}` : 'עוד לא פתרתם חידות'} />
        <StatCard label="זמן אימון כולל" icon={<Clock className="h-4 w-4 text-ink-300" />} value={totalMin < 60 ? `${totalMin} דק׳` : `${(totalMin / 60).toFixed(1)} ש׳`} sub={`${mastered}/${CONCEPTS.length} מושגים נשלטו`} />
      </section>

      {due > 0 && (
        <Link to="/puzzles?mode=review" className="lift flex items-center justify-between gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 p-4">
          <span className="flex items-center gap-3"><BookMarked className="h-6 w-6 text-red-300" /><span><b className="text-white">{due} חידות מחכות לחזרה</b><span className="block text-xs text-ink-300">טעויות מהימים הקודמים — חזרה בזמן הנכון היא הדרך הכי יעילה לא לחזור עליהן.</span></span></span>
          <span className="text-sm text-red-200">למחברת הטעויות ←</span>
        </Link>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link to="/trainers?t=daily" className="lift flex items-center gap-3 rounded-2xl border border-yellow-400/30 bg-yellow-500/10 p-4">
          <span className="text-2xl">📅</span><span><b className="text-white">חידת היום</b><span className="block text-xs text-ink-300">{localStorage.getItem('cm-daily-' + dayKey()) === '1' ? 'נפתרה היום ✓' : 'חידה אחת, זהה לכולם — השוו עם חברים'}</span></span>
        </Link>
        <Link to="/friends" className="lift flex items-center gap-3 rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4">
          <span className="text-2xl">🤝</span><span><b className="text-white">שחקו נגד חבר</b><span className="block text-xs text-ink-300">על אותו מכשיר, אונליין או בקוד בוואטסאפ</span></span>
        </Link>
        <Link to="/trainers?t=hanging" className="lift flex items-center gap-3 rounded-2xl border border-jade-400/30 bg-jade-500/10 p-4">
          <span className="text-2xl">👁️</span><span><b className="text-white">אימוני ראייה</b><span className="block text-xs text-ink-300">מה תלוי? · קואורדינטות · מסלול פרש</span></span>
        </Link>
      </div>
      <CoachCard />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Weekly chart */}
        <section className="card p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold text-white">השבוע שלכם</h2><span className="text-xs text-ink-400">דקות אימון בכל יום · יעד 20</span></div>
          <div className="mt-4 flex h-40 items-end gap-2" dir="ltr">
            {week.map((w) => (
              <div key={w.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] tabular-nums text-ink-400">{w.min || ''}</span>
                <div className="relative w-full flex-1 overflow-hidden rounded-lg bg-ink-850">
                  <div className="absolute inset-x-0 border-t border-dashed border-jade-500/40" style={{ bottom: `${(20 / maxMin) * 100}%` }} />
                  <div className={clsx('absolute inset-x-0 bottom-0 rounded-lg transition-all duration-700', w.min >= 20 ? 'bg-jade-400' : 'bg-jade-600/70')} style={{ height: `${(w.min / maxMin) * 100}%` }} />
                </div>
                <span className={clsx('text-xs', w.today ? 'font-bold text-white' : 'text-ink-400')}>{w.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Skills */}
        <section className="card p-4 sm:p-5">
          <h2 className="font-display text-lg font-semibold text-white">חוזקות וחולשות</h2>
          {stats.length === 0 ? (
            <p className="mt-3 text-sm text-ink-400">אחרי כ־10 חידות נראה כאן את הנושאים החזקים והחלשים שלכם — מחושב רק מהתוצאות האמיתיות שלכם.</p>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              <div>
                <div className="mb-1 flex items-center gap-1 text-xs text-jade-300"><TrendingUp className="h-3.5 w-3.5" />הכי חזק</div>
                {strongest.map((t) => <SkillRow key={t.theme} name={themeHe(t.theme)} acc={t.accuracy} n={t.attempts} />)}
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1 text-xs text-orange-300"><TrendingDown className="h-3.5 w-3.5" />צריך תרגול</div>
                {weakest.length ? weakest.map((t) => <SkillRow key={t.theme} name={themeHe(t.theme)} acc={t.accuracy} n={t.attempts} />) : <p className="text-ink-400">אין נושא מתחת ל־70% — מצוין!</p>}
              </div>
              <Link to="/progress" className="inline-block text-xs text-jade-300 hover:underline">מפת המיומנויות המלאה ←</Link>
            </div>
          )}
        </section>
      </div>

      {/* Recommendations */}
      <section className="card p-4 sm:p-5">
        <h2 className="font-display text-lg font-semibold text-white">מומלץ עכשיו</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 stagger">
          {recs.slice(0, 4).map((r) => { const Icon = r.icon; return (
            <Link key={r.to + r.label} to={r.to} className="lift group flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-850 p-3 text-sm">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-jade-500/15 text-jade-300"><Icon className="h-4 w-4" /></span>
              <span className="text-ink-100 group-hover:text-white">{r.label}</span>
            </Link>
          ); })}
        </div>
        {todaySession?.conceptId && conceptById(todaySession.conceptId) && <p className="mt-3 text-xs text-ink-400">הנושא של היום: {conceptById(todaySession.conceptId)!.he}</p>}
      </section>

      {day <= PROGRAM.length + 1 && <WeekPath day={day} sessions={s.sessions} />}
    </div>
  );
}

function RatingCard({ elo }: { elo: number }) {
  const profile = useProgress((s) => s.profile);
  const setProfile = useProgress((s) => s.setProfile);
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(String(profile.actualRating ?? ''));
  const target = profile.targetRating ?? 1500;
  return (
    <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-ink-700 bg-ink-950/60 p-4">
      <Ring value={Math.min(100, (elo / target) * 100)} size={84} stroke={7}><span className="font-display text-lg tabular-nums">{elo}</span></Ring>
      <div className="text-sm">
        <div className="flex items-center gap-1 text-xs text-ink-400">רמת אימון משוערת <span title="מחושב מדירוג החידות שלכם ומתוצאות נגד הבוטים. זה לא דירוג רשמי."><Info className="h-3.5 w-3.5" /></span></div>
        <div className="mt-1 text-ink-200">
          דירוג אמיתי: {edit ? (
            <form className="inline-flex gap-1" onSubmit={(e) => { e.preventDefault(); const n = Number(val); setProfile({ actualRating: n > 0 ? n : undefined }); setEdit(false); }}>
              <input autoFocus inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, ''))} className="w-16 rounded bg-ink-800 px-1.5 text-white" />
              <button className="text-jade-300">שמור</button>
            </form>
          ) : (
            <button onClick={() => setEdit(true)} className="inline-flex items-center gap-1 font-semibold text-white hover:text-jade-200">{profile.actualRating ?? 'לא הוזן'}<Pencil className="h-3 w-3" /></button>
          )}
        </div>
        <div className="text-xs text-ink-400">יעד: {target}</div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, icon, children }: { label: string; value: React.ReactNode; sub?: string; icon?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card lift p-4">
      <div className="flex items-center justify-between"><span className="text-xs text-ink-400">{label}</span>{icon}</div>
      <div className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-white">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-400">{sub}</div>}
      {children}
    </div>
  );
}

function SkillRow({ name, acc, n }: { name: string; acc: number; n: number }) {
  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-ink-200"><span>{name}</span><span className="tabular-nums text-ink-400">{acc}% · {n}</span></div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-ink-700"><div className={clsx('h-full rounded-full transition-all duration-700', acc >= 70 ? 'bg-jade-400' : acc >= 50 ? 'bg-yellow-400' : 'bg-orange-400')} style={{ width: `${acc}%` }} /></div>
    </div>
  );
}

