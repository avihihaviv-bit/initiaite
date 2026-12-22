import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { ArrowLeft, Lightbulb, RotateCcw, Swords, AlertTriangle, Map } from 'lucide-react';
import { openingById, type Opening, type OpeningLine } from '../data/openings';
import { Board } from '../components/Board';
import { MovePlayer } from '../components/MovePlayer';
import { Button, Card, Badge, Notice, PageHeader, Tabs, Progress } from '../components/ui';
import { useProgress } from '../store/progress';

type Tab = 'learn' | 'variations' | 'traps' | 'practice';

export default function OpeningDetail() {
  const { id } = useParams();
  const o = openingById(id ?? '');
  const [tab, setTab] = useState<Tab>('learn');
  if (!o) return <Notice tone="error" title="Opening not found"><Link to="/openings" className="underline">Back to openings</Link></Notice>;
  const orientation = o.side === 'w' ? 'white' : 'black';
  return (
    <div>
      <Link to="/openings" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-300 hover:text-white"><ArrowLeft className="h-4 w-4" />All openings</Link>
      <PageHeader eyebrow={`${o.eco} · ${o.family}`} title={o.name} subtitle={o.summary} actions={<Badge tone="green">Practise as {o.side === 'w' ? 'White' : 'Black'}</Badge>} />
      <Tabs className="mb-5" value={tab} onChange={setTab} items={[{ value: 'learn', label: 'Main line' }, { value: 'variations', label: `Variations (${o.variations.length})` }, { value: 'traps', label: `Traps (${o.traps.length})` }, { value: 'practice', label: 'Practice' }]} />
      {tab === 'learn' && (
        <div className="space-y-5">
          <Card><MovePlayer moves={o.main.moves} notes={o.main.notes} orientation={orientation} id="op-main" /></Card>
          <div className="grid gap-4 md:grid-cols-3">
            <InfoList icon={<Lightbulb className="h-4 w-4" />} title="Key ideas" items={o.ideas} />
            <InfoList icon={<Map className="h-4 w-4" />} title="Typical plans" items={o.plans} />
            <InfoList icon={<AlertTriangle className="h-4 w-4" />} title="Common mistakes" items={o.mistakes} tone="warn" />
          </div>
        </div>
      )}
      {tab === 'variations' && <LineList lines={o.variations} orientation={orientation} />}
      {tab === 'traps' && <LineList lines={o.traps} orientation={orientation} />}
      {tab === 'practice' && <Practice o={o} />}
    </div>
  );
}

function InfoList({ icon, title, items, tone }: { icon: React.ReactNode; title: string; items: string[]; tone?: 'warn' }) {
  return (
    <Card>
      <div className={clsx('h-display mb-3 flex items-center gap-2', tone ? 'text-yellow-200' : 'text-white')}><span className={tone ? 'text-yellow-400' : 'text-jade-400'}>{icon}</span>{title}</div>
      <ul className="space-y-2 text-sm text-ink-200">{items.map((t) => <li key={t} className="flex gap-2"><span className={tone ? 'text-yellow-400' : 'text-jade-400'}>•</span><span>{t}</span></li>)}</ul>
    </Card>
  );
}

function LineList({ lines, orientation }: { lines: OpeningLine[]; orientation: 'white' | 'black' }) {
  const [sel, setSel] = useState(0);
  const line = lines[sel];
  if (!line) return <Notice>No lines recorded.</Notice>;
  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="space-y-1.5">
        {lines.map((l, i) => (
          <button key={l.name} onClick={() => setSel(i)} className={clsx('w-full rounded-xl border p-3 text-left text-sm transition', sel === i ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-700 text-ink-200 hover:border-ink-500')}>{l.name}</button>
        ))}
      </div>
      <Card>
        <div className="h-display text-lg text-white">{line.name}</div>
        <p className="mb-4 mt-1 text-sm text-ink-300">{line.idea}</p>
        <MovePlayer key={line.name} moves={line.moves} orientation={orientation} id="op-line" />
      </Card>
    </div>
  );
}

/** Practice: the student plays their side of the main line; the app plays the other side. */
function Practice({ o }: { o: Opening }) {
  const moves = o.main.moves;
  const userColor = o.side;
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const userPlies = moves.filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === userColor).length;

  const fen = useMemo(() => {
    const c = new Chess();
    for (const m of moves.slice(0, ply)) c.move(m);
    return c.fen();
  }, [ply, moves]);

  // Auto-play the opponent's moves.
  const autoAdvance = (p: number) => {
    let next = p;
    const c = new Chess();
    for (const m of moves.slice(0, next)) c.move(m);
    while (next < moves.length && c.turn() !== userColor) {
      const mv = c.move(moves[next]);
      setLastMove([mv.from, mv.to]);
      next++;
    }
    return next;
  };

  const startIfBlack = () => setPly(autoAdvance(0));
  const [started, setStarted] = useState(false);

  const finish = (m: number, h: number) => {
    const acc = Math.max(0, Math.round(((userPlies - m - 0.5 * h) / userPlies) * 100));
    setDone(acc);
    useProgress.getState().recordOpening(o.id, acc, o.name);
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen);
    let mv;
    try { mv = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    if (mv.san !== moves[ply]) {
      setMistakes((x) => x + 1);
      setWrong(`${mv.san} is legal, but the main line continues differently. Try again.`);
      return false;
    }
    setWrong(null); setHint(false); setLastMove([from, to]);
    const next = autoAdvance(ply + 1);
    setPly(next);
    if (next >= moves.length) finish(mistakes, hintsUsed);
    return true;
  };

  const reset = () => { setPly(0); setMistakes(0); setWrong(null); setHint(false); setHintsUsed(0); setDone(null); setLastMove(null); setStarted(false); };
  const expected = moves[ply];
  const hintArrow = useMemo(() => {
    if (!hint || !expected) return [];
    const c = new Chess(fen);
    const m = c.move(expected);
    return [[m.from, m.to, 'rgba(250,204,21,0.8)'] as [string, string, string]];
  }, [hint, expected, fen]);
  const note = ply > 0 ? o.main.notes[ply - 1] ?? o.main.notes[ply - 2] : undefined;

  if (!started) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <Swords className="mx-auto h-8 w-8 text-jade-400" />
        <div className="h-display mt-3 text-xl text-white">Play the {o.name} from memory</div>
        <p className="mt-2 text-sm text-ink-300">You play {userColor === 'w' ? 'White' : 'Black'} for {moves.length} plies of the main line ({userPlies} of your own moves). The trainer plays the other side. Wrong moves and hints lower your score.</p>
        <Button className="mt-4" onClick={() => { setStarted(true); if (userColor === 'b') startIfBlack(); }}>Start practice</Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Board fen={fen} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={done === null} lastMove={lastMove} arrows={hintArrow} id="op-practice" />
      <div className="space-y-4">
        <Card>
          <div className="flex items-center justify-between text-sm"><span className="text-ink-200">Progress</span><span className="tabular-nums text-ink-300">{Math.min(ply, moves.length)}/{moves.length}</span></div>
          <Progress className="mt-2" value={(ply / moves.length) * 100} />
          <div className="mt-3 flex gap-4 text-xs text-ink-300"><span>Wrong moves: <b className="text-white">{mistakes}</b></span><span>Hints: <b className="text-white">{hintsUsed}</b></span></div>
        </Card>
        {done === null && <Notice tone="info" title="Find the next move">{userColor === 'w' ? 'White' : 'Black'} to play move {Math.floor(ply / 2) + 1} of the main line.</Notice>}
        {wrong && <Notice tone="warn">{wrong}</Notice>}
        {note && done === null && <div className="rounded-xl bg-ink-850 p-3 text-sm text-ink-200">{note}</div>}
        {done === null && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Lightbulb className="h-4 w-4" />} disabled={hint} onClick={() => { setHint(true); setHintsUsed((h) => h + 1); }}>Hint</Button>
            <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>Restart</Button>
          </div>
        )}
        {done !== null && (
          <Card className="animate-fade-up">
            <div className="h-display text-xl text-white">Line complete — {done}%</div>
            <p className="mt-1 text-sm text-ink-300">{done >= 90 ? 'Excellent recall. Practise once more to mark it mastered.' : 'Repeat the line until you can play it without mistakes.'}</p>
            <Button className="mt-3" onClick={reset}>Practise again</Button>
          </Card>
        )}
      </div>
    </div>
  );
}
