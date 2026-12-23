// Hand-made move animation drawn above react-chessboard (image piece sets only):
// the piece lifts, glides on an ease-out curve (knights hop in an arc), lands with a small squash
// and a ripple on the destination square; a captured piece shrinks and fades; promotions glow.
import { useEffect, useRef } from 'react';

export interface Mover { code: string; from: string; to: string }
export interface MoveAnim { id: number; movers: Mover[]; captured?: { code: string; square: string }; promotion?: string }

const expand = (fen: string) => fen.split(' ')[0].replace(/\d/g, (d) => '.'.repeat(+d)).replace(/\//g, '');
const sqOf = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
const codeOf = (ch: string) => (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();

/** Works out which pieces moved between two positions (a single move incl. castling, en passant, promotion). */
export function detectMove(before: string, after: string, id: number): MoveAnim | null {
  const x = expand(before), y = expand(after);
  if (x.length !== 64 || y.length !== 64) return null;
  const vacated: number[] = [], arrived: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (x[i] === y[i]) continue;
    if (x[i] !== '.' && y[i] === '.') vacated.push(i);
    if (y[i] !== '.') arrived.push(i);
  }
  if (!arrived.length || arrived.length > 2 || vacated.length > 3) return null;
  const used = new Set<number>();
  const movers: Mover[] = [];
  let captured: MoveAnim['captured'];
  let promotion: string | undefined;
  for (const j of arrived) {
    let i = vacated.find((v) => !used.has(v) && x[v] === y[j]);
    if (i === undefined) {
      const pawn = y[j] === y[j].toUpperCase() ? 'P' : 'p';
      i = vacated.find((v) => !used.has(v) && x[v] === pawn);
      if (i !== undefined) promotion = sqOf(j);
    }
    if (i === undefined) return null;
    used.add(i);
    movers.push({ code: codeOf(x[i]), from: sqOf(i), to: sqOf(j) });
    if (x[j] !== '.') captured = { code: codeOf(x[j]), square: sqOf(j) };
  }
  const left = vacated.filter((v) => !used.has(v));
  if (left.length > 1) return null;
  if (left.length === 1) { if (captured) return null; captured = { code: codeOf(x[left[0]]), square: sqOf(left[0]) }; } // en passant
  return { id, movers, captured, promotion };
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const motionAllowed = () => !reduced();

export function MoveAnimator({ anim, orientation, src, onDone }: { anim: MoveAnim; orientation: 'white' | 'black'; src: (code: string) => string; onDone: () => void }) {
  const refs = useRef<(HTMLImageElement | null)[]>([]);
  const capRef = useRef<HTMLImageElement | null>(null);
  const rippleRef = useRef<HTMLDivElement | null>(null);
  const done = useRef(onDone); done.current = onDone;

  const xy = (sq: string) => {
    const f = 'abcdefgh'.indexOf(sq[0]); const r = Number(sq[1]) - 1;
    return orientation === 'white' ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
  };

  useEffect(() => {
    const running: Animation[] = [];
    let longest = 0;
    anim.movers.forEach((m, k) => {
      const el = refs.current[k]; if (!el) return;
      const a = xy(m.from), b = xy(m.to);
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const knight = m.code[1] === 'N';
      const dur = knight ? 430 : Math.min(520, 230 + dist * 48);
      longest = Math.max(longest, dur);
      const ease = (t: number) => 1 - Math.pow(1 - t, 3); // ease-out cubic
      const frames: Keyframe[] = [];
      const N = 18;
      for (let s = 0; s <= N; s++) {
        const t = s / N;
        const p = knight ? (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) : ease(t);
        const lift = knight ? 0.45 * Math.sin(Math.PI * t) : 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.15));
        const scale = 1 + (knight ? 0.18 : 0.1) * Math.sin(Math.PI * t);
        const shadow = 2 + 10 * Math.sin(Math.PI * t);
        frames.push({
          offset: t * 0.86,
          transform: `translate(${dx * p * 100}%, ${(dy * p - lift) * 100}%) scale(${scale})`,
          filter: `drop-shadow(0 ${shadow}px ${shadow * 0.9}px rgba(0,0,0,${0.22 + 0.18 * Math.sin(Math.PI * t)}))`,
        });
      }
      // Landing: a small squash and settle.
      frames.push({ offset: 0.93, transform: `translate(${dx * 100}%, ${dy * 100}%) scale(1.07, 0.93)`, filter: 'drop-shadow(0 2px 1px rgba(0,0,0,.25))' });
      frames.push({ offset: 1, transform: `translate(${dx * 100}%, ${dy * 100}%) scale(1)`, filter: 'drop-shadow(0 2px 1px rgba(0,0,0,.25))' });
      running.push(el.animate(frames, { duration: dur * 1.16, easing: 'linear', fill: 'forwards' }));
    });
    const total = longest * 1.16;
    if (capRef.current) {
      running.push(capRef.current.animate([
        { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0 },
        { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0.6 },
        { transform: 'scale(.55) rotate(-18deg) translateY(-12%)', opacity: 0, offset: 1 },
      ], { duration: total, easing: 'ease-in', fill: 'forwards' }));
    }
    if (rippleRef.current) {
      running.push(rippleRef.current.animate([
        { transform: 'scale(.4)', opacity: 0, offset: 0 },
        { transform: 'scale(.4)', opacity: 0, offset: 0.78 },
        { transform: 'scale(.75)', opacity: 0.9, offset: 0.84 },
        { transform: 'scale(1.25)', opacity: 0, offset: 1 },
      ], { duration: total + 260, easing: 'ease-out', fill: 'forwards' }));
    }
    const main = running[0];
    if (!main) { done.current(); return; }
    main.onfinish = () => done.current();
    return () => running.forEach((r) => r.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim.id]);

  const box = (sq: string): React.CSSProperties => { const p = xy(sq); return { position: 'absolute', left: `${p.x * 12.5}%`, top: `${p.y * 12.5}%`, width: '12.5%', height: '12.5%' }; };
  const dest = anim.movers[0].to;
  return (
    <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden rounded-[6px]" aria-hidden>
      {anim.captured && <img ref={capRef} src={src(anim.captured.code)} alt="" draggable={false} style={{ ...box(anim.captured.square), transformOrigin: '50% 60%' }} />}
      <div ref={rippleRef} style={{ ...box(dest), opacity: 0 }}>
        <div className="h-full w-full rounded-full" style={{ boxShadow: anim.promotion ? '0 0 0 3px rgba(250,204,21,.9), 0 0 24px 6px rgba(250,204,21,.6)' : anim.captured ? '0 0 0 3px rgba(239,68,68,.65)' : '0 0 0 3px rgba(255,255,255,.7)' }} />
      </div>
      {anim.movers.map((m, k) => (
        <img key={k} ref={(el) => { refs.current[k] = el; }} src={src(m.code)} alt="" draggable={false}
          style={{ ...box(m.from), willChange: 'transform, filter', transformOrigin: '50% 70%', filter: 'drop-shadow(0 2px 1px rgba(0,0,0,.25))' }} />
      ))}
    </div>
  );
}
