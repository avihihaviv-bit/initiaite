import { Link } from 'react-router-dom';
import { Flame, Puzzle, Target, TrendingUp, ArrowRight, Brain, Clock, ChevronRight, AlertTriangle, Trophy } from 'lucide-react';
import { useProgress, estimateElo, streakDays, dayKey } from '../store/progress';
import { detectWeaknesses, recommendedLessons, nextStep, themeLabel } from '../lib/insights';
import { Card, Button, Badge, Progress, Ring, Stat, Empty } from '../components/ui';

const levelName = (elo: number) => (elo < 800 ? 'Novice' : elo < 1100 ? 'Beginner' : elo < 1400 ? 'Improver' : elo < 1700 ? 'Club player' : elo < 2000 ? 'Advanced' : 'Expert');
const timeAgo = (ts: number) => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };

export default function Dashboard() {
  const s = useProgress();
  const elo = estimateElo(s);
  const streak = streakDays(s.trainingSeconds, s.activity);
  const todayMin = Math.round((s.trainingSeconds[dayKey()] ?? 0) / 60);
  const goalPct = Math.min(100, (todayMin / s.profile.dailyGoalMinutes) * 100);
  const solved = s.attempts.filter((a) => a.solved).length;
  const { weaknesses, enoughData } = detectWeaknesses(s);
  const lessons = recommendedLessons(s);
  const next = nextStep(s);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const accuracy = s.attempts.length ? Math.round((s.attempts.filter((a) => a.solved && !a.usedHint).length / s.attempts.length) * 100) : null;

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <section className="relative overflow-hidden rounded-3xl border border-ink-700 bg-gradient-to-br from-ink-900 via-ink-900 to-jade-900/40 p-6 sm:p-8 animate-fade-up">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-jade-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="label text-jade-400">{greet}</div>
            <h1 className="h-display mt-2 text-3xl text-white sm:text-4xl">Welcome back, {s.profile.name || 'Player'}</h1>
            <p className="mt-2 max-w-xl text-sm text-ink-300">
              {next ? <>Next on your path: <span className="text-ink-100">{next.label}</span>.</> : 'You have completed every unit on the path — keep sharpening with puzzles and games.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="lg" to={next?.to ?? '/puzzles'} icon={<ArrowRight className="h-4 w-4" />}>Continue learning</Button>
              <Button size="lg" variant="secondary" to="/puzzles">Solve a puzzle</Button>
            </div>
          </div>
          <div className="flex items-center gap-5 rounded-2xl border border-ink-700 bg-ink-950/60 p-5">
            <Ring value={(elo / 2400) * 100} size={88} stroke={7}><span className="font-display text-lg tabular-nums">{elo}</span></Ring>
            <div>
              <div className="label">Estimated Elo</div>
              <div className="mt-1 text-lg font-semibold text-white">{levelName(elo)}</div>
              <div className="text-xs text-ink-400">Blend of puzzle rating {s.puzzleRating} and bot results</div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-center justify-between"><span className="label">Daily goal</span><Target className="h-4 w-4 text-jade-400" /></div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">{todayMin}<span className="text-base text-ink-400">/{s.profile.dailyGoalMinutes} min</span></div>
          <Progress value={goalPct} className="mt-2" />
        </div>
        <Stat label="Daily streak" value={<span className="flex items-center gap-1.5">{streak}<Flame className="h-5 w-5 text-orange-400" /></span>} sub={streak ? 'days in a row' : 'Train today to start a streak'} />
        <Stat label="Puzzles solved" value={solved} sub={accuracy !== null ? `${accuracy}% first-try accuracy` : 'No attempts yet'} icon={<Puzzle className="h-4 w-4" />} />
        <Stat label="Puzzle rating" value={s.puzzleRating} sub={`Best streak ${s.bestPuzzleStreak}`} icon={<TrendingUp className="h-4 w-4" />} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Weaknesses + recommendations */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><Brain className="h-5 w-5 text-jade-400" /><h2 className="h-display text-lg text-white">Detected weaknesses</h2></div>
            <Badge>From your training data</Badge>
          </div>
          {!enoughData ? (
            <Empty title="Not enough data yet">Solve at least 5 puzzles or review a game against a bot. Weaknesses are computed from your real results — nothing is guessed.<div className="mt-3"><Button size="sm" to="/puzzles">Start puzzles</Button></div></Empty>
          ) : weaknesses.length === 0 ? (
            <div className="mt-4 rounded-xl border border-jade-500/20 bg-jade-500/5 p-4 text-sm text-jade-200">No clear weaknesses so far — your accuracy is solid across the themes you have trained. Try harder puzzles or a stronger bot.</div>
          ) : (
            <ul className="mt-4 space-y-3">
              {weaknesses.slice(0, 4).map((w) => (
                <li key={w.id} className="rounded-xl border border-ink-700 bg-ink-850 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-medium text-white"><AlertTriangle className={w.severity === 'high' ? 'h-4 w-4 text-red-400' : 'h-4 w-4 text-yellow-400'} />{w.title}</div>
                      <div className="mt-0.5 text-sm text-ink-300">{w.detail}</div>
                    </div>
                    <Badge tone={w.severity === 'high' ? 'red' : 'yellow'}>{w.severity}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {w.recs.map((r) => <Link key={r.to} to={r.to} className="chip hover:border-jade-500/50 hover:text-white">{r.label}<ChevronRight className="h-3 w-3" /></Link>)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent activity */}
        <Card>
          <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-jade-400" /><h2 className="h-display text-lg text-white">Recent activity</h2></div>
          {s.activity.length === 0 ? <p className="mt-4 text-sm text-ink-400">Your training history will appear here.</p> : (
            <ul className="mt-4 space-y-2.5">
              {s.activity.slice(0, 7).map((a, i) => (
                <li key={i} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate text-ink-200">{a.label}</span><span className="shrink-0 text-xs text-ink-400">{timeAgo(a.ts)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recommended lessons */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="h-display text-lg text-white">Recommended for you</h2>
          <Link to="/academy" className="text-sm text-jade-300 hover:underline">All lessons</Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {lessons.map((l) => (
            <Link key={l.id} to={`/academy/${l.id}`} className="card group p-5 transition hover:-translate-y-0.5 hover:border-jade-500/40">
              <div className="flex items-center justify-between"><Badge tone="green">{l.category}</Badge><span className="text-xs text-ink-400">{l.minutes} min</span></div>
              <div className="mt-3 font-semibold text-white group-hover:text-jade-200">{l.title}</div>
              <p className="mt-1 line-clamp-2 text-sm text-ink-300">{l.summary}</p>
              <div className="mt-3 text-xs text-ink-400">{l.level}</div>
            </Link>
          ))}
          {lessons.length === 0 && <Empty title="Every lesson completed"><Trophy className="mx-auto mt-2 h-6 w-6 text-jade-400" /></Empty>}
        </div>
      </section>

      {/* Personalised recommendations */}
      <Card>
        <h2 className="h-display text-lg text-white">Personalised plan for today</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <PlanItem n={1} title={weaknesses[0] ? `Fix: ${weaknesses[0].title}` : 'Warm up with 5 puzzles'} to={weaknesses[0]?.recs[0]?.to ?? '/puzzles'} sub={weaknesses[0]?.recs[0]?.label ?? 'Rated puzzles near your level'} />
          <PlanItem n={2} title={lessons[0] ? `Study: ${lessons[0].title}` : 'Review an opening'} to={lessons[0] ? `/academy/${lessons[0].id}` : '/openings'} sub={lessons[0]?.summary ?? 'Practise move orders'} />
          <PlanItem n={3} title="Play and review a game" to="/play" sub={`Recommended bot: ${elo < 900 ? 'Beginner' : elo < 1300 ? 'Easy' : elo < 1700 ? 'Intermediate' : 'Advanced'}`} />
        </div>
        {s.attempts.length > 0 && <p className="mt-4 text-xs text-ink-400">Most trained theme: {themeLabel(s.attempts[s.attempts.length - 1].themes[0] ?? '')}.</p>}
      </Card>
    </div>
  );
}

function PlanItem({ n, title, sub, to }: { n: number; title: string; sub: string; to: string }) {
  return (
    <Link to={to} className="group flex gap-3 rounded-xl border border-ink-700 bg-ink-850 p-4 transition hover:border-jade-500/40">
      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-jade-500/15 text-xs font-bold text-jade-300">{n}</div>
      <div className="min-w-0"><div className="font-medium text-white group-hover:text-jade-200">{title}</div><div className="mt-0.5 line-clamp-2 text-xs text-ink-300">{sub}</div></div>
    </Link>
  );
}
