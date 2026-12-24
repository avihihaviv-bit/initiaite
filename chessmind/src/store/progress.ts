import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface PuzzleAttempt { id: string; ts: number; solved: boolean; usedHint: boolean; themes: string[]; rating: number; ratingAfter: number; ms: number; /** user move (1-based) where a miss happened; ≥2 = first move right, calculation went wrong later */ failMove?: number }
export interface GameRecord { id: string; ts: number; pgn: string; sanMoves: string[]; result: '1-0' | '0-1' | '1/2-1/2' | '*'; userColor: 'w' | 'b'; bot: string; botElo: number; outcome: 'win' | 'loss' | 'draw' | 'abandoned'; /** set for games against a friend (never used for the training-level estimate) */ friend?: string; mode?: 'local' | 'live' | 'link'; /** set when the game began from a custom position */ startFen?: string; accuracy?: number; blunders?: number; mistakes?: number; /** counts from the Stockfish review of the user's own moves */ /** training aids used during the game (Stockfish hints, blunder-guard stops) */ assists?: { hints: number; guardStops: number }; errorTags?: { hangs: number; missedMate: number; missedTactic: number; allowsMate: number; opening: number; endgame: number } }
export interface Activity { ts: number; type: 'puzzle' | 'lesson' | 'opening' | 'game' | 'analysis' | 'coach' | 'video'; label: string }
export interface LessonProgress { completedAt: number; quizScore: number; exercisesSolved: number; exercisesTotal: number }
export interface SessionRecord {
  id: string; // date-based, one per day
  date: string; // YYYY-MM-DD
  day: number; // programme day (1–7, then 8+ = adaptive)
  startedAt: number;
  completedAt?: number;
  seconds: number;
  segment: number; // index into segs (or the classic 5 segments)
  /** 'quick' = 5 min (never advances the day), 'normal' = 20 min, 'full' = 30 min. Missing = normal. */
  mode?: 'quick' | 'normal' | 'full';
  segs?: string[];
  thinkPuzzle?: string;
  think?: { done: boolean; score: number };
  endgameId?: string;
  endgame?: { done: boolean; success: boolean };
  puzzles: { id: string; solved: boolean; themes: string[]; ms: number }[];
  conceptId: string;
  quiz?: { correct: number; total: number };
  practiceSolved?: boolean;
  challenge?: { done: boolean; success: boolean; summary: string };
  queue?: string[]; // puzzle ids picked for the tactics block (kept so a reload resumes the same session)
  passed?: boolean; // false = the day is repeated tomorrow
}
export interface ConceptProgress { seenDemo: boolean; practiceSolved: boolean; quizCorrect: number; quizTotal: number; lastTs: number }
/** One "think like a master" exercise: which thinking steps were right. */
export interface ThinkResult { ts: number; puzzleId: string; hanging: boolean; threat: boolean; checks: boolean; captures: boolean; move: 'best' | 'good' | 'bad'; reply: boolean | null; kind: 'think' | 'calc' }
export interface OpeningProgress { practiced: number; bestAccuracy: number; lastTs: number; mastered: boolean }

interface State {
  profile: { name: string; level: Level; onboarded: boolean; dailyGoalMinutes: number; boardTheme: 'green' | 'jade' | 'classic' | 'slate'; showCoordinates: boolean; sound?: boolean; lang?: 'he' | 'en'; pieceSet?: 'staunty' | 'chessnut' | 'classic'; actualRating?: number; targetRating?: number; uiTheme?: 'dark' | 'light' };
  puzzleRating: number;
  puzzleStreak: number;
  bestPuzzleStreak: number;
  attempts: PuzzleAttempt[];
  games: GameRecord[];
  activity: Activity[];
  lessons: Record<string, LessonProgress>;
  openings: Record<string, OpeningProgress>;
  videosWatched: Record<string, number>;
  trainingSeconds: Record<string, number>; // YYYY-MM-DD → seconds of active training
  ratingHistory: { ts: number; puzzle: number; est: number }[];
  analysisErrorStats: { blunders: number; mistakes: number; analysed: number };
  sessions: SessionRecord[];
  concepts: Record<string, ConceptProgress>;
  thinkResults: ThinkResult[];
  endgames: Record<string, { attempts: number; success: number; lastTs: number }>;
  recordThink: (r: ThinkResult) => void;
  recordEndgame: (id: string, success: boolean) => void;
  saveSession: (r: SessionRecord) => void;
  recordConcept: (id: string, patch: Partial<ConceptProgress>) => void;

  setProfile: (p: Partial<State['profile']>) => void;
  recordPuzzle: (a: Omit<PuzzleAttempt, 'ratingAfter'>) => { delta: number; newRating: number };
  recordGame: (g: GameRecord) => void;
  updateGame: (id: string, patch: Partial<GameRecord>) => void;
  completeLesson: (id: string, p: Omit<LessonProgress, 'completedAt'>, label: string) => void;
  recordOpening: (id: string, accuracy: number, label: string) => void;
  markVideo: (id: string, label: string) => void;
  addActivity: (a: Omit<Activity, 'ts'>) => void;
  addTrainingSeconds: (s: number) => void;
  recordAnalysis: (blunders: number, mistakes: number) => void;
  resetAll: () => void;
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const START_RATING: Record<Level, number> = { beginner: 800, intermediate: 1300, advanced: 1700 };

const initial = {
  profile: { name: '', level: 'beginner' as Level, onboarded: false, dailyGoalMinutes: 20, boardTheme: 'green' as const, showCoordinates: true, sound: true, lang: 'he' as const, pieceSet: 'staunty' as const },
  puzzleRating: 800,
  puzzleStreak: 0,
  bestPuzzleStreak: 0,
  attempts: [] as PuzzleAttempt[],
  games: [] as GameRecord[],
  activity: [] as Activity[],
  lessons: {} as Record<string, LessonProgress>,
  openings: {} as Record<string, OpeningProgress>,
  videosWatched: {} as Record<string, number>,
  trainingSeconds: {} as Record<string, number>,
  ratingHistory: [] as { ts: number; puzzle: number; est: number }[],
  analysisErrorStats: { blunders: 0, mistakes: 0, analysed: 0 },
  sessions: [] as SessionRecord[],
  concepts: {} as Record<string, ConceptProgress>,
  thinkResults: [] as ThinkResult[],
  endgames: {} as Record<string, { attempts: number; success: number; lastTs: number }>,
};

// localStorage can be missing or throw (private mode, sandboxed frames); fall back to memory.
const memory = new Map<string, string>();
const safeStorage = {
  getItem: (k: string) => { try { return localStorage.getItem(k); } catch { return memory.get(k) ?? null; } },
  setItem: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { memory.set(k, v); } },
  removeItem: (k: string) => { try { localStorage.removeItem(k); } catch { memory.delete(k); } },
};

const pushActivity = (list: Activity[], a: Omit<Activity, 'ts'>) => [{ ...a, ts: Date.now() }, ...list].slice(0, 200);

export const useProgress = create<State>()(
  persist(
    (set, get) => ({
      ...initial,
      setProfile: (p) =>
        set((s) => {
          const profile = { ...s.profile, ...p };
          // When the level is chosen at onboarding, seed the starting puzzle rating.
          let seed = p.level && !s.attempts.length ? START_RATING[p.level] : s.puzzleRating;
          // A self-reported real rating (e.g. 300 on chess.com) seeds the starting puzzle level when nothing is solved yet.
          if (p.actualRating && !s.attempts.length) seed = Math.max(300, Math.min(2200, p.actualRating + 150));
          return { profile, puzzleRating: seed };
        }),
      recordPuzzle: (a) => {
        const s = get();
        const n = s.attempts.length;
        const k = n < 10 ? 40 : n < 30 ? 28 : 20; // provisional ratings move faster
        const expected = 1 / (1 + Math.pow(10, (a.rating - s.puzzleRating) / 400));
        const score = a.solved ? (a.usedHint ? 0.5 : 1) : 0;
        const delta = Math.round(k * (score - expected));
        const newRating = Math.max(100, s.puzzleRating + delta);
        const streak = a.solved && !a.usedHint ? s.puzzleStreak + 1 : 0;
        set({
          puzzleRating: newRating,
          puzzleStreak: streak,
          bestPuzzleStreak: Math.max(s.bestPuzzleStreak, streak),
          attempts: [...s.attempts, { ...a, ratingAfter: newRating }].slice(-2000),
          activity: pushActivity(s.activity, { type: 'puzzle', label: `${a.solved ? 'Solved' : 'Missed'} puzzle (${a.themes[0] ?? 'tactic'})` }),
          ratingHistory: [...s.ratingHistory, { ts: Date.now(), puzzle: newRating, est: estimateElo({ ...s, puzzleRating: newRating }) }].slice(-500),
        });
        return { delta, newRating };
      },
      recordGame: (g) =>
        set((s) => ({
          games: [g, ...s.games].slice(0, 100),
          activity: pushActivity(s.activity, { type: 'game', label: `${g.outcome === 'win' ? 'Won' : g.outcome === 'loss' ? 'Lost' : g.outcome === 'draw' ? 'Drew' : 'Played'} vs ${g.bot} bot` }),
          ratingHistory: [...s.ratingHistory, { ts: Date.now(), puzzle: s.puzzleRating, est: estimateElo({ ...s, games: [g, ...s.games] }) }].slice(-500),
        })),
      updateGame: (id, patch) => set((s) => ({ games: s.games.map((g) => (g.id === id ? { ...g, ...patch } : g)) })),
      completeLesson: (id, p, label) =>
        set((s) => ({
          lessons: { ...s.lessons, [id]: { ...p, completedAt: Date.now() } },
          activity: pushActivity(s.activity, { type: 'lesson', label: `Completed lesson: ${label}` }),
        })),
      recordOpening: (id, accuracy, label) =>
        set((s) => {
          const prev = s.openings[id] ?? { practiced: 0, bestAccuracy: 0, lastTs: 0, mastered: false };
          const best = Math.max(prev.bestAccuracy, accuracy);
          return {
            openings: { ...s.openings, [id]: { practiced: prev.practiced + 1, bestAccuracy: best, lastTs: Date.now(), mastered: best >= 90 && prev.practiced + 1 >= 2 } },
            activity: pushActivity(s.activity, { type: 'opening', label: `Practised ${label} (${accuracy}%)` }),
          };
        }),
      markVideo: (id, label) => set((s) => ({ videosWatched: { ...s.videosWatched, [id]: Date.now() }, activity: pushActivity(s.activity, { type: 'video', label: `Watched: ${label}` }) })),
      addActivity: (a) => set((s) => ({ activity: pushActivity(s.activity, a) })),
      addTrainingSeconds: (sec) => set((s) => { const k = dayKey(); return { trainingSeconds: { ...s.trainingSeconds, [k]: (s.trainingSeconds[k] ?? 0) + sec } }; }),
      recordAnalysis: (blunders, mistakes) => set((s) => ({ analysisErrorStats: { blunders: s.analysisErrorStats.blunders + blunders, mistakes: s.analysisErrorStats.mistakes + mistakes, analysed: s.analysisErrorStats.analysed + 1 } })),
      saveSession: (r) => set((s) => {
        const prev = s.sessions.find((x) => x.id === r.id);
        const sessions = prev ? s.sessions.map((x) => (x.id === r.id ? r : x)) : [...s.sessions, r];
        const justDone = r.completedAt && !prev?.completedAt;
        return { sessions: sessions.slice(-120), ...(justDone ? { activity: pushActivity(s.activity, { type: 'lesson', label: `אימון יומי – יום ${r.day} הושלם` }) } : {}) };
      }),
      recordConcept: (id, patch) => set((s) => {
        const prev = s.concepts[id] ?? { seenDemo: false, practiceSolved: false, quizCorrect: 0, quizTotal: 0, lastTs: 0 };
        return { concepts: { ...s.concepts, [id]: { ...prev, ...patch, lastTs: Date.now() } } };
      }),
      recordThink: (r) => set((s) => ({ thinkResults: [...s.thinkResults, r].slice(-300), activity: pushActivity(s.activity, { type: 'puzzle', label: r.kind === 'calc' ? 'אימון חישוב וריאציות' : 'אימון "חשוב כמו מאסטר"' }) })),
      recordEndgame: (id, success) => set((s) => {
        const p = s.endgames[id] ?? { attempts: 0, success: 0, lastTs: 0 };
        return { endgames: { ...s.endgames, [id]: { attempts: p.attempts + 1, success: p.success + (success ? 1 : 0), lastTs: Date.now() } } };
      }),
      resetAll: () => set({ ...initial }),
    }),
    { name: 'chessmind-progress-v1', storage: createJSONStorage(() => safeStorage), version: 4,
      // v2: new default green board theme for everyone still on the old default. v3: sessions + concepts.
      migrate: (state: any, from) => {
        if (from < 2 && state?.profile?.boardTheme === 'jade') state.profile.boardTheme = 'green';
        if (from < 3 && state) { state.sessions ??= []; state.concepts ??= {}; }
        if (from < 4 && state) { state.thinkResults ??= []; state.endgames ??= {}; }
        return state;
      } },
  ),
);

/** Estimated playing strength. Transparent formula: puzzle rating blended with bot-game performance. */
export function estimateElo(s: Pick<State, 'puzzleRating' | 'games' | 'attempts'>): number {
  const finished = s.games.filter((g) => g.outcome !== 'abandoned' && !g.friend).slice(0, 20);
  const puzzleBased = s.puzzleRating - 100; // puzzle ratings run a little higher than playing strength
  if (!finished.length) return Math.round(puzzleBased);
  const perf = finished.reduce((acc, g) => acc + g.botElo + (g.outcome === 'win' ? 400 : g.outcome === 'loss' ? -400 : 0), 0) / finished.length;
  const w = Math.min(0.6, finished.length * 0.06);
  return Math.round(puzzleBased * (1 - w) + perf * w);
}

export function streakDays(trainingSeconds: Record<string, number>, activity: Activity[]): number {
  const active = new Set(Object.keys(trainingSeconds).filter((k) => trainingSeconds[k] >= 60));
  for (const a of activity) active.add(dayKey(new Date(a.ts)));
  let streak = 0;
  const d = new Date();
  if (!active.has(dayKey(d))) d.setDate(d.getDate() - 1); // today not yet trained: streak still alive from yesterday
  while (active.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}

export interface ThemeStat { theme: string; attempts: number; solved: number; accuracy: number }
export function themeStats(attempts: PuzzleAttempt[]): ThemeStat[] {
  const map = new Map<string, { a: number; s: number }>();
  for (const at of attempts) for (const t of at.themes) {
    const e = map.get(t) ?? { a: 0, s: 0 };
    e.a++; if (at.solved && !at.usedHint) e.s++;
    map.set(t, e);
  }
  return [...map.entries()].map(([theme, e]) => ({ theme, attempts: e.a, solved: e.s, accuracy: Math.round((e.s / e.a) * 100) })).sort((a, b) => b.attempts - a.attempts);
}
