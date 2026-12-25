import { en } from './en';
import { he } from './he';
export type { Strings } from './en';
export type Lang = 'en' | 'he';
export const strings = (lang: Lang) => (lang === 'he' ? he : en);
