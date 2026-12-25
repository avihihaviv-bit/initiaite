export type Difficulty = 'easy' | 'medium' | 'hard';
export const CHALLENGE_KINDS = ['none', 'math', 'memory', 'pushups', 'squats', 'shake', 'qr', 'voice', 'head', 'custom'] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export type CustomStep =
  | { type: 'math'; expression: string }
  | { type: 'choice'; prompt: string; options: string[]; answerIndex: number }
  | { type: 'sequence'; symbols: string[]; showMs: number };
export interface CustomSpec { title: string; steps: CustomStep[] }

export interface ChallengeConfig {
  kind: ChallengeKind;
  difficulty: Difficulty;
  /** Reps, questions, rounds or shakes, depending on kind. */
  count: number;
  phrase?: string;
  spec?: CustomSpec;
}

export interface Alarm {
  id: string;
  label: string;
  hour: number;
  minute: number;
  /** 0 = Sunday. Empty means one-time, on `onceDate`. */
  days: number[];
  /** Local calendar date, YYYY-MM-DD. Only set for one-time alarms. */
  onceDate: string | null;
  enabled: boolean;
  soundId: string;
  gentle: boolean;
  vibrate: boolean;
  challenge: ChallengeConfig;
  snoozeMinutes: number;
  snoozeMax: number;
  createdAt: number;
  updatedAt: number;
}

export type WakeOutcome = 'completed' | 'missed' | 'skipped';
export interface WakeRecord {
  id: string;
  alarmId: string;
  label: string;
  /** When the alarm was due. */
  scheduledAt: number;
  /** When it was observed ringing; null when the OS gave us no signal. */
  rangAt: number | null;
  /** When the user finished the challenge: our only evidence of being awake. */
  dismissedAt: number | null;
  snoozes: number;
  outcome: WakeOutcome;
  challengeKind: ChallengeKind;
  challengeMs: number | null;
}
export interface ChallengeAttempt {
  id: string;
  wakeId: string | null;
  kind: ChallengeKind;
  startedAt: number;
  finishedAt: number;
  success: boolean;
  mistakes: number;
}
