import type { ChallengeConfig } from '../../domain/types';

export interface ChallengeProps {
  config: ChallengeConfig;
  onDone: (mistakes: number) => void;
  /** Called whenever the user makes a real effort; turns the alarm down for a while. 0 = silent, for the microphone. */
  active: (level?: number) => void;
}
