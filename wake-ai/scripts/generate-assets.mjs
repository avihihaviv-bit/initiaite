// Synthesises the bundled alarm tones and app icons so the repo carries no
// third-party media. Deterministic; skips files that already exist.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const save = (path, make) => {
  if (existsSync(path) && !force) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, make());
};

function wav(sampleRate, seconds, fn) {
  const n = sampleRate * seconds;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, fn(i / sampleRate)));
    b.writeInt16LE(Math.round(v * 32000), 44 + i * 2);
  }
  return b;
}
const sin = (f, t) => Math.sin(2 * Math.PI * f * t);
const note = (t, start, f, decay) => {
  const d = t - start;
  if (d < 0 || d > 2) return 0;
  return Math.min(1, d * 200) * Math.exp(-d * decay) * (sin(f, d) + 0.4 * sin(2 * f, d) + 0.15 * sin(3 * f, d));
};
const pattern = (t, len, notes, decay, gain) => {
  const p = t % len;
  return gain * notes.reduce((s, [at, f]) => s + note(p, at, f, decay), 0);
};
// Every pattern length divides 28s, so each file loops without a click.
const tones = {
  aurora: t => pattern(t, 4, [[0, 523.25], [0.5, 659.25], [1, 783.99], [1.5, 1046.5], [2.25, 783.99], [2.75, 659.25]], 3, 0.5),
  pulse: t => { const p = t % 1; return p < 0.12 || (p > 0.2 && p < 0.32) || (p > 0.4 && p < 0.52) ? 0.8 * Math.sign(sin(880, t)) * 0.7 + 0.2 * sin(1760, t) : 0; },
  beacon: t => { const p = t % 2; return 0.75 * sin(600 + 500 * (p < 1 ? p : 2 - p), 0) + 0.8 * Math.sin(2 * Math.PI * (600 * p + (p < 1 ? 250 * p * p : 1000 * p - 250 * p * p - 500))); },
  bells: t => pattern(t, 2, [[0, 1318.5], [0.15, 1567.98], [0.3, 1318.5], [0.45, 1567.98], [0.6, 1318.5], [0.75, 1567.98]], 5, 0.5),
  horizon: t => pattern(t, 7, [[0, 392], [1, 440], [2, 523.25], [3, 587.33], [4, 659.25], [4.5, 783.99], [5, 880]], 2, 0.5),
};
for (const [name, fn] of Object.entries(tones)) {
  const make = () => wav(16000, 28, fn);
  save(join(root, 'modules/wake-alarm/android/src/main/res/raw', `wake_${name}.wav`), make);
  save(join(root, 'modules/wake-alarm/ios/Sounds', `wake_${name}.wav`), make);
}

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const [dx, dy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
      const c = pixel((x + dx) / size * 2 - 1, (y + dy) / size * 2 - 1);
      r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
    }
    const o = y * (size * 4 + 1) + 1 + x * 4;
    if (a > 0) { raw[o] = r / a; raw[o + 1] = g / a; raw[o + 2] = b / a; raw[o + 3] = a / 4 * 255; }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const seg = (x, y, x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
};
// Logo: an open clock ring whose gap holds a four-point "AI" spark.
const mark = (x, y, s) => {
  x /= s; y /= s;
  const r = Math.hypot(x, y), ang = Math.atan2(-y, x) * 180 / Math.PI;
  const mix = (x - y + 1.4) / 2.8;
  const col = [150 - 100 * mix, 105 + 95 * mix, 255];
  if (Math.abs(r - 0.66) < 0.07 && !(ang > 22 && ang < 68)) return [...col, 1];
  if (seg(x, y, 0, 0, 0, -0.38) < 0.06 || seg(x, y, 0, 0, -0.27, 0.16) < 0.06) return [255, 255, 255, 1];
  const sx = Math.abs(x - 0.5), sy = Math.abs(y + 0.5);
  if (Math.sqrt(sx) + Math.sqrt(sy) < Math.sqrt(0.27)) return [255, 255, 255, 1];
  return null;
};
const bg = (x, y) => { const g = Math.max(0, 1 - Math.hypot(x + 0.4, y + 0.6) / 2); return [8 + 30 * g, 10 + 18 * g, 24 + 60 * g, 1]; };
const img = n => join(root, 'assets', n);
save(img('icon.png'), () => png(1024, (x, y) => mark(x, y, 0.95) ?? bg(x, y)));
save(img('adaptive-foreground.png'), () => png(1024, (x, y) => mark(x, y, 0.62) ?? [0, 0, 0, 0]));
save(img('monochrome.png'), () => png(1024, (x, y) => (mark(x, y, 0.62) ? [255, 255, 255, 1] : [0, 0, 0, 0])));
save(img('splash.png'), () => png(512, (x, y) => mark(x, y, 0.95) ?? [0, 0, 0, 0]));
