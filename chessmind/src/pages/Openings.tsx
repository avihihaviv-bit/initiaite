import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { CheckCircle2 } from 'lucide-react';
import { OPENINGS, type Opening } from '../data/openings';
import { PageHeader, Tabs, Badge, Progress } from '../components/ui';
import { BOARD_THEMES } from '../components/Board';
import { useProgress } from '../store/progress';

type Filter = 'all' | 'w' | 'b';

function finalFen(o: Opening) {
  const c = new Chess();
  for (const m of o.main.moves.slice(0, 8)) c.move(m);
  return c.fen();
}

export default function Openings() {
  const [filter, setFilter] = useState<Filter>('all');
  const progress = useProgress((s) => s.openings);
  const theme = useProgress((s) => s.profile.boardTheme);
  const list = useMemo(() => OPENINGS.filter((o) => filter === 'all' || o.side === filter), [filter]);
  const colors = BOARD_THEMES[theme] ?? BOARD_THEMES.green;
  return (
    <div>
      <PageHeader eyebrow="Opening trainer" title="Openings" subtitle="Learn the main line move by move, study variations and traps, then practise finding the moves yourself."
        actions={<Tabs value={filter} onChange={setFilter} items={[{ value: 'all', label: 'All' }, { value: 'w', label: 'For White' }, { value: 'b', label: 'For Black' }]} />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((o) => {
          const p = progress[o.id];
          return (
            <Link key={o.id} to={`/openings/${o.id}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:border-jade-500/40">
              <div className="pointer-events-none p-4 pb-0">
                <Chessboard id={'op-' + o.id} position={finalFen(o)} arePiecesDraggable={false} boardOrientation={o.side === 'w' ? 'white' : 'black'} showBoardNotation={false} animationDuration={0}
                  customDarkSquareStyle={{ backgroundColor: colors.dark }} customLightSquareStyle={{ backgroundColor: colors.light }} customBoardStyle={{ borderRadius: '10px' }} />
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-[15px] font-semibold text-white group-hover:text-jade-300">{o.name}</div>
                  {p?.mastered && <CheckCircle2 className="h-4 w-4 shrink-0 text-jade-400" />}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge>{o.eco}</Badge><Badge tone={o.side === 'w' ? 'neutral' : 'blue'}>{o.side === 'w' ? 'White' : 'Black'}</Badge><Badge tone="green">{o.level}</Badge></div>
                <p className="mt-2 line-clamp-2 text-xs text-ink-300">{o.summary}</p>
                {p && <div className="mt-3"><div className="mb-1 flex justify-between text-[11px] text-ink-400"><span>Best practice</span><span>{p.bestAccuracy}%</span></div><Progress value={p.bestAccuracy} /></div>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
