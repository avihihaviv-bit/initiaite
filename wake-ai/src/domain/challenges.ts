import type { Alarm, ChallengeConfig, ChallengeKind, CustomSpec, CustomStep, Difficulty } from './types';
import { CHALLENGE_KINDS } from './types';
import { solve, mathQuestion, type Rng } from './math';
import { memoryRound } from './memory';

export const DEFAULT_COUNT: Record<ChallengeKind, number> = {
  none: 0, math: 3, operator: 3, series: 3, memory: 2, logic: 3, typing: 1, slide: 1, reaction: 5, stroop: 8,
  pushups: 10, pullups: 3, situps: 10, squats: 10, jacks: 15, plank: 20, steps: 30, shake: 30, photo: 1, qr: 1, voice: 1, head: 6, custom: 1,
};
export const COUNT_OPTIONS: Partial<Record<ChallengeKind, number[]>> = {
  math: [1, 3, 5, 10], operator: [1, 3, 5, 10], series: [1, 3, 5], memory: [1, 2, 3, 4], logic: [1, 3, 5], typing: [1, 2, 3], reaction: [3, 5, 8], stroop: [5, 8, 12],
  pushups: [5, 10, 15, 20], pullups: [1, 3, 5, 8], situps: [5, 10, 15, 20], squats: [5, 10, 15, 20], jacks: [10, 15, 25, 40], plank: [10, 20, 30, 60], steps: [15, 30, 60, 100], shake: [20, 30, 50, 80], head: [4, 6, 10],
};
/** Upper limits for typed or spoken amounts. Nobody should have to do 100 pull-ups to silence an alarm. */
export const MAX_COUNT: Partial<Record<ChallengeKind, number>> = { pushups: 50, pullups: 15, situps: 50, squats: 50, jacks: 100, plank: 180, steps: 300, shake: 200, math: 20, operator: 20, series: 10, memory: 6, logic: 8, typing: 5, reaction: 15, stroop: 20, head: 20 };
export const HAS_DIFFICULTY: ChallengeKind[] = ['math', 'operator', 'series', 'memory', 'logic', 'typing', 'slide', 'reaction', 'stroop'];
export const NO_EFFORT: ChallengeKind[] = ['none', 'math', 'operator', 'series', 'logic', 'typing', 'voice', 'custom', 'head'];
export const GAMES: ChallengeKind[] = ['memory', 'slide', 'reaction', 'stroop'];
export const BODY = ['pushups', 'pullups', 'situps', 'squats', 'jacks', 'plank'] as const;
export const ACTIVE: ChallengeKind[] = [...BODY, 'steps', 'shake', 'photo', 'qr'];
/** Counted by the camera from body landmarks. */
export type BodyKind = (typeof BODY)[number];
export const isBody = (k: ChallengeKind): k is BodyKind => (BODY as readonly string[]).includes(k);
export const NEEDS_CAMERA: ChallengeKind[] = [...BODY, 'head', 'qr', 'photo'];
export const clampCount = (kind: ChallengeKind, n: number) => (kind === 'none' ? 0 : Math.max(1, Math.min(MAX_COUNT[kind] ?? 1, Math.round(n))));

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
  const count = typeof v.count === 'number' && v.count >= 0 ? clampCount(kind, v.count) : DEFAULT_COUNT[kind];
  const out: ChallengeConfig = { kind, difficulty, count };
  const ref = text(v.ref, 60);
  if (ref) out.ref = ref;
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

export interface SavedCode { id: string; name: string; code: string }
export interface SavedPhoto { id: string; name: string; /** Small JPEG, base64. */ jpeg: string }
/** A scan or photo challenge without a chosen target gets the one saved last. */
export function fillRefs<T extends Pick<Alarm, 'challenge' | 'options'>>(a: T, photos: SavedPhoto[], codes: SavedCode[]): T {
  const fill = (c: ChallengeConfig): ChallengeConfig => {
    const list = c.kind === 'photo' ? photos : c.kind === 'qr' ? codes : null;
    if (!list || (c.ref && list.some(x => x.id === c.ref))) return c;
    const { ref: _, ...rest } = c, last = list[list.length - 1];
    return last ? { ...rest, ref: last.id } : rest;
  };
  return { ...a, challenge: fill(a.challenge), options: { ...a.options, more: a.options.more.map(fill) } };
}
/** Scan and photo need something saved on this device first. */
export const lacksTarget = (c: ChallengeConfig, photos: SavedPhoto[], codes: SavedCode[], oldCode: string | null) => (c.kind === 'photo' ? !photos.length : c.kind === 'qr' ? !codes.length && !oldCode : false);
