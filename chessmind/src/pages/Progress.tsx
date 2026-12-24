import clsx from 'clsx';
import { achievements } from '../lib/trainers';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, RadarChart, PolarGrid, PolarAngleAxis, Radar, PolarRadiusAxis } from 'recharts';
import { Trophy, Target, Swords, Flame, Timer, Info, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Card, Stat, Empty, Badge, Progress as Bar2 } from '../components/ui';
import { useProgress, estimateElo, themeStats, streakDays } from '../store/progress';
import { tacticById } from '../data/tactics';
import { CONCEPTS } from '../data/concepts';
import { conceptMastered } from '../lib/training';
import { OPENINGS } from '../data/openings';

const tip = { contentStyle: { background: '#0d1112', border: '1px solid #2a3436', borderRadius: 10, fontSize: 12, direction: 'rtl' as const }, labelStyle: { color: '#a3aead' } };

/** Skill map axes → the puzzle themes that measure them. */
const SKILLS: { he: string; themes: string[] }[] = [
  { he: 'כלים תלויים', themes: ['hangingPiece', 'trappedPiece'] },
  { he: 'מזלגות', themes: ['fork', 'doubleAttack'] },
  { he: 'נעיצה ושיפוד', themes: ['pin', 'skewer'] },
  { he: 'גילוי', themes: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'] },
  { he: 'מטים', themes: ['mateIn1', 'mateIn2', 'mateIn3', 'backRank', 'smotheredMate', 'arabianMate', 'anastasiaMate', 'bodenMate', 'epauletteMate'] },
  { he: 'קומבינציות', themes: ['removingTheDefender', 'deflection', 'decoy', 'overloading', 'zwischenzug', 'sacrifice', 'interference', 'xRayAttack', 'clearance'] },
  { he: 'סיומים', themes: ['endgame', 'opposition', 'promotion', 'underPromotion'] },
  { he: 'הגנה', themes: ['defensiveMove', 'perpetualCheck', 'stalemate'] },
];

const OUTCOME_HE = { win: 'ניצחון', loss: 'הפסד', draw: 'תיקו', abandoned: 'ננטש' } as const;

export default function ProgressPage() {
  const s = useProgress();
  const elo = estimateElo(s);
  const stats = themeStats(s.attempts);
  const solved = s.attempts.filter((a) => a.solved).length;
  const accuracy = s.attempts.length ? Math.round((s.attempts.filter((a) => a.solved && !a.usedHint).length / s.attempts.length) * 100) : 0;
  const avgSec = s.attempts.length ? Math.round(s.attempts.reduce((a, b) => a + Math.min(b.ms, 600_000), 0) / s.attempts.length / 1000) : 0;
  const totalMin = Math.round(Object.values(s.trainingSeconds).reduce((a, b) => a + b, 0) / 60);
  const history = s.ratingHistory.map((h, i) => ({ i: i + 1, date: new Date(h.ts).toLocaleDateString('he-IL'), puzzle: h.puzzle, est: h.est }));
  const games = s.games.filter((g) => g.outcome !== 'abandoned');
  const wins = games.filter((g) => g.outcome === 'win').length;

  const skillMap = useMemo(() => SKILLS.map((k) => {
    const rel = s.attempts.filter((a) => a.themes.some((t) => k.themes.includes(t)));
    const ok = rel.filter((a) => a.solved && !a.usedHint).length;
    return { skill: k.he, value: rel.length >= 2 ? Math.round((ok / rel.length) * 100) : 0, n: rel.length };
  }), [s.attempts]);
  const measured = skillMap.filter((x) => x.n >= 2).length;

  const mistakes = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of s.attempts) if (!a.solved) for (const t of a.themes) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [s.attempts]);
  const maxMistake = Math.max(1, ...mistakes.map((m) => m[1]));
  const mastered = CONCEPTS.filter((c) => conceptMastered(s.concepts[c.id]));
  const needsPractice = CONCEPTS.filter((c) => s.concepts[c.id] && !conceptMastered(s.concepts[c.id]));
  const sessions = [...s.sessions].reverse().slice(0, 10);
  const endgameStat = skillMap.find((x) => x.skill === 'סיומים')!;

  return (
    <div dir="rtl" className="space-y-5">
      <div>
        <h1 className="h-display text-2xl text-white sm:text-3xl">ההתקדמות שלי</h1>
        <p className="mt-1 text-sm text-ink-300">כל מספר כאן מחושב מהפעילות האמיתית שלכם, ונשמר בדפדפן הזה.</p>
      </div>

      <div className="flex gap-3 rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 text-sm text-sky-50">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
        <div>
          <b>דירוג אמיתי מול רמת אימון משוערת.</b> הדירוג האמיתי שלכם ({s.profile.actualRating ?? 'לא הוזן'}) הוא מה שאתר כמו chess.com או lichess נותן לכם במשחקים נגד אנשים.
          "רמת האימון המשוערת" ({elo}) מחושבת מדירוג החידות כאן ומתוצאות נגד הבוטים — היא מראה מגמה, לא דירוג רשמי. החידות לבדן לא מספיקות כדי לקבוע דירוג משחק.
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 stagger">
        <Stat label="רמת אימון משוערת" value={elo} icon={<Trophy className="h-4 w-4" />} sub="חידות + משחקים" />
        <Stat label="דירוג חידות" value={s.puzzleRating} icon={<Target className="h-4 w-4" />} sub={`${solved} נפתרו`} />
        <Stat label="דיוק" value={`${accuracy}%`} sub={`${s.attempts.length} ניסיונות`} />
        <Stat label="זמן ממוצע לחידה" value={`${avgSec}ש׳`} icon={<Timer className="h-4 w-4" />} sub="שניות" />
        <Stat label="רצף ימים" value={streakDays(s.trainingSeconds, s.activity)} icon={<Flame className="h-4 w-4" />} sub={`רצף חידות שיא ${s.bestPuzzleStreak}`} />
        <Stat label="משחקים" value={games.length} icon={<Swords className="h-4 w-4" />} sub={`${wins} ניצחונות · ${totalMin} דק׳ אימון`} />
      </div>

      <Achievements />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="h-display mb-1 text-white">מפת מיומנויות</div>
          <p className="mb-2 text-xs text-ink-400">אחוז הצלחה בחידות בכל תחום (בלי רמזים). תחום עם פחות מ־2 חידות מופיע כ־0 עד שיהיו נתונים.</p>
          {measured >= 1 ? (
            <div className="h-72" dir="ltr"><ResponsiveContainer><RadarChart data={skillMap} outerRadius="72%">
              <PolarGrid stroke="#2a3436" />
              <PolarAngleAxis dataKey="skill" tick={{ fill: '#cbd5d4', fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar dataKey="value" stroke="#81b64c" fill="#81b64c" fillOpacity={0.35} isAnimationActive />
              <Tooltip {...tip} formatter={(v: number, _n, p: { payload?: { n: number } }) => [`${v}% (${p.payload?.n ?? 0} חידות)`, 'הצלחה']} />
            </RadarChart></ResponsiveContainer></div>
          ) : <Empty title="עוד אין מספיק נתונים">פתרו כמה חידות באימון היומי כדי לראות את המפה.</Empty>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">היסטוריית דירוג החידות</div>
          {history.length >= 2 ? (
            <div className="h-64" dir="ltr"><ResponsiveContainer><LineChart data={history}>
              <CartesianGrid stroke="#1c2426" vertical={false} />
              <XAxis dataKey="i" tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis domain={['dataMin - 50', 'dataMax + 50']} tick={{ fill: '#6b7877', fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
              <Tooltip {...tip} labelFormatter={(i) => history[Number(i) - 1]?.date ?? ''} />
              <Line type="monotone" dataKey="puzzle" name="דירוג חידות" stroke="#4ade80" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="est" name="רמת אימון משוערת" stroke="#38bdf8" strokeWidth={2} dot={false} />
            </LineChart></ResponsiveContainer></div>
          ) : <Empty title="עוד אין מספיק נתונים">פתרו כמה חידות כדי לראות את הגרף.</Empty>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="h-display mb-3 text-white">טעויות לפי נושא</div>
          {mistakes.length ? (
            <ul className="space-y-2 text-sm">{mistakes.map(([t, n]) => (
              <li key={t}><div className="flex justify-between text-ink-200"><span>{tacticById(t)?.he ?? t}</span><span className="text-ink-400">{n}</span></div>
                <div className="mt-0.5 h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full bg-orange-400 transition-all duration-700" style={{ width: `${(n / maxMistake) * 100}%` }} /></div></li>
            ))}</ul>
          ) : <p className="text-sm text-ink-400">אין עדיין טעויות רשומות.</p>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">מושגים</div>
          <div className="mb-2 text-sm text-ink-300">שלטתם ב־{mastered.length} מתוך {CONCEPTS.length}</div>
          <Bar2 value={(mastered.length / CONCEPTS.length) * 100} />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {mastered.map((c) => <Link key={c.id} to={`/concepts/${c.id}`} className="chip border-jade-500/30 text-jade-200"><CheckCircle2 className="h-3 w-3" />{c.he}</Link>)}
            {needsPractice.map((c) => <Link key={c.id} to={`/concepts/${c.id}`} className="chip border-orange-400/30 text-orange-200"><AlertTriangle className="h-3 w-3" />{c.he}</Link>)}
          </div>
          {!mastered.length && !needsPractice.length && <p className="mt-2 text-xs text-ink-400">"שליטה" = צפייה בהדגמה + פתרון התרגיל + לפחות 2/3 במבחן.</p>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">פתיחות וסיומים</div>
          <div className="text-sm text-ink-300">סיומים בחידות: {endgameStat.n >= 2 ? `${endgameStat.value}% (${endgameStat.n})` : 'עוד אין נתונים'}</div>
          {Object.keys(s.openings).length ? <ul className="mt-2 space-y-1.5 text-sm">{Object.entries(s.openings).map(([id, p]) => <li key={id} className="flex justify-between"><span className="text-ink-200" dir="ltr">{OPENINGS.find((o) => o.id === id)?.name}</span><span className="text-ink-400">{p.bestAccuracy}%{p.mastered ? ' ✓' : ''}</span></li>)}</ul> : <p className="mt-2 text-sm text-ink-400">עוד לא תרגלתם פתיחות. <Link to="/openings" className="text-jade-300 underline">לפתיחות</Link></p>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="h-display mb-3 text-white">אימונים יומיים</div>
          {sessions.length ? <ul className="space-y-1.5 text-sm">{sessions.map((x) => (
            <li key={x.id} className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2">
              <span className="text-ink-200">יום {x.day} · {new Date(x.startedAt).toLocaleDateString('he-IL')}</span>
              <span className="text-xs text-ink-400">{x.puzzles.filter((p) => p.solved).length}/{x.puzzles.length} חידות · {Math.round(x.seconds / 60)} דק׳ {x.completedAt ? (x.passed === false ? <Badge tone="yellow">חוזרים</Badge> : <Badge tone="green">עבר</Badge>) : <Badge>באמצע</Badge>}</span>
            </li>
          ))}</ul> : <Empty title="עוד לא היה אימון יומי"><Link to="/today" className="text-jade-300 underline">התחילו את האימון הראשון</Link></Empty>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">משחקים אחרונים</div>
          {games.length ? <ul className="space-y-1.5 text-sm">{games.slice(0, 8).map((g) => <li key={g.id} className="flex justify-between"><span className="text-ink-200">נגד {g.bot}</span><span className={g.outcome === 'win' ? 'text-jade-300' : g.outcome === 'loss' ? 'text-red-300' : 'text-ink-300'}>{OUTCOME_HE[g.outcome]}{g.accuracy !== undefined ? ` · דיוק ${g.accuracy}%` : ''}</span></li>)}</ul> : <p className="text-sm text-ink-400">עוד לא שיחקתם. <Link to="/play" className="text-jade-300 underline">שחקו נגד בוט</Link></p>}
          {stats.length > 0 && <p className="mt-3 text-[11px] text-ink-500">נושאים שתורגלו: {stats.length}</p>}
        </Card>
      </div>
    </div>
  );
}

function Achievements() {
  const s = useProgress();
  const list = achievements({
    attempts: s.attempts, games: s.games, streak: streakDays(s.trainingSeconds, s.activity),
    sessions: s.sessions.filter((x) => x.completedAt).length, thinkCount: s.thinkResults.length,
    endgamesDone: Object.values(s.endgames).filter((e) => e.success > 0).length,
    openingsDone: Object.values(s.openings).filter((o) => o.practiced > 0).length,
  });
  const done = list.filter((a) => a.done).length;
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between"><div className="h-display text-white">הישגים</div><span className="text-xs text-ink-400">{done}/{list.length} · מחושבים מהפעילות האמיתית שלכם</span></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {list.map((a) => (
          <div key={a.id} title={a.how} className={clsx('rounded-xl border p-2.5 text-center transition', a.done ? 'border-jade-500/40 bg-jade-500/10' : 'border-ink-700 opacity-60')}>
            <div className={clsx('text-2xl', !a.done && 'grayscale')}>{a.icon}</div>
            <div className="mt-1 text-xs font-semibold text-white">{a.title}</div>
            <div className="text-[10px] leading-tight text-ink-400">{a.how}</div>
            {a.progress && !a.done && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-jade-500" style={{ width: `${(a.progress[0] / a.progress[1]) * 100}%` }} /></div>}
          </div>
        ))}
      </div>
    </Card>
  );
}
