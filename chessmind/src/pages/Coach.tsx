import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Send, Sparkles, GraduationCap, MessageSquare, Settings, Dumbbell, Square } from 'lucide-react';
import { Button, Card, Notice, PageHeader, Tabs, Badge, Spinner } from '../components/ui';
import { Markdown } from '../components/Markdown';
import { streamCoach, useAiStatus, type CoachMessage } from '../lib/api';
import { useProgress, estimateElo, themeStats } from '../store/progress';
import { detectWeaknesses, recommendedLessons, themeLabel, PUZZLE_CATEGORIES } from '../lib/insights';
import { validateFen } from '../lib/chess-utils';
import puzzles from '../data/puzzles.json';

const SUGGESTIONS = [
  'How do I stop hanging pieces in my games?',
  'What should I think about on every move?',
  'Explain the idea of a "bad bishop".',
  'How do I win a king and pawn vs king endgame?',
];

export default function Coach() {
  const ai = useAiStatus();
  const s = useProgress();
  const [mode, setMode] = useState<'teach' | 'explain'>('teach');
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [fen, setFen] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { weaknesses } = detectWeaknesses(s);
  const elo = estimateElo(s);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [messages]);
  useEffect(() => () => ctrl.current?.abort(), []);

  const fenOk = !fen.trim() || validateFen(fen.trim()).ok;
  const send = async (text: string) => {
    if (!text.trim() || loading || !fenOk) return;
    const history: CoachMessage[] = [...messages, { role: 'user', content: text.trim() }];
    setMessages([...history, { role: 'assistant', content: '' }]);
    setInput(''); setError(null); setLoading(true);
    ctrl.current = new AbortController();
    try {
      await streamCoach(history, { mode, elo, level: s.profile.level, weaknesses: weaknesses.map((w) => w.title), fen: fen.trim() || undefined }, (t) =>
        setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'assistant', content: c[c.length - 1].content + t }; return c; }), ctrl.current.signal);
      s.addActivity({ type: 'coach', label: 'Chatted with the AI coach' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { setError((e as Error).message); setMessages(history); }
    } finally { setLoading(false); }
  };

  const ready = ai.status === 'ready';
  return (
    <div>
      <PageHeader eyebrow="AI coach" title="Your personal chess coach" subtitle={`Adapted to your estimated level (~${elo}). In teaching mode the coach guides you with questions instead of handing over answers.`}
        actions={<Tabs value={mode} onChange={setMode} items={[{ value: 'teach', label: <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5" />Teach me</span> }, { value: 'explain', label: <span className="flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" />Explain</span> }]} />} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {ai.status === 'loading' && <Spinner label="Checking the AI service…" />}
          {(ai.status === 'offline' || ai.status === 'unconfigured') && (
            <Notice tone="warn" title="The AI coach needs configuration">
              Conversations are answered by Claude through the ChessMind backend, which {ai.status === 'offline' ? 'is not reachable from this page' : 'has no Anthropic API key set'}. Nothing here is simulated, so chat is disabled until it is set up.
              {' '}The training-set generator and recommendations on the right work without AI. <Link to="/settings" className="inline-flex items-center gap-1 underline"><Settings className="h-3 w-3" />Setup instructions</Link>
            </Notice>
          )}
          <Card className="flex min-h-[420px] flex-col !p-0">
            <div className="flex-1 space-y-4 overflow-y-auto p-4" style={{ maxHeight: 520 }}>
              {!messages.length && (
                <div className="py-6 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-jade-400" />
                  <p className="mt-2 text-sm text-ink-300">Ask about a position, a concept or your games.</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((q) => <button key={q} disabled={!ready} onClick={() => send(q)} className="chip disabled:opacity-50">{q}</button>)}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={clsx('max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed', m.role === 'user' ? 'bg-jade-500 text-ink-950' : 'bg-ink-850 text-ink-100')}>
                    {m.role === 'assistant' ? (m.content ? <Markdown text={m.content} /> : <Spinner />) : m.content}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            {error && <div className="px-4"><Notice tone="error">{error}</Notice></div>}
            <form className="space-y-2 border-t border-ink-700 p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
              <input id="coach-fen" className="input font-mono text-xs" placeholder="Optional: paste a FEN for the coach to discuss" value={fen} onChange={(e) => setFen(e.target.value)} />
              {!fenOk && <div className="text-xs text-red-300">That FEN is not a legal position.</div>}
              <div className="flex gap-2">
                <textarea id="coach-input" rows={2} className="input flex-1 resize-none" placeholder={ready ? (mode === 'teach' ? 'Ask a question — the coach will guide you to the answer…' : 'Ask for an explanation…') : 'Chat is disabled until the AI backend is configured'}
                  value={input} disabled={!ready} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} />
                {loading ? <Button type="button" variant="secondary" onClick={() => ctrl.current?.abort()} aria-label="Stop"><Square className="h-4 w-4" /></Button>
                  : <Button type="submit" disabled={!ready || !input.trim() || !fenOk} aria-label="Send"><Send className="h-4 w-4" /></Button>}
              </div>
            </form>
          </Card>
        </div>
        <div className="space-y-4">
          <TrainingSet />
          <Card>
            <div className="h-display mb-2 text-white">Recommended lessons</div>
            <div className="space-y-1.5">{recommendedLessons(s, 3).map((l) => <Link key={l.id} to={`/academy/${l.id}`} className="block rounded-xl bg-ink-850 p-3 text-sm text-ink-100 hover:bg-ink-800">{l.title}<div className="text-xs text-ink-400">{l.category} · {l.level}</div></Link>)}</div>
            <p className="mt-2 text-[11px] text-ink-400">Based on your training data, not AI guesswork.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Builds a practice set from the engine-verified puzzle bank, weighted toward the user's weakest themes. */
function TrainingSet() {
  const s = useProgress();
  const [set, setSet] = useState<typeof puzzles | null>(null);
  const build = () => {
    const stats = themeStats(s.attempts);
    const score = (t: string) => { const st = stats.find((x) => x.theme === t); return st ? st.accuracy : 50; };
    const themes = [...PUZZLE_CATEGORIES].sort((a, b) => score(a) - score(b)).slice(0, 3);
    const target = s.puzzleRating;
    const picks = themes.flatMap((t) => puzzles.filter((p) => p.themes.includes(t)).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 2));
    setSet([...new Map(picks.map((p) => [p.id, p])).values()]);
  };
  return (
    <Card>
      <div className="h-display flex items-center gap-2 text-white"><Dumbbell className="h-4 w-4 text-jade-400" />Generate a training set</div>
      <p className="mt-1 text-xs text-ink-300">Picks verified puzzles from your weakest themes near your rating ({s.puzzleRating}).</p>
      <Button size="sm" className="mt-3" onClick={build}>{set ? 'Regenerate' : 'Generate'}</Button>
      {set && (
        <ul className="mt-3 space-y-1.5">
          {set.map((p) => <li key={p.id}><Link to={`/puzzles?theme=${p.themes.find((t) => PUZZLE_CATEGORIES.includes(t)) ?? p.themes[0]}`} className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"><span>{p.title}</span><Badge>{themeLabel(p.themes[0])} · {p.rating}</Badge></Link></li>)}
        </ul>
      )}
    </Card>
  );
}
