import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Camera, FileText, ListOrdered, Hash, Grid3x3, Upload, Settings } from 'lucide-react';
import { Button, Card, Notice, PageHeader, Tabs, Spinner } from '../components/ui';
import { BoardEditor } from '../components/BoardEditor';
import { PositionAnalysis } from '../components/PositionAnalysis';
import { GameReviewView } from '../components/GameReview';
import { recognizeBoard, useAiStatus, type VisionResult } from '../lib/api';
import { parseMovesInput, START_FEN, validateFen } from '../lib/chess-utils';
import { useProgress } from '../store/progress';

type Tab = 'image' | 'pgn' | 'moves' | 'fen' | 'board';
type View = { kind: 'input' } | { kind: 'position'; fen: string } | { kind: 'game'; moves: string[]; startFen?: string };

const SAMPLE_PGN = `[Event "Opera Game"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

export default function Analysis() {
  const [tab, setTab] = useState<Tab>('pgn');
  const [view, setView] = useState<View>({ kind: 'input' });
  const reset = () => setView({ kind: 'input' });

  return (
    <div>
      <PageHeader eyebrow="AI game analysis" title="Analyse a game or position"
        subtitle="Upload a board photo, paste a PGN or moves, or set up a position. Stockfish 18 evaluates everything in your browser."
        actions={view.kind !== 'input' ? <Button variant="secondary" onClick={reset}>New analysis</Button> : undefined} />
      {view.kind === 'input' && (
        <div className="space-y-5">
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'image', label: <span className="flex items-center gap-1.5"><Camera className="h-3.5 w-3.5" />Photo / screenshot</span> },
            { value: 'pgn', label: <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />PGN</span> },
            { value: 'moves', label: <span className="flex items-center gap-1.5"><ListOrdered className="h-3.5 w-3.5" />Moves</span> },
            { value: 'fen', label: <span className="flex items-center gap-1.5"><Hash className="h-3.5 w-3.5" />FEN</span> },
            { value: 'board', label: <span className="flex items-center gap-1.5"><Grid3x3 className="h-3.5 w-3.5" />Set up board</span> },
          ]} />
          {tab === 'image' && <ImageInput onConfirm={(fen) => setView({ kind: 'position', fen })} />}
          {tab === 'pgn' && <PgnInput onGame={(moves, startFen) => setView({ kind: 'game', moves, startFen })} />}
          {tab === 'moves' && <MovesInput onGame={(moves) => setView({ kind: 'game', moves })} />}
          {tab === 'fen' && <FenInput onFen={(fen) => setView({ kind: 'position', fen })} />}
          {tab === 'board' && <Card><BoardEditor onConfirm={(fen) => setView({ kind: 'position', fen })} /></Card>}
        </div>
      )}
      {view.kind === 'position' && <PositionAnalysis fen={view.fen} onReset={reset} />}
      {view.kind === 'game' && (
        <GameReviewView sanMoves={view.moves} startFen={view.startFen}
          onReviewed={(r) => {
            const st = useProgress.getState();
            st.recordAnalysis(r.counts.w.blunder + r.counts.b.blunder, r.counts.w.mistake + r.counts.b.mistake);
            st.addActivity({ type: 'analysis', label: `Reviewed a ${view.moves.length}-ply game` });
          }} />
      )}
    </div>
  );
}

function PgnInput({ onGame }: { onGame: (moves: string[], startFen?: string) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    setError(null);
    const c = new Chess();
    try { c.loadPgn(text.trim()); } catch (e) { setError('Could not read this PGN: ' + (e as Error).message); return; }
    const moves = c.history();
    if (!moves.length) { setError('The PGN contains no moves.'); return; }
    const setup = c.header().FEN;
    onGame(moves, setup ?? undefined);
  };
  return (
    <Card className="space-y-3">
      <textarea id="pgn-input" className="input min-h-[200px] font-mono text-xs" placeholder={'[Event "..."]\n1. e4 e5 2. Nf3 ...'} value={text} onChange={(e) => setText(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={submit} disabled={!text.trim()}>Review game</Button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-ink-700 px-4 text-sm font-medium text-ink-100 transition hover:bg-ink-600">
          העלאת קובץ PGN
          <input type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            if (f.size > 2_000_000) { setError('הקובץ גדול מדי (מעל 2MB).'); return; }
            const t = await f.text();
            // A file can hold many games: keep the first one.
            const first = t.split(/\n\s*\n(?=\[Event )/)[0];
            setText(first.trim()); setError(null);
          }} />
        </label>
        <Button variant="ghost" onClick={() => setText(SAMPLE_PGN)}>Load sample (Morphy's Opera Game)</Button>
      </div>
    </Card>
  );
}

function MovesInput({ onGame }: { onGame: (moves: string[]) => void }) {
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseMovesInput(text) : null;
  return (
    <Card className="space-y-3">
      <textarea id="moves-input" className="input min-h-[120px] font-mono text-sm" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 — or e2e4 e7e5 g1f3" value={text} onChange={(e) => setText(e.target.value)} />
      {parsed?.error && <Notice tone="error">{parsed.error}</Notice>}
      {parsed && !parsed.error && <div className="text-xs text-ink-300">{parsed.moves.length} legal moves recognised.</div>}
      <Button onClick={() => parsed && !parsed.error && onGame(parsed.moves)} disabled={!parsed || !!parsed.error || !parsed.moves.length}>Review moves</Button>
    </Card>
  );
}

function FenInput({ onFen }: { onFen: (fen: string) => void }) {
  const [text, setText] = useState('');
  const check = text.trim() ? validateFen(text.trim()) : null;
  return (
    <Card className="space-y-3">
      <input id="fen-input" className="input font-mono text-sm" placeholder={START_FEN} value={text} onChange={(e) => setText(e.target.value)} />
      {check && !check.ok && <Notice tone="error">{check.errors.join(' ')}</Notice>}
      {check?.warnings.map((w) => <div key={w} className="text-xs text-yellow-300">{w}</div>)}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onFen(text.trim())} disabled={!check?.ok}>Analyse position</Button>
        <Button variant="ghost" onClick={() => setText('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')}>Load example</Button>
      </div>
    </Card>
  );
}

function ImageInput({ onConfirm }: { onConfirm: (fen: string) => void }) {
  const ai = useAiStatus();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setError('Please choose an image file (PNG, JPG or WebP).'); return; }
    setFile(f); setResult(null); setError(null);
    setPreview(URL.createObjectURL(f));
  };
  const run = async () => {
    if (!file) return;
    setLoading(true); setError(null);
    try {
      const r = await recognizeBoard(file);
      setResult(r);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  };

  const notReady = ai.status === 'offline' || ai.status === 'unconfigured';
  return (
    <div className="space-y-4">
      {notReady && (
        <Notice tone="warn" title="Board recognition needs configuration">
          Reading a board from a photo uses a vision model through the ChessMind backend, which {ai.status === 'offline' ? 'is not reachable from this page' : 'has no Anthropic API key set'}. No recognition is simulated.
          {' '}You can still set the position up by hand in the <b>Set up board</b> tab. <Link to="/settings" className="inline-flex items-center gap-1 underline"><Settings className="h-3 w-3" />How to configure</Link>
        </Notice>
      )}
      {!result && (
        <Card>
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            className="grid place-items-center rounded-2xl border-2 border-dashed border-ink-600 p-8 text-center">
            {preview ? <img src={preview} alt="Selected board" className="max-h-72 rounded-xl" /> : <Upload className="h-8 w-8 text-ink-400" />}
            <p className="mt-3 text-sm text-ink-300">Drop a photo or screenshot of a chessboard here, or</p>
            <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            <Button variant="secondary" className="mt-2" onClick={() => inputRef.current?.click()}>Choose image</Button>
          </div>
          {error && <Notice tone="error" className="mt-3">{error}</Notice>}
          <div className="mt-4 flex items-center gap-3">
            <Button onClick={run} disabled={!file || notReady || ai.status === 'loading'} loading={loading}>Recognise position</Button>
            {loading && <Spinner label="The vision model is reading the board…" />}
          </div>
          <p className="mt-3 text-xs text-ink-400">After recognition you'll review the board in an editor — squares the model was unsure about are outlined — before any engine analysis runs.</p>
        </Card>
      )}
      {result && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start gap-4">
            {preview && <img src={preview} alt="Your board" className="h-32 rounded-lg" />}
            <div className="text-sm text-ink-200">
              <div className="h-display text-white">Check the recognised position</div>
              <p className="mt-1">Model confidence: <b>{Math.round(result.confidence * 100)}%</b>{result.notes ? ` — ${result.notes}` : ''}</p>
              {result.orientation === 'unknown' && <p className="mt-1 text-yellow-300">Board orientation was unclear; make sure White's pieces start at the bottom in the editor.</p>}
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setResult(null)}>Try another image</Button>
            </div>
          </div>
          <BoardEditor initialPlacement={result.placement} initialTurn={result.sideToMove} uncertain={result.uncertainSquares} onConfirm={onConfirm} confirmLabel="Confirm & analyse" />
        </Card>
      )}
    </div>
  );
}
