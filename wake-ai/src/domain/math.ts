import type { Difficulty } from './types';

export type Rng = () => number;
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)] as T;

export interface MathQuestion { prompt: string; answer: number }

/** Arithmetic with precedence and parentheses. Returns null for anything else; never uses eval. */
export function evaluate(source: string): number | null {
  const s = source.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-');
  if (!s || s.length > 60) return null;
  let i = 0;
  const factor = (): number => {
    if (s[i] === '-') { i++; return -factor(); }
    if (s[i] === '(') {
      i++;
      const v = sum();
      if (s[i++] !== ')') throw 0;
      return v;
    }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return Number(m[0]);
  };
  const product = (): number => {
    let v = factor();
    while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + product() : v - product();
    return v;
  };
  try {
    const v = sum();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Solves "ax + b = c" for x, or evaluates a plain expression. */
export function solve(expression: string): number | null {
  const m = /^\s*(\d*)\s*[x×*]?\s*x\s*(?:([+\-−])\s*(\d+))?\s*=\s*(-?\d+)\s*$/i.exec(expression);
  if (m) {
    const a = m[1] ? Number(m[1]) : 1;
    const b = m[3] ? Number(m[3]) * (m[2] === '+' ? 1 : -1) : 0;
    return a ? (Number(m[4]) - b) / a : null;
  }
  return evaluate(expression);
}

export function mathQuestion(difficulty: Difficulty, r: Rng = Math.random): MathQuestion {
  const make = (): string => {
    if (difficulty === 'easy') {
      const [a, b] = [int(r, 6, 40), int(r, 3, 20)];
      return r() < 0.5 ? `${a} + ${b}` : `${Math.max(a, b)} − ${Math.min(a, b)}`;
    }
    if (difficulty === 'medium') {
      const [a, b, c] = [int(r, 3, 12), int(r, 3, 12), int(r, 5, 40)];
      return pick(r, [`${a} × ${b}`, `${a * b} ÷ ${a}`, `${a} × ${b} + ${c}`, `${c + 20} + ${a} × ${b}`]);
    }
    const [a, b, c, d] = [int(r, 3, 12), int(r, 4, 15), int(r, 2, 9), int(r, 10, 60)];
    return pick(r, [`${a}x + ${d} = ${a * b + d}`, `${a}x − ${d} = ${a * b - d}`, `(${a} + ${b}) × ${c} − ${d}`, `${a * c} ÷ ${c} + ${b} × ${c}`]);
  };
  const prompt = make();
  return { prompt, answer: solve(prompt) as number };
}

export function parseAnswer(input: string): number | null {
  const s = input.trim().replace(/[−–]/g, '-').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
export const isCorrect = (input: string, answer: number) => {
  const v = parseAnswer(input);
  return v !== null && Math.abs(v - answer) < 0.01;
};
