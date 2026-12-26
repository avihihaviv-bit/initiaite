/** Bundled sounds, all synthesised by scripts/generate-assets.mjs. */
export const SOUND_GROUPS = {
  gentle: ['aurora', 'horizon', 'dawn', 'bowl', 'musicbox'],
  nature: ['rain', 'ocean', 'birds', 'brook'],
  loud: ['bells', 'beacon', 'siren', 'buzzer'],
  electronic: ['pulse', 'arcade', 'neon'],
} as const;
export type SoundGroup = keyof typeof SOUND_GROUPS;
export type SoundId = (typeof SOUND_GROUPS)[SoundGroup][number];
export const SOUND_IDS: readonly SoundId[] = Object.values(SOUND_GROUPS).flat();
