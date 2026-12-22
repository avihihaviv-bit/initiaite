import { useState } from 'react';
import clsx from 'clsx';
import { useProgress, type Level } from '../store/progress';
import { Button } from './ui';

const LEVELS: { value: Level; title: string; desc: string; elo: string }[] = [
  { value: 'beginner', title: 'Beginner', desc: 'I know how the pieces move.', elo: '< 1000' },
  { value: 'intermediate', title: 'Intermediate', desc: 'I know basic tactics and openings.', elo: '1000–1600' },
  { value: 'advanced', title: 'Advanced', desc: 'I play in clubs or online regularly.', elo: '1600+' },
];

export function Onboarding() {
  const setProfile = useProgress((s) => s.setProfile);
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>('beginner');
  const [goal, setGoal] = useState(20);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <div className="card my-auto w-full max-w-lg p-5 sm:p-8 animate-fade-up">
        <div className="label text-jade-400">Welcome to ChessMind AI</div>
        <h2 id="onb-title" className="h-display mt-2 text-2xl text-white">Let’s set up your training</h2>
        <p className="mt-1 text-sm text-ink-300">Your starting level calibrates puzzles, lessons and your learning path. Progress is saved on this device.</p>
        <label className="mt-6 block text-sm font-medium text-ink-200">Your name
          <input className="input mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alex" maxLength={40} />
        </label>
        <div className="mt-5 text-sm font-medium text-ink-200">Your level</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {LEVELS.map((l) => (
            <button key={l.value} onClick={() => setLevel(l.value)} className={clsx('rounded-xl border p-3 text-left transition', level === l.value ? 'border-jade-500/60 bg-jade-500/10' : 'border-ink-600 bg-ink-850 hover:border-ink-500')}>
              <div className="text-sm font-semibold text-white">{l.title}</div>
              <div className="mt-0.5 text-xs text-ink-300">{l.desc}</div>
              <div className="mt-1 text-[11px] text-jade-300">{l.elo}</div>
            </button>
          ))}
        </div>
        <div className="mt-5 text-sm font-medium text-ink-200">Daily goal</div>
        <div className="mt-2 flex gap-2">
          {[10, 20, 30, 45].map((m) => (
            <button key={m} onClick={() => setGoal(m)} className={clsx('flex-1 rounded-xl border py-2 text-sm', goal === m ? 'border-jade-500/60 bg-jade-500/10 text-white' : 'border-ink-600 text-ink-300 hover:border-ink-500')}>{m} min</button>
          ))}
        </div>
        <Button className="mt-7 w-full" size="lg" onClick={() => setProfile({ name: name.trim() || 'Player', level, dailyGoalMinutes: goal, onboarded: true })}>Start training</Button>
      </div>
    </div>
  );
}
