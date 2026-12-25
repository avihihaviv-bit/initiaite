import type { ChallengeConfig, ChallengeKind, CustomSpec, CustomStep, Difficulty } from './types';
import { CHALLENGE_KINDS } from './types';
import { solve, mathQuestion, type Rng } from './math';
import { memoryRound } from './memory';

export const DEFAULT_COUNT: Record<ChallengeKind, number> = { none: 0, math: 3, memory: 2, pushups: 10, squats: 10, shake: 30, qr: 1, voice: 1, head: 6, custom: 1 };
export const COUNT_OPTIONS: Partial<Record<ChallengeKind, number[]>> = { math: [1, 3, 5, 10], memory: [1, 2, 3, 4], pushups: [5, 10, 15, 20], squats: [5, 10, 15, 20], shake: [20, 30, 50, 80], head: [4, 6, 10] };
export const HAS_DIFFICULTY: ChallengeKind[] = ['math', 'memory'];
export const NO_EFFORT: ChallengeKind[] = ['none', 'math', 'memory', 'voice', 'custom', 'head'];

export const defaultChallenge = (kind: ChallengeKind = 'math'): ChallengeConfig => ({ kind, difficulty: 'easy', count: DEFAULT_COUNT[kind] });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

/** Validates AI output. Maths carries no answer: we compute it, so a wrong model answer cannot trap anyone. */
export function parseCustomSpec(v: unknown): CustomSpec | null {
  if (!isObj(v) || !Array.isArray(v.steps)) return null;
  const title = text(v.title, 80);
  if (!title || !v.steps.length || v.steps.length > 12) return null;
  const steps: CustomStep[] = [];
  for (const s of v.steps as unknown[]) {
    if (!isObj(s)) return null;
    if (s.type === 'math') {
      const expression = text(s.expression, 60);
      const answer = expression && solve(expression);
      if (!expression || typeof answer !== 'number' || Math.abs(answer * 100 - Math.round(answer * 100)) > 1e-6) return null;
      steps.push({ type: 'math', expression });
    } else if (s.type === 'choice') {
      const prompt = text(s.prompt, 400);
      const options = Array.isArray(s.options) ? s.options.map(o => text(o, 120)) : [];
      const answerIndex = s.answerIndex;
      if (!prompt || options.length < 2 || options.length > 6 || options.some(o => !o) || new Set(options).size !== options.length) return null;
      if (!Number.isInteger(answerIndex) || (answerIndex as number) < 0 || (answerIndex as number) >= options.length) return null;
      steps.push({ type: 'choice', prompt, options: options as string[], answerIndex: answerIndex as number });
    } else if (s.type === 'sequence') {
      const symbols = Array.isArray(s.symbols) ? s.symbols.map(o => text(o, 8)) : [];
      if (symbols.length < 3 || symbols.length > 10 || symbols.some(o => !o)) return null;
      const showMs = typeof s.showMs === 'number' ? Math.max(400, Math.min(2000, s.showMs)) : 800;
      steps.push({ type: 'sequence', symbols: symbols as string[], showMs });
    } else return null;
  }
  return { title, steps };
}

export function parseChallenge(v: unknown): ChallengeConfig {
  if (!isObj(v) || !CHALLENGE_KINDS.includes(v.kind as ChallengeKind)) return defaultChallenge('math');
  const kind = v.kind as ChallengeKind;
  const difficulty: Difficulty = v.difficulty === 'medium' || v.difficulty === 'hard' ? v.difficulty : 'easy';
  const count = typeof v.count === 'number' && v.count >= 0 ? Math.min(100, Math.round(v.count)) : DEFAULT_COUNT[kind];
  const out: ChallengeConfig = { kind, difficulty, count: kind === 'none' ? 0 : Math.max(1, count) };
  const phrase = text(v.phrase, 120);
  if (phrase) out.phrase = phrase;
  if (kind === 'custom') {
    const spec = parseCustomSpec(v.spec);
    if (!spec) return defaultChallenge('math');
    out.spec = spec;
  }
  return out;
}

const HARD = /hard|difficult|tough|קש[הה]|מאתגר/i, MEDIUM = /medium|בינוני/i;
/** Offline version of the AI custom challenge: maps a request onto our own generators. */
export function localCustomSpec(request: string, title: string, r: Rng = Math.random): CustomSpec {
  const difficulty: Difficulty = HARD.test(request) ? 'hard' : MEDIUM.test(request) ? 'medium' : 'easy';
  const minutes = Number(/(\d+)\s*(?:-\s*)?(?:min|דק)/i.exec(request)?.[1] ?? 1);
  const memory = /memor|remember|זיכרון|זכרון/i.test(request);
  const n = Math.max(2, Math.min(10, Math.round(minutes * (memory ? 3 : { easy: 6, medium: 4, hard: 3 }[difficulty]))));
  const steps: CustomStep[] = Array.from({ length: n }, (_, i) => {
    if (!memory) return { type: 'math', expression: mathQuestion(difficulty, r).prompt };
    const round = memoryRound(difficulty, Math.floor(i / 2) * 4 + (i % 2) * 2, r);
    return { type: 'sequence', symbols: round.items.slice(0, 10), showMs: round.showMs };
  });
  return { title, steps };
}
