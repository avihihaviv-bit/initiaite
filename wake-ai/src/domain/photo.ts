/**
 * Recognises the same object or place in two photos, on the device and without a model: corners are
 * described by brightness comparisons (an ORB-style descriptor) and matches must agree on one movement,
 * so similar colours alone never pass. Works on things with visible detail; `detail` says whether there is enough.
 */
export interface Gray { w: number; h: number; d: Uint8Array | Float32Array }
export interface Feature { x: number; y: number; bits: Uint32Array }
export interface Match { inliers: number; matches: number; ok: boolean }

/** From RGBA, scaled so that the longer side is `max`. */
export function toGray(rgba: ArrayLike<number>, w: number, h: number, max = 240): Gray {
  const k = Math.min(1, max / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), d = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x * w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / W)), y0 = Math.floor(y * h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / H));
    let s = 0, n = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const o = (j * w + i) * 4; s += 0.299 * (rgba[o] as number) + 0.587 * (rgba[o + 1] as number) + 0.114 * (rgba[o + 2] as number); n++; }
    d[y * W + x] = s / n;
  }
  return { w: W, h: H, d };
}
export const brightness = (g: Gray) => { let s = 0; for (const v of g.d) s += v; return s / g.d.length; };

function blur(g: Gray): Gray {
  const { w, h } = g, a = new Float32Array(w * h), b = new Float32Array(w * h), K = [1, 4, 6, 4, 1];
  const run = (src: ArrayLike<number>, dst: Float32Array, sx: number, sy: number) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -2; i <= 2; i++) s += (K[i + 2] as number) * (src[Math.max(0, Math.min(h - 1, y + i * sy)) * w + Math.max(0, Math.min(w - 1, x + i * sx))] as number);
      dst[y * w + x] = s / 16;
    }
  };
  run(g.d, a, 1, 0); run(a, b, 0, 1);
  return { w, h, d: b };
}
function scale(g: Gray, k: number): Gray {
  const w = Math.round(g.w * k), h = Math.round(g.h * k), d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(g.w - 1.001, x / k), sy = Math.min(g.h - 1.001, y / k), x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, o = y0 * g.w + x0;
    d[y * w + x] = (g.d[o] as number) * (1 - fx) * (1 - fy) + (g.d[o + 1] as number) * fx * (1 - fy) + (g.d[o + g.w] as number) * (1 - fx) * fy + (g.d[o + g.w + 1] as number) * fx * fy;
  }
  return { w, h, d };
}

const R = 15, BITS = 256;
/** Fixed, pseudo-random point pairs inside the patch. */
const PAIRS = (() => {
  let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, g = () => Math.max(-R + 2, Math.min(R - 2, (r() + r() + r() - 1.5) * 13));
  return Float32Array.from({ length: BITS * 4 }, g);
})();

function detect(g: Gray, limit: number): { x: number; y: number }[] {
  const { w, h, d } = g, score = new Float32Array(w * h), out: { x: number; y: number; s: number }[] = [];
  const xx = new Float32Array(w * h), yy = new Float32Array(w * h), xy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = y * w + x, gx = (d[o + 1] as number) - (d[o - 1] as number), gy = (d[o + w] as number) - (d[o - w] as number);
    xx[o] = gx * gx; yy[o] = gy * gy; xy[o] = gx * gy;
  }
  const A = blur({ w, h, d: xx }).d, B = blur({ w, h, d: yy }).d, C = blur({ w, h, d: xy }).d, m = R + 4;
  for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) {
    const o = y * w + x, a = A[o] as number, b = B[o] as number, c = C[o] as number;
    score[o] = (a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + c * c); // smaller eigenvalue: a corner, not an edge
  }
  for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) {
    const s = score[y * w + x] as number;
    if (s < 12) continue;
    let top = true;
    for (let j = -2; top && j <= 2; j++) for (let i = -2; i <= 2; i++) if ((score[(y + j) * w + x + i] as number) > s) { top = false; break; }
    if (top) out.push({ x, y, s });
  }
  // Spread over the picture, so one busy corner cannot use up all the points.
  const cells = new Map<number, number>(), per = Math.ceil(limit / 24);
  return out.sort((p, q) => q.s - p.s).filter(p => { const k = Math.floor(p.y / h * 6) * 8 + Math.floor(p.x / w * 6), n = cells.get(k) ?? 0; cells.set(k, n + 1); return n < per; }).slice(0, limit);
}

export function features(image: Gray, scales = [1, 0.75, 0.56]): Feature[] {
  const out: Feature[] = [];
  for (const k of scales) {
    const g = blur(k === 1 ? image : scale(image, k)), { w, d } = g;
    for (const { x, y } of detect(g, 260)) {
      let mx = 0, my = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R) { const v = d[(y + j) * w + x + i] as number; mx += i * v; my += j * v; }
      const a = Math.atan2(my, mx), c = Math.cos(a), s = Math.sin(a), bits = new Uint32Array(BITS / 32);
      const at = (i: number) => { const px = PAIRS[i] as number, py = PAIRS[i + 1] as number; return d[Math.round(y + s * px + c * py) * w + Math.round(x + c * px - s * py)] as number; };
      for (let b = 0; b < BITS; b++) if (at(b * 4) < at(b * 4 + 2)) bits[b >> 5] = (bits[b >> 5] as number) | (1 << (b & 31));
      out.push({ x: x / k, y: y / k, bits });
    }
  }
  return out;
}
const pop = (v: number) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const distance = (a: Uint32Array, b: Uint32Array) => { let n = 0; for (let i = 0; i < a.length; i++) n += pop((a[i] as number) ^ (b[i] as number)); return n; };

export const MIN_DETAIL = 60;
export const NEEDED = 14;
/** Enough texture to be recognised again? */
export const detail = (f: Feature[]) => Math.min(1, f.length / (MIN_DETAIL * 3));

export function matchFeatures(ref: Feature[], shot: Feature[]): Match {
  const pairs: [Feature, Feature][] = [];
  const nearest = (f: Feature, set: Feature[]) => {
    let best = 999, second = 999, at: Feature | null = null;
    for (const g of set) {
      const n = distance(f.bits, g.bits);
      if (n < best) { if (at && Math.hypot(at.x - g.x, at.y - g.y) > 6) second = best; best = n; at = g; } else if (n < second && at && Math.hypot(at.x - g.x, at.y - g.y) > 6) second = n;
    }
    return best < 72 && best < second * 0.86 ? at : null;
  };
  for (const f of ref) { const g = nearest(f, shot); if (g && nearest(g, ref)?.x !== undefined && Math.hypot((nearest(g, ref) as Feature).x - f.x, (nearest(g, ref) as Feature).y - f.y) < 6) pairs.push([f, g]); }
  let best = 0, seed = 11;
  const r = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  // Three matches fix an affine movement; the right one is confirmed by many others. Mirrored or crushed ones are impossible.
  for (let i = 0; pairs.length >= 4 && i < 1200; i++) {
    const [a, b, c] = [pairs[r(pairs.length)], pairs[r(pairs.length)], pairs[r(pairs.length)]] as [[Feature, Feature], [Feature, Feature], [Feature, Feature]];
    const [p0, q0] = a, [p1, q1] = b, [p2, q2] = c;
    const ux = p1.x - p0.x, uy = p1.y - p0.y, vx = p2.x - p0.x, vy = p2.y - p0.y, det = ux * vy - uy * vx;
    if (Math.abs(det) < 200) continue;
    const UX = q1.x - q0.x, UY = q1.y - q0.y, VX = q2.x - q0.x, VY = q2.y - q0.y;
    const A = (UX * vy - VX * uy) / det, B = (VX * ux - UX * vx) / det, C = (UY * vy - VY * uy) / det, D = (VY * ux - UY * vx) / det, area = A * D - B * C;
    if (area < 0.12 || area > 8 || Math.hypot(A, C) / Math.hypot(B, D) > 2.5 || Math.hypot(B, D) / Math.hypot(A, C) > 2.5) continue;
    const spots = new Set<number>();
    for (const [p, q] of pairs) if (Math.hypot(q0.x + A * (p.x - p0.x) + B * (p.y - p0.y) - q.x, q0.y + C * (p.x - p0.x) + D * (p.y - p0.y) - q.y) < 6) spots.add(Math.round(p.x / 5) * 1000 + Math.round(p.y / 5)); // the same corner at several scales counts once
    best = Math.max(best, spots.size);
  }
  return { inliers: best, matches: pairs.length, ok: best >= NEEDED };
}
