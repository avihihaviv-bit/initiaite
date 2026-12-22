import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, Cell } from 'recharts';
import { Trophy, Target, Clock, BookOpen, Swords, Flame } from 'lucide-react';
import { PageHeader, Card, Stat, Empty, Badge, Progress as Bar2 } from '../components/ui';
import { useProgress, estimateElo, themeStats, streakDays, dayKey } from '../store/progress';
import { themeLabel, detectWeaknesses } from '../lib/insights';
import { LESSONS } from '../data/lessons';
import { OPENINGS } from '../data/openings';

const tip = { contentStyle: { background: '#0d1112', border: '1px solid #2a3436', borderRadius: 10, fontSize: 12 }, labelStyle: { color: '#a3aead' } };

export default function ProgressPage() {
  const s = useProgress();
  const elo = estimateElo(s);
  const stats = themeStats(s.attempts);
  const solved = s.attempts.filter((a) => a.solved).length;
  const accuracy = s.attempts.length ? Math.round((s.attempts.filter((a) => a.solved && !a.usedHint).length / s.attempts.length) * 100) : 0;
  const totalMin = Math.round(Object.values(s.trainingSeconds).reduce((a, b) => a + b, 0) / 60);
  const history = s.ratingHistory.map((h, i) => ({ i: i + 1, date: new Date(h.ts).toLocaleDateString(), puzzle: h.puzzle, est: h.est }));
  const days = useMemo(() => Array.from({ length: 14 }).map((_, k) => { const d = new Date(); d.setDate(d.getDate() - (13 - k)); const key = dayKey(d); return { day: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2), min: Math.round((s.trainingSeconds[key] ?? 0) / 60) }; }), [s.trainingSeconds]);
  const games = s.games.filter((g) => g.outcome !== 'abandoned');
  const wins = games.filter((g) => g.outcome === 'win').length;
  const { weaknesses, strengths } = detectWeaknesses(s);

  return (
    <div>
      <PageHeader eyebrow="Statistics" title="Your progress" subtitle="Every number here comes from your own activity in ChessMind, stored in this browser." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Estimated Elo" value={elo} icon={<Trophy className="h-4 w-4" />} sub="puzzles + games" />
        <Stat label="Puzzle rating" value={s.puzzleRating} icon={<Target className="h-4 w-4" />} sub={`${solved} solved`} />
        <Stat label="Puzzle accuracy" value={`${accuracy}%`} sub={`${s.attempts.length} attempts`} />
        <Stat label="Day streak" value={streakDays(s.trainingSeconds, s.activity)} icon={<Flame className="h-4 w-4" />} sub={`best puzzle run ${s.bestPuzzleStreak}`} />
        <Stat label="Training time" value={`${totalMin}m`} icon={<Clock className="h-4 w-4" />} sub="active time" />
        <Stat label="Bot games" value={games.length} icon={<Swords className="h-4 w-4" />} sub={`${wins} won`} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="h-display mb-3 text-white">Rating history</div>
          {history.length >= 2 ? (
            <div className="h-56"><ResponsiveContainer><LineChart data={history}>
              <CartesianGrid stroke="#1c2426" vertical={false} />
              <XAxis dataKey="i" tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis domain={['dataMin - 50', 'dataMax + 50']} tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
              <Tooltip {...tip} labelFormatter={(i) => history[Number(i) - 1]?.date ?? ''} />
              <Line type="monotone" dataKey="puzzle" name="Puzzle rating" stroke="#4ade80" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="est" name="Estimated Elo" stroke="#38bdf8" strokeWidth={2} dot={false} />
            </LineChart></ResponsiveContainer></div>
          ) : <Empty title="Not enough data yet">Solve a few puzzles to see your rating curve.</Empty>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">Training minutes · last 14 days</div>
          <div className="h-56"><ResponsiveContainer><BarChart data={days}>
            <XAxis dataKey="day" tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
            <Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
            <Bar dataKey="min" name="Minutes" radius={[6, 6, 0, 0]}>{days.map((d, i) => <Cell key={i} fill={d.min >= s.profile.dailyGoalMinutes ? '#4ade80' : '#2f6f45'} />)}</Bar>
          </BarChart></ResponsiveContainer></div>
          <p className="mt-1 text-[11px] text-ink-400">Bright bars reached your daily goal of {s.profile.dailyGoalMinutes} minutes.</p>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="h-display mb-3 text-white">Accuracy by puzzle theme</div>
          {stats.length ? (
            <div className="space-y-2.5">
              {stats.map((st) => (
                <div key={st.theme}>
                  <div className="mb-1 flex justify-between text-xs"><span className="text-ink-200">{themeLabel(st.theme)}</span><span className="tabular-nums text-ink-400">{st.accuracy}% · {st.attempts}</span></div>
                  <Bar2 value={st.accuracy} tone={st.accuracy < 60 ? 'yellow' : 'green'} />
                </div>
              ))}
            </div>
          ) : <Empty title="No puzzles yet">Your per-theme accuracy will appear here.</Empty>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">Strengths & weaknesses</div>
          {weaknesses.length || strengths.length ? (
            <div className="space-y-3">
              {strengths.map((st) => <div key={st.theme} className="flex items-center justify-between rounded-lg bg-jade-500/5 px-3 py-2 text-sm"><span className="text-jade-200">{themeLabel(st.theme)}</span><Badge tone="green">{st.accuracy}%</Badge></div>)}
              {weaknesses.map((w) => <div key={w.id} className="rounded-lg bg-yellow-500/5 px-3 py-2 text-sm"><div className="flex items-center justify-between"><span className="text-yellow-100">{w.title}</span><Badge tone={w.severity === 'high' ? 'red' : 'yellow'}>{w.severity}</Badge></div><div className="text-xs text-ink-300">{w.detail}</div></div>)}
            </div>
          ) : <Empty title="Keep training">Strengths and weaknesses are detected once you have a few puzzles or a reviewed game.</Empty>}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="h-display mb-3 flex items-center gap-2 text-white"><BookOpen className="h-4 w-4 text-jade-400" />Lessons</div>
          <div className="mb-2 text-sm text-ink-300">{Object.keys(s.lessons).length}/{LESSONS.length} completed</div>
          <Bar2 value={(Object.keys(s.lessons).length / LESSONS.length) * 100} />
          <ul className="mt-3 space-y-1 text-xs text-ink-300">{Object.entries(s.lessons).slice(0, 6).map(([id, p]) => <li key={id} className="flex justify-between"><span>{LESSONS.find((l) => l.id === id)?.title}</span><span>quiz {p.quizScore}</span></li>)}</ul>
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">Openings</div>
          {Object.keys(s.openings).length ? <ul className="space-y-1.5 text-sm">{Object.entries(s.openings).map(([id, p]) => <li key={id} className="flex justify-between"><span className="text-ink-200">{OPENINGS.find((o) => o.id === id)?.name}</span><span className="text-ink-400">{p.bestAccuracy}%{p.mastered ? ' ✓' : ''}</span></li>)}</ul> : <p className="text-sm text-ink-400">No opening practice yet.</p>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">Recent games</div>
          {games.length ? <ul className="space-y-1.5 text-sm">{games.slice(0, 6).map((g) => <li key={g.id} className="flex justify-between"><span className="text-ink-200">vs {g.bot}</span><span className={g.outcome === 'win' ? 'text-jade-300' : g.outcome === 'loss' ? 'text-red-300' : 'text-ink-300'}>{g.outcome}{g.accuracy !== undefined ? ` · ${g.accuracy}%` : ''}</span></li>)}</ul> : <p className="text-sm text-ink-400">No games yet.</p>}
        </Card>
      </div>
    </div>
  );
}
