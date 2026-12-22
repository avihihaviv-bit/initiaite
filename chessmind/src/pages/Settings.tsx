import { useState } from 'react';
import clsx from 'clsx';
import { RefreshCw } from 'lucide-react';
import { PageHeader, Card, Button, Notice, Badge } from '../components/ui';
import { useProgress, type Level } from '../store/progress';
import { BOARD_THEMES, PIECE_SETS, type PieceSet } from '../components/Board';
import { useAiStatus } from '../lib/api';

export default function Settings() {
  const s = useProgress();
  const ai = useAiStatus();
  const [confirmReset, setConfirmReset] = useState(false);
  const [name, setName] = useState(s.profile.name);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Settings" title="Settings & setup" />
      <Card className="space-y-4">
        <div className="h-display text-white">Profile</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); s.setProfile({ name: name.trim() }); }}>
          <input id="profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={40} />
          <Button type="submit" variant="secondary" disabled={name.trim() === s.profile.name}>Save</Button>
        </form>
        <div>
          <div className="label mb-2">Level (adapts lesson explanations)</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['beginner', 'intermediate', 'advanced'] as Level[]).map((l) => <button key={l} onClick={() => s.setProfile({ level: l })} className={clsx('rounded-lg border py-2 text-sm capitalize', s.profile.level === l ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{l}</button>)}
          </div>
        </div>
        <div>
          <div className="label mb-2">Daily goal</div>
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 20, 30, 60].map((m) => <button key={m} onClick={() => s.setProfile({ dailyGoalMinutes: m })} className={clsx('rounded-lg border py-2 text-sm', s.profile.dailyGoalMinutes === m ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{m} min</button>)}
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="h-display text-white">Board</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(BOARD_THEMES) as (keyof typeof BOARD_THEMES)[]).map((t) => (
            <button key={t} onClick={() => s.setProfile({ boardTheme: t })} className={clsx('rounded-xl border p-2 text-sm capitalize', s.profile.boardTheme === t ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-600 text-ink-300')}>
              <div className="mb-1.5 grid grid-cols-4 overflow-hidden rounded-md">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-square" style={{ background: (i + Math.floor(i / 4)) % 2 ? BOARD_THEMES[t].dark : BOARD_THEMES[t].light }} />)}</div>{t}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm text-ink-200"><input id="show-coords" type="checkbox" className="h-4 w-4 accent-jade-500" checked={s.profile.showCoordinates} onChange={(e) => s.setProfile({ showCoordinates: e.target.checked })} />Show board coordinates</label>
          <div className="mt-4"><div className="mb-2 text-sm text-ink-300">Piece style</div><div className="grid grid-cols-3 gap-2">
            {(Object.keys(PIECE_SETS) as PieceSet[]).map((ps) => (
              <button key={ps} onClick={() => s.setProfile({ pieceSet: ps })} className={clsx('rounded-xl border p-2 text-sm', (s.profile.pieceSet ?? 'staunty') === ps ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-600 text-ink-300')}>
                <div className="mb-1 flex justify-center gap-0.5 rounded-md bg-[#ebecd0] p-1">{ps === 'classic' ? <span className="text-2xl leading-none text-ink-950">♞♛</span> : ['wN', 'bQ'].map((c) => <img key={c} src={`pieces/${ps}/${c}.svg`} alt="" className="h-7 w-7" />)}</div>{PIECE_SETS[ps]}
              </button>
            ))}
          </div></div>
          <label htmlFor="sound-on" className="mt-2 flex items-center gap-3 text-sm text-ink-200"><input id="sound-on" type="checkbox" className="h-4 w-4 accent-jade-500" checked={s.profile.sound !== false} onChange={(e) => s.setProfile({ sound: e.target.checked })} />Move sounds</label>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-display text-white">AI features</div>
          <div className="flex items-center gap-2">
            <Badge tone={ai.status === 'ready' ? 'green' : ai.status === 'loading' ? 'neutral' : 'yellow'}>{ai.status === 'ready' ? `Connected · ${ai.model}` : ai.status === 'loading' ? 'Checking…' : ai.status === 'unconfigured' ? 'API key missing' : 'Backend not reachable'}</Badge>
            <Button size="sm" variant="ghost" onClick={() => ai.refresh()} aria-label="Re-check"><RefreshCw className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
        <p className="text-sm text-ink-300">Engine analysis, puzzles, lessons, openings, bots and progress run entirely in your browser. Two features need the backend: <b>board recognition from photos</b> and the <b>AI coach</b>. The API key stays on the server and is never sent to the browser.</p>
        {ai.status !== 'ready' && (
          <div className="space-y-2 rounded-xl bg-ink-850 p-4 text-sm text-ink-200">
            <div className="font-semibold text-white">To enable AI features</div>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Get the project and install: <code className="rounded bg-ink-700 px-1">cd chessmind && npm install</code></li>
              <li>Create an API key at console.anthropic.com and put it in <code className="rounded bg-ink-700 px-1">chessmind/.env</code>: <code className="rounded bg-ink-700 px-1">ANTHROPIC_API_KEY=sk-ant-…</code></li>
              <li>Run <code className="rounded bg-ink-700 px-1">npm run dev</code> and open http://localhost:5173 (the backend runs on port 8787).</li>
              <li>For production: <code className="rounded bg-ink-700 px-1">npm run build && npm start</code> serves the app and the API together.</li>
            </ol>
            <p className="text-xs text-ink-400">Optional: ANTHROPIC_MODEL to choose a different Claude model.</p>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="h-display text-white">Data</div>
        <p className="text-sm text-ink-300">Your progress is saved in this browser's local storage. It isn't uploaded anywhere.</p>
        {confirmReset ? (
          <Notice tone="error" title="Reset all progress?">This deletes your rating, puzzle history, lessons, games and settings.
            <div className="mt-2 flex gap-2"><Button size="sm" variant="danger" onClick={() => { s.resetAll(); setConfirmReset(false); setName(''); }}>Yes, reset everything</Button><Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button></div>
          </Notice>
        ) : <Button variant="danger" onClick={() => setConfirmReset(true)}>Reset progress</Button>}
      </Card>
    </div>
  );
}
