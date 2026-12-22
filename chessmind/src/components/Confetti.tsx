import { useEffect, useState } from 'react';

const COLORS = ['#81b64c', '#facc15', '#38bdf8', '#f472b6', '#fb923c', '#ffffff'];

/** A short CSS confetti burst whenever `trigger` changes to a positive number. Respects reduced motion. */
export function Confetti({ trigger }: { trigger: number }) {
  const [pieces, setPieces] = useState<{ id: number; x: number; dx: number; rot: number; color: string; delay: number; size: number }[]>([]);
  useEffect(() => {
    if (!trigger) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const base = trigger * 100;
    setPieces(Array.from({ length: 36 }, (_, i) => ({
      id: base + i, x: 50 + (Math.random() - 0.5) * 20, dx: (Math.random() - 0.5) * 70, rot: Math.random() * 720 - 360,
      color: COLORS[i % COLORS.length], delay: Math.random() * 120, size: 6 + Math.random() * 6,
    })));
    const t = setTimeout(() => setPieces([]), 1600);
    return () => clearTimeout(t);
  }, [trigger]);
  if (!pieces.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-visible" aria-hidden="true">
      {pieces.map((p) => (
        <span key={p.id} className="confetti-piece" style={{ left: `${p.x}%`, background: p.color, width: p.size, height: p.size * 0.45, animationDelay: `${p.delay}ms`, ['--dx' as string]: `${p.dx}vw`, ['--rot' as string]: `${p.rot}deg` }} />
      ))}
    </div>
  );
}
