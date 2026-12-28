import { useMemo } from 'react';
import clsx from 'clsx';
import { useProgress } from '../store/progress';
import type { BotLevel } from '../lib/engine';

/** One piece from the player's chosen piece set (the text-glyph "classic" set falls back to Staunty). */
export function PieceImg({ code, className }: { code: string; className?: string }) {
  const set = useProgress((s) => s.profile.pieceSet ?? 'staunty');
  return <img src={new URL(`pieces/${set === 'classic' ? 'staunty' : set}/${code}.svg`, document.baseURI).href} alt="" draggable={false} className={className} />;
}

/** Each bot is a chess piece that grows in rank with its strength, on its own colour. */
export const BOT_FACE: Record<BotLevel, { piece: string; color: string }> = {
  b200: { piece: 'wP', color: '#5b8c3e' }, b400: { piece: 'bP', color: '#2f8576' }, b600: { piece: 'wN', color: '#3577a3' },
  i800: { piece: 'wB', color: '#5f5bb0' }, i1000: { piece: 'wR', color: '#9a4c84' }, a1200: { piece: 'wQ', color: '#b8573a' }, a1500: { piece: 'wK', color: '#a87d1f' },
};
export function BotFace({ level, className }: { level: BotLevel; className?: string }) {
  const f = BOT_FACE[level];
  return <span className={clsx('grid shrink-0 place-items-center overflow-hidden rounded-xl', className)} style={{ background: f.color }}><PieceImg code={f.piece} className="h-[84%] w-[84%]" /></span>;
}

const VAL: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
/** Pieces `side` has captured since the `base` position (a game can start from any position), drawn as real pieces and grouped by type, with the material lead. */
export function Captured({ fen, base, side }: { fen: string; base: string; side: 'w' | 'b' }) {
  const { groups, lead } = useMemo(() => {
    const n = (t: string, c: 'w' | 'b', f = fen) => [...f.split(' ')[0]].filter((x) => x === (c === 'w' ? t.toUpperCase() : t)).length;
    const opp = side === 'w' ? 'b' : 'w';
    let d = 0; for (const t in VAL) d += VAL[t] * (n(t, side) - n(t, opp));
    return { groups: ['q', 'r', 'b', 'n', 'p'].map((t) => ({ t, k: Math.max(0, n(t, opp, base) - n(t, opp)) })).filter((g) => g.k), lead: d };
  }, [fen, base, side]);
  const opp = side === 'w' ? 'b' : 'w';
  return (
    <div dir="ltr" className="flex h-5 min-w-0 items-center gap-1.5 overflow-hidden" aria-label={`כלים שנלקחו: ${groups.reduce((s, g) => s + g.k, 0)}`}>
      {groups.map((g) => <span key={g.t} className="flex shrink-0">{Array.from({ length: g.k }, (_, i) => <PieceImg key={i} code={opp + g.t.toUpperCase()} className={clsx('h-[18px] w-[18px]', i > 0 && '-ms-2.5')} />)}</span>)}
      {lead > 0 && <span className="text-xs font-bold text-ink-200">+{lead}</span>}
    </div>
  );
}
