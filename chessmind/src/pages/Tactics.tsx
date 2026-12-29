import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Play, RotateCcw } from 'lucide-react';
import puzzlesData from '../data/puzzles.json';
import { TACTICS, GROUP_HE, type TacticInfo } from '../data/tactics';
import { Board } from '../components/Board';
import { Button, Badge } from '../components/ui';
import { useProgress, themeStats } from '../store/progress';
import type { PuzzleDef } from '../data/puzzles';
import { PUZZLES_HE } from '../data/puzzles-he';
import { CONCEPTS } from '../data/concepts';

const PUZZLES = puzzlesData as PuzzleDef[];
const GROUPS: TacticInfo['group'][] = ['mate', 'tactic', 'defence', 'endgame'];

/** Encyclopedia of every tactic type, in Hebrew, each with a verified example from the puzzle bank. */
export default function Tactics() {
  const { hash } = useLocation();
  const [group, setGroup] = useState<TacticInfo['group'] | 'all'>('all');
  const attempts = useProgress((s) => s.attempts);
  const stats = useMemo(() => themeStats(attempts), [attempts]);
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById('t-' + hash.slice(1));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  }, [hash]);
  const list = TACTICS.filter((t) => group === 'all' || t.group === group);

  return (
    <div dir="rtl" lang="he">
      <div className="mb-6 animate-fade-up">
        <div className="label mb-2 text-jade-400">מדריך טקטיקות</div>
        <h1 className="h-display text-2xl text-white sm:text-3xl">{TACTICS.length} סוגי טקטיקות — הסבר ודוגמה לכל אחד</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-300">מה זה, איך מזהים את זה בעמדה, וטיפ מעשי. כל דוגמה היא חידה אמיתית מהמאגר שנבדקה עם Stockfish — לחצו ▶ כדי לראות את הפתרון על הלוח.</p>
      </div>
      <div className="sticky top-0 z-10 -mx-1 mb-5 flex gap-1.5 overflow-x-auto bg-ink-950/90 px-1 py-2 backdrop-blur">
        {(['all', ...GROUPS] as const).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={clsx('chip shrink-0', group === g && '!border-jade-500/70 !bg-jade-500/15 !text-white')}>
            {g === 'all' ? `הכול (${TACTICS.length})` : `${GROUP_HE[g]} (${TACTICS.filter((t) => t.group === g).length})`}
          </button>
        ))}
      </div>
      <div className="mb-6 hidden flex-wrap gap-1.5 sm:flex">
        {list.map((t) => <a key={t.id} href={`#/tactics#${t.id}`} className="rounded-lg bg-ink-850 px-2 py-1 text-xs text-ink-200 hover:bg-ink-800 hover:text-white">{t.he}</a>)}
      </div>
      <div className="space-y-5">
        {list.map((t, i) => <TacticSection key={t.id} t={t} n={TACTICS.indexOf(t) + 1} acc={stats.find((s) => s.theme === t.id)} delay={i} />)}
      </div>
    </div>
  );
}

function TacticSection({ t, n, acc, delay }: { t: TacticInfo; n: number; acc?: { accuracy: number; attempts: number }; delay: number }) {
  const examples = PUZZLES.filter((p) => p.themes.includes(t.id));
  const [exIdx, setExIdx] = useState(0);
  const ex = examples[exIdx];
  const count = examples.length;
  return (
    <section id={`t-${t.id}`} className="card scroll-mt-16 overflow-hidden pop-in" style={{ animationDelay: `${Math.min(delay, 6) * 40}ms` }}>
      <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-jade-500/15 font-display text-sm font-bold text-jade-300">{n}</span>
            <h2 className="font-display text-xl font-semibold text-white">{t.he}</h2>
            <span className="text-sm text-ink-400" dir="ltr">{t.en}</span>
            <Badge>{GROUP_HE[t.group]}</Badge>
            {acc && <Badge tone={acc.accuracy >= 60 ? 'green' : 'yellow'}>הדיוק שלך: {acc.accuracy}%</Badge>}
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-100">{t.what}</p>
          <div className="mt-3 space-y-2 text-sm">
            <div className="rounded-xl bg-ink-850 p-3 text-ink-200"><b className="text-jade-300">איך מזהים: </b>{t.spot}</div>
            <div className="rounded-xl bg-ink-850 p-3 text-ink-200"><b className="text-yellow-300">טיפ: </b>{t.tip}</div>
          </div>
          {ex && (
            <div className="mt-3 rounded-xl border border-ink-700 p-3 text-sm text-ink-200">
              <div className="flex items-center justify-between gap-2">
                <b className="text-white">דוגמה: {PUZZLES_HE[ex.id]?.title ?? ex.title}</b>
                {count > 1 && <div className="flex gap-1" dir="ltr">{examples.map((e, k) => <button key={e.id} onClick={() => setExIdx(k)} aria-label={`Example ${k + 1}`} className={clsx('h-2.5 w-2.5 rounded-full transition', k === exIdx ? 'bg-jade-400' : 'bg-ink-600 hover:bg-ink-500')} />)}</div>}
              </div>
              <p className="mt-1 text-ink-300">{PUZZLES_HE[ex.id]?.explanation ?? ex.explanation}</p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {count > 0 && <Button to={`/puzzles?theme=${t.id}`}>תרגול: {count} חידות</Button>}
            {CONCEPTS.find((c) => c.theme === t.id) && <Button variant="secondary" to={`/concepts/${CONCEPTS.find((c) => c.theme === t.id)!.id}`}>▶ שיעור מונפש</Button>}
          </div>
        </div>
        {ex ? <ExampleBoard key={ex.id} p={ex} /> : <div className="grid place-items-center rounded-xl bg-ink-850 p-6 text-sm text-ink-400">אין עדיין דוגמה</div>}
      </div>
    </section>
  );
}

/** Shows a puzzle's start position and animates its verified solution with arrows. */
export function ExampleBoard({ p }: { p: PuzzleDef }) {
  const [fen, setFen] = useState(p.fen);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const orientation = p.fen.split(' ')[1] === 'w' ? 'white' : 'black';
  const play = async () => {
    setPlaying(true);
    const c = new Chess(p.fen);
    setFen(p.fen); setLast(null); setStep(0);
    for (let i = 0; i < p.solution.length; i++) {
      await new Promise((r) => setTimeout(r, i === 0 ? 350 : 800));
      const u = p.solution[i];
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      setFen(c.fen()); setLast([m.from, m.to]); setStep(i + 1);
    }
    setPlaying(false);
  };
  const reset = () => { setFen(p.fen); setLast(null); setStep(0); };
  return (
    <div>
      <Board fen={fen} orientation={orientation} lastMove={last} fit={false} id={'ex-' + p.id}
        badge={step === p.solution.length && last ? { square: last[1], kind: 'correct' } : null} />
      <div className="mt-2 flex items-center justify-between gap-2" dir="rtl">
        <span className="text-xs text-ink-400">{orientation === 'white' ? 'לבן' : 'שחור'} משחק{p.mateIn ? ` · מט ב־${p.mateIn}` : ''}</span>
        <div className="flex gap-1.5">
          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} disabled={playing || step === 0} onClick={reset}>איפוס</Button>
          <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} loading={playing} onClick={play}>הראה פתרון</Button>
        </div>
      </div>
      {step === 0 && !playing && <p className="mt-1 text-[11px] text-ink-500" dir="rtl">נסו למצוא את המהלך הראשון בעצמכם — רמז: {p.hint}</p>}
    </div>
  );
}
