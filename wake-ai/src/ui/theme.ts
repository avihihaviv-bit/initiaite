import { useColorScheme } from 'react-native';
import { strings } from '../i18n';
import { useStore } from '../services/store';

const dark = {
  bg: '#000000', card: '#0F0F12', raised: '#1C1C21', line: '#2C2C33', text: '#F5F5F7', dim: '#A6A6B0', faint: '#85858F',
  violet: '#8F7DFF', blue: '#4C8DFF', cyan: '#45D3EA', good: '#4FDDA0', warn: '#FFB85C', bad: '#FF7285', onAccent: '#FFFFFF', button: '#6D5BF2',
  glow: ['#000000', '#000000', '#000000'] as const, isDark: true,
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
