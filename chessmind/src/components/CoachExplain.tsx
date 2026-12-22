import { useRef, useState } from 'react';
import { Sparkles, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Notice } from './ui';
import { streamCoach, useAiStatus } from '../lib/api';
import { useProgress, estimateElo } from '../store/progress';
import { Markdown } from './Markdown';

/** "Ask the AI coach" panel. Sends the FEN plus the real Stockfish data shown on screen. */
export function CoachExplain({ fen, engine, question, label = 'Explain with AI coach' }: { fen: string; engine: string; question: string; label?: string }) {
  const ai = useAiStatus();
  const s = useProgress();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  if (ai.status === 'loading') return null;
  if (ai.status !== 'ready') {
    return (
      <Notice tone="warn" title="AI explanations need configuration">
        The engine analysis above is real Stockfish output. Natural-language coaching requires the backend with an Anthropic API key. <Link to="/settings" className="inline-flex items-center gap-1 underline"><Settings className="h-3 w-3" />Setup instructions</Link>
      </Notice>
    );
  }
  const run = async () => {
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setText(''); setError(null); setLoading(true);
    try {
      await streamCoach([{ role: 'user', content: question }], { mode: 'explain', elo: estimateElo(s), level: s.profile.level, fen, engine }, (t) => setText((x) => x + t), ctrl.current.signal);
      useProgress.getState().addActivity({ type: 'coach', label: 'Asked the coach about a position' });
    } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message); }
    finally { setLoading(false); }
  };
  return (
    <div className="space-y-3">
      <Button variant="secondary" icon={<Sparkles className="h-4 w-4 text-jade-300" />} loading={loading} onClick={run}>{label}</Button>
      {error && <Notice tone="error">{error}</Notice>}
      {text && <div className="rounded-xl border border-ink-700 bg-ink-850 p-4 text-sm leading-relaxed text-ink-100"><Markdown text={text} /></div>}
    </div>
  );
}
