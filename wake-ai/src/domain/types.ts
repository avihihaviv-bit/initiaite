export type Difficulty = 'easy' | 'medium' | 'hard';
export const CHALLENGE_KINDS = [
  'none', 'math', 'operator', 'series', 'memory', 'logic', 'typing', 'slide', 'reaction', 'stroop',
  'pushups', 'pullups', 'situps', 'squats', 'jacks', 'plank', 'steps', 'shake', 'photo', 'qr', 'voice', 'head', 'custom',
] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export type CustomStep =
  | { type: 'math'; expression: string }
  | { type: 'choice'; prompt: string; options: string[]; answerIndex: number }
  | { type: 'sequence'; symbols: string[]; showMs: number };
export interface CustomSpec { title: string; steps: CustomStep[] }

export interface ChallengeConfig {
  kind: ChallengeKind;
  difficulty: Difficulty;
  /** Reps, questions, rounds, seconds (plank) or shakes, depending on kind. */
  count: number;
  phrase?: string;
  spec?: CustomSpec;
  /** Which saved code or reference photo to match. The thing itself never leaves the device. */
  ref?: string;
}

/** Gentle sound before the main alarm. Scheduled separately, so the main alarm rings whatever happens to it. */
export interface PreAlarm {
  minutes: number;
  soundId: string;
  /** Starting volume, 0.02 to 0.5. */
  from: number;
  /** ramp: continuous, rising towards the main alarm. chimes: a short chime every `every` minutes. */
  mode: 'ramp' | 'chimes';
  every: number;
}
export type ClockFont = 'light' | 'bold' | 'serif' | 'mono';
export interface Wallpaper {
  /** Built-in id, or `file:`/`idb:` for the user's own picture. */
  image: string;
  /** 0 to 1. */
  dim: number;
  blur: number;
  /** Position of the visible part, 0 to 1, and zoom from 1 to 3. */
  x: number; y: number; zoom: number;
  font: ClockFont;
  size: 'm' | 'l' | 'xl';
  showChallenge: boolean;
}
/** Everything an alarm can do beyond ringing. Stored as one JSON column. */
export interface AlarmOptions {
  pre: PreAlarm | null;
  /** After the challenge, ring again to make sure: `times` alarms, `every` minutes apart. */
  follow: { every: number; times: number } | null;
  wallpaper: Wallpaper | null;
  /** Further challenges, done one after the other. */
  more: ChallengeConfig[];
  /** Timers, naps and follow-ups ring at an exact moment instead of a wall-clock time. */
  exactAt: number | null;
  /** Occurrences before this moment are skipped (skip once, holiday). */
  skipUntil: number | null;
  /** Removed once it has rung; not part of statistics. */
  temp: 'timer' | 'nap' | 'follow' | null;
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
  options: AlarmOptions;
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
