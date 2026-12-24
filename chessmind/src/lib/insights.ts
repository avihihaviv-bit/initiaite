// Deterministic training analytics: weaknesses and recommendations are computed from the user's
// own puzzle attempts, reviewed games, lessons and opening practice (no AI guesswork involved).
import { themeStats, type ThemeStat } from '../store/progress';
import type { useProgress } from '../store/progress';
import { LESSONS } from '../data/lessons';
import { OPENINGS } from '../data/openings';
import { ALL_PUZZLES as puzzles } from '../data/puzzles';
import { TACTICS } from '../data/tactics';

type S = ReturnType<typeof useProgress.getState>;

export const THEME_LABEL: Record<string, string> = Object.fromEntries(TACTICS.map((t) => [t.id, t.he]));
export const THEME_LABEL_EN: Record<string, string> = Object.fromEntries(TACTICS.map((t) => [t.id, t.en]));
export const themeLabel = (t: string) => THEME_LABEL[t] ?? t;

/** Themes offered as puzzle categories (in the order the brief lists them). */
export const PUZZLE_CATEGORIES = TACTICS.map((t) => t.id);

const THEME_TO_LESSON: Record<string, string> = {
  fork: 'tactical-patterns', pin: 'tactical-patterns', skewer: 'tactical-patterns', discoveredAttack: 'tactical-patterns', doubleAttack: 'tactical-patterns',
  mateIn1: 'checkmating-techniques', mateIn2: 'calculation', mateIn3: 'calculation', backRank: 'king-safety', smotheredMate: 'checkmating-techniques',
  deflection: 'candidate-moves', removingTheDefender: 'candidate-moves', decoy: 'candidate-moves', overloading: 'candidate-moves', interference: 'calculation', doubleCheck: 'tactical-patterns', discoveredCheck: 'tactical-patterns', hangingPiece: 'tactical-patterns', trappedPiece: 'tactical-patterns',
  xRayAttack: 'tactical-patterns', clearance: 'tactical-patterns',
  arabianMate: 'checkmating-techniques', anastasiaMate: 'checkmating-techniques', bodenMate: 'checkmating-techniques', epauletteMate: 'checkmating-techniques', perpetualCheck: 'calculation', defensiveMove: 'king-pawn-endgames', endgame: 'endgame-fundamentals', opposition: 'king-pawn-endgames', opening: 'opening-principles',
};

export interface Recommendation { label: string; to: string; kind: 'puzzles' | 'lesson' | 'opening' | 'play' | 'analysis' }
export interface Weakness { id: string; title: string; detail: string; severity: 'high' | 'medium'; recs: Recommendation[] }

export function detectWeaknesses(s: S): { weaknesses: Weakness[]; strengths: ThemeStat[]; enoughData: boolean } {
  const stats = themeStats(s.attempts);
  const weaknesses: Weakness[] = [];
  for (const st of stats) {
    if (st.attempts >= 2 && st.accuracy < 60) {
      const lesson = THEME_TO_LESSON[st.theme];
      const l = LESSONS.find((x) => x.id === lesson);
      weaknesses.push({
        id: 'theme-' + st.theme,
        title: `${themeLabel(st.theme)}`,
        detail: `${st.accuracy}% accuracy over ${st.attempts} puzzle${st.attempts === 1 ? '' : 's'}.`,
        severity: st.accuracy < 35 ? 'high' : 'medium',
        recs: [{ label: `${themeLabel(st.theme)} puzzles`, to: `/puzzles?theme=${st.theme}`, kind: 'puzzles' }, ...(l ? [{ label: `Lesson: ${l.title}`, to: `/academy/${l.id}`, kind: 'lesson' as const }] : [])],
      });
    }
  }
  const reviewed = s.games.filter((g) => g.blunders !== undefined);
  if (reviewed.length >= 1) {
    const avgBlunders = reviewed.reduce((a, g) => a + (g.blunders ?? 0), 0) / reviewed.length;
    if (avgBlunders >= 1.5) weaknesses.push({
      id: 'blunders', title: 'Frequent blunders in games', detail: `${avgBlunders.toFixed(1)} blunders per reviewed game (engine review).`, severity: avgBlunders >= 3 ? 'high' : 'medium',
      recs: [{ label: 'Lesson: Calculation', to: '/academy/calculation', kind: 'lesson' }, { label: 'Lesson: Candidate Moves', to: '/academy/candidate-moves', kind: 'lesson' }, { label: 'Mate-in-2 puzzles', to: '/puzzles?theme=mateIn2', kind: 'puzzles' }],
    });
  }
  const weakOpenings = Object.entries(s.openings).filter(([, p]) => p.bestAccuracy < 70);
  if (weakOpenings.length) {
    const o = OPENINGS.find((x) => x.id === weakOpenings[0][0]);
    weaknesses.push({ id: 'openings', title: 'Opening move order', detail: `Best practice accuracy below 70% in ${weakOpenings.length} opening${weakOpenings.length > 1 ? 's' : ''}.`, severity: 'medium',
      recs: [...(o ? [{ label: `Practise ${o.name}`, to: `/openings/${o.id}`, kind: 'opening' as const }] : []), { label: 'Lesson: Opening Principles', to: '/academy/opening-principles', kind: 'lesson' }] });
  }
  if (s.analysisErrorStats.analysed >= 2 && s.analysisErrorStats.blunders / s.analysisErrorStats.analysed >= 2 && !weaknesses.some((w) => w.id === 'blunders')) {
    weaknesses.push({ id: 'analysis-blunders', title: 'Blunders in analysed games', detail: `${s.analysisErrorStats.blunders} blunders across ${s.analysisErrorStats.analysed} analysed games.`, severity: 'medium',
      recs: [{ label: 'Lesson: Calculation', to: '/academy/calculation', kind: 'lesson' }] });
  }
  weaknesses.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'high' ? -1 : 1));
  const strengths = stats.filter((st) => st.attempts >= 2 && st.accuracy >= 75).slice(0, 4);
  const enoughData = s.attempts.length >= 5 || reviewed.length >= 1;
  return { weaknesses, strengths, enoughData };
}

export function recommendedLessons(s: S, count = 3) {
  const done = new Set(Object.keys(s.lessons));
  const { weaknesses } = detectWeaknesses(s);
  const fromWeak = weaknesses.flatMap((w) => w.recs.filter((r) => r.kind === 'lesson').map((r) => r.to.split('/').pop()!));
  const levelOrder = s.profile.level === 'beginner' ? ['Beginner', 'Intermediate', 'Advanced'] : s.profile.level === 'intermediate' ? ['Intermediate', 'Beginner', 'Advanced'] : ['Advanced', 'Intermediate', 'Beginner'];
  const ordered = [
    ...fromWeak.map((id) => LESSONS.find((l) => l.id === id)!).filter(Boolean),
    ...[...LESSONS].sort((a, b) => levelOrder.indexOf(a.level) - levelOrder.indexOf(b.level)),
  ];
  const seen = new Set<string>();
  return ordered.filter((l) => !done.has(l.id) && !seen.has(l.id) && seen.add(l.id)).slice(0, count);
}

// ---------------- Learning path ----------------
export interface PathItem { kind: 'lesson' | 'puzzles' | 'opening' | 'play'; id: string; label: string; to: string; done: boolean }
export interface PathUnit { id: string; title: string; description: string; items: PathItem[]; progress: number; unlocked: boolean; unlockHint: string }

const themeDone = (s: S, theme: string) => {
  const st = themeStats(s.attempts).find((x) => x.theme === theme);
  const total = puzzles.filter((p) => p.themes.includes(theme)).length;
  return Boolean(st && st.solved >= Math.min(2, total) && st.accuracy >= 60);
};

const UNITS: { id: string; title: string; description: string; lessons: string[]; themes: string[]; openings: string[]; bot?: string; unlockRating: number }[] = [
  { id: 'u1', title: 'Foundations', description: 'Opening principles, development and basic checkmates.', lessons: ['opening-principles', 'piece-development', 'checkmating-techniques'], themes: ['mateIn1'], openings: [], bot: 'b400', unlockRating: 0 },
  { id: 'u2', title: 'The Tactical Eye', description: 'Forks, pins, skewers, discovered attacks and king safety.', lessons: ['tactical-patterns', 'king-safety'], themes: ['fork', 'pin', 'skewer', 'discoveredAttack'], openings: [], unlockRating: 900 },
  { id: 'u3', title: 'Opening Toolkit', description: 'Centre control and a first repertoire for both colours.', lessons: ['center-control'], themes: ['opening'], openings: ['italian', 'london', 'caro-kann'], bot: 'i800', unlockRating: 1000 },
  { id: 'u4', title: 'Calculation', description: 'Forcing lines, candidate moves and multi-move combinations.', lessons: ['calculation', 'candidate-moves'], themes: ['mateIn2', 'mateIn3', 'deflection', 'removingTheDefender'], openings: [], unlockRating: 1150 },
  { id: 'u5', title: 'Endgame Essentials', description: 'Active king, opposition and pawn breakthroughs.', lessons: ['endgame-fundamentals', 'king-pawn-endgames'], themes: ['endgame', 'defensiveMove'], openings: [], unlockRating: 1250 },
  { id: 'u6', title: 'Strategy', description: 'Pawn structures, piece activity and positional play.', lessons: ['positional-play', 'pawn-structures', 'piece-activity'], themes: ['doubleAttack'], openings: ['queens-gambit', 'french'], bot: 'a1200', unlockRating: 1400 },
  { id: 'u7', title: 'Mastery', description: 'Planning, rook endgames and sharp openings.', lessons: ['planning', 'rook-endgames'], themes: [], openings: ['ruy-lopez', 'sicilian-najdorf', 'kings-indian'], bot: 'a1500', unlockRating: 1600 },
];

export function learningPath(s: S): PathUnit[] {
  const out: PathUnit[] = [];
  let prevProgress = 100;
  for (const u of UNITS) {
    const items: PathItem[] = [
      ...u.lessons.map((id) => ({ kind: 'lesson' as const, id, label: LESSONS.find((l) => l.id === id)?.title ?? id, to: `/academy/${id}`, done: Boolean(s.lessons[id]) })),
      ...u.themes.map((t) => ({ kind: 'puzzles' as const, id: t, label: `${themeLabel(t)} puzzles`, to: `/puzzles?theme=${t}`, done: themeDone(s, t) })),
      ...u.openings.map((id) => ({ kind: 'opening' as const, id, label: OPENINGS.find((o) => o.id === id)?.name ?? id, to: `/openings/${id}`, done: (s.openings[id]?.bestAccuracy ?? 0) >= 80 })),
      ...(u.bot ? [{ kind: 'play' as const, id: u.bot, label: `נצחו את בוט ${u.bot.slice(1)}`, to: `/play?level=${u.bot}`, done: s.games.some((g) => g.outcome === 'win' && g.botElo >= Number(u.bot!.slice(1))) }] : []),
    ];
    const progress = Math.round((items.filter((i) => i.done).length / items.length) * 100);
    const unlocked = out.length === 0 || prevProgress >= 60 || s.puzzleRating >= u.unlockRating;
    out.push({ ...u, items, progress, unlocked, unlockHint: `Complete 60% of the previous unit or reach puzzle rating ${u.unlockRating}.` });
    prevProgress = progress;
  }
  return out;
}

export function nextStep(s: S): PathItem | null {
  for (const u of learningPath(s)) if (u.unlocked) { const i = u.items.find((x) => !x.done); if (i) return i; }
  return null;
}
