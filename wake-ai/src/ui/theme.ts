import { useColorScheme } from 'react-native';
import { strings } from '../i18n';
import { useStore } from '../services/store';

const dark = {
  bg: '#080B16', card: '#11162A', raised: '#1A2140', line: '#252D50', text: '#F1F3FF', dim: '#9CA6CB', faint: '#6C769E',
  violet: '#8F7DFF', blue: '#4C8DFF', cyan: '#45D3EA', good: '#4FDDA0', warn: '#FFB85C', bad: '#FF7285', onAccent: '#FFFFFF', button: '#6D5BF2',
  glow: ['#2A2168', '#12204F', '#080B16'] as const, isDark: true,
};
export type Theme = Omit<typeof dark, 'glow'> & { glow: readonly [string, string, string] };
const light: Theme = {
  bg: '#F5F6FC', card: '#FFFFFF', raised: '#EBEEFA', line: '#DBE0F2', text: '#12162B', dim: '#545E85', faint: '#7A83A8',
  violet: '#5E49E0', blue: '#2467E0', cyan: '#0A7F99', good: '#0E8055', warn: '#9A5B00', bad: '#C72F47', onAccent: '#FFFFFF', button: '#5E49E0',
  glow: ['#DCD6FF', '#DCE8FF', '#F5F6FC'], isDark: false,
};

export function useTheme(): Theme {
  const system = useColorScheme();
  const { prefs } = useStore();
  const mode = prefs.theme === 'system' ? system : prefs.theme;
  return mode === 'light' ? light : dark;
}
export const useT = () => strings(useStore().prefs.language);

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };
export const radius = { s: 10, m: 16, l: 24, full: 999 };
