import { useEffect, useId, useMemo, useState } from 'react';

// Arrow keys drive the player the user last interacted with (or the first one on the page).
let activePlayer: string | null = null;
const mounted: string[] = [];
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Play, Pause } from 'lucide-react';
import { Board, type BoardArrow } from './Board';
import { Button } from './ui';

/** Step through a verified move sequence (SAN) with optional per-ply notes. */
export function MovePlayer({ moves, startFen, notes = {}, orientation = 'white', arrows, id = 'player', compact, placeholder = 'Press play or step through the moves. Moves with a green dot have an explanation.' }: {
  moves: string[]; startFen?: string; notes?: Record<number, string>; orientation?: 'white' | 'black'; arrows?: BoardArrow[]; id?: string; compact?: boolean; placeholder?: string;
}) {
  const positions = useMemo(() => {
    const c = new Chess(startFen);
    const out: { fen: string; san: string | null; from?: string; to?: string }[] = [{ fen: c.fen(), san: null }];
    for (const san of moves) {
      const m = c.move(san);
      out.push({ fen: c.fen(), san: m.san, from: m.from, to: m.to });
    }
    return out;
  }, [moves, startFen]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setI(0); setPlaying(false); }, [positions]);
  useEffect(() => {
    if (!playing) return;
    if (i >= positions.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => x + 1), 1100);
    return () => clearTimeout(t);
  }, [playing, i, positions.length]);

  const uid = useId();
  useEffect(() => {
    mounted.push(uid);
    return () => { mounted.splice(mounted.indexOf(uid), 1); if (activePlayer === uid) activePlayer = null; };
  }, [uid]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((activePlayer ?? mounted[0]) !== uid) return;
      if (e.key === 'ArrowRight') { setPlaying(false); setI((x) => Math.min(positions.length - 1, x + 1)); }
      if (e.key === 'ArrowLeft') { setPlaying(false); setI((x) => Math.max(0, x - 1)); }
    };
    if (compact) return;
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [positions.length, compact, uid]);
  const cur = positions[i];
  const startMoveNo = startFen ? Number(startFen.split(' ')[5] ?? 1) : 1;
  const blackFirst = startFen ? startFen.split(' ')[1] === 'b' : false;
  const label = (ply: number) => {
    const idx = ply + (blackFirst ? 1 : 0);
    const no = startMoveNo + Math.floor(idx / 2);
    return idx % 2 === 0 ? `${no}.` : ply === 0 ? `${no}...` : '';
  };
  const note = i > 0 ? notes[i - 1] : undefined;

  return (
    <div onPointerDown={() => { activePlayer = uid; }} className={clsx('grid gap-4', !compact && 'md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]')}>
      <div>
        <Board fen={cur.fen} orientation={orientation} lastMove={cur.from ? [cur.from, cur.to!] : null} arrows={i === 0 ? arrows : []} id={id} />
        <div dir="ltr" className="mt-3 flex items-center justify-center gap-1.5">
          <Button size="sm" variant="secondary" aria-label="Start" onClick={() => { setPlaying(false); setI(0); }}><ChevronsLeft className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" aria-label="Back" onClick={() => { setPlaying(false); setI((x) => Math.max(0, x - 1)); }}><ChevronLeft className="h-4 w-4" /></Button>
          <Button size="sm" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (i >= positions.length - 1) setI(0); setPlaying((p) => !p); }}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
          <Button size="sm" variant="secondary" aria-label="Forward" onClick={() => { setPlaying(false); setI((x) => Math.min(positions.length - 1, x + 1)); }}><ChevronRight className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" aria-label="End" onClick={() => { setPlaying(false); setI(positions.length - 1); }}><ChevronsRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="space-y-3">
        <div dir="ltr" className="flex flex-wrap gap-x-1 gap-y-1 text-sm">
          {positions.slice(1).map((p, k) => (
            <button key={k} onClick={() => { setPlaying(false); setI(k + 1); }} className={clsx('rounded-md px-1.5 py-0.5 transition', i === k + 1 ? 'bg-jade-500 text-ink-950' : 'text-ink-200 hover:bg-ink-800')}>
              <span className="text-ink-400">{label(k)}</span>{label(k) ? ' ' : ''}{p.san}{notes[k] ? <span className="ml-0.5 text-jade-400">•</span> : null}
            </button>
          ))}
        </div>
        <div className="min-h-[64px] rounded-xl bg-ink-850 p-3 text-sm leading-relaxed text-ink-100">
          {note ?? (i === 0 ? placeholder : <span className="text-ink-400">{positions[i].san}</span>)}
        </div>
      </div>
    </div>
  );
}
