import { memo, useId, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { ClockFont, Wallpaper } from '../domain/types';
import { useStore } from '../services/store';

/** Original scenes, drawn in code: sharp on every screen, tiny, and available offline. Canvas is 100 × 200. */
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const wave = (y: number, a: number, k: number, phase: number) => `M-5 ${y} ${times(23, i => `L${i * 5} ${(y + Math.sin(i * k + phase) * a).toFixed(1)}`).join(' ')} L110 205 L-5 205 Z`;
const ridge = (seed: number, y: number, a: number, n = 11) => { const r = rng(seed); return `M-5 205 ${times(n + 1, i => `L${(i * 110 / n - 5).toFixed(1)} ${(y - r() * a * (i % 2 ? 1 : 0.35)).toFixed(1)}`).join(' ')} L110 205 Z`; };
const stars = (seed: number, n: number, bottom = 200) => { const r = rng(seed); return times(n, i => <Circle key={`s${i}`} cx={r() * 100} cy={r() * bottom} r={0.12 + r() ** 3 * 0.6} fill="#fff" opacity={0.35 + r() * 0.6} />); };
const glow = (cx: number, cy: number, r: number, color: string, o: number, key: string, id: string) => <G key={key}><Defs><RadialGradient id={`${id}${key}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={color} stopOpacity={o} /><Stop offset="1" stopColor={color} stopOpacity={0} /></RadialGradient></Defs><Ellipse cx={cx} cy={cy} rx={r} ry={r} fill={`url(#${id}${key})`} /></G>;

const SCENES: Record<string, { sky: string[]; draw: (id: string) => ReactNode }> = {
  nebula: { sky: ['#0A0A24', '#1B1250', '#0A1230'], draw: id => <>{glow(25, 60, 60, '#7B4DFF', 0.6, 'a', id)}{glow(85, 95, 55, '#2F7DFF', 0.5, 'b', id)}{glow(45, 150, 50, '#1FC8DB', 0.32, 'c', id)}{glow(70, 35, 30, '#FF5FA8', 0.25, 'd', id)}{stars(3, 110)}</> },
  sunrise: { sky: ['#20235F', '#A6487F', '#FF9A5C', '#FFD48A'], draw: id => <>{glow(50, 138, 60, '#FFE9B0', 0.9, 'a', id)}<Circle cx={50} cy={138} r={13} fill="#FFF3CF" /><Path d={ridge(5, 152, 16)} fill="#5B2A5C" /><Path d={ridge(9, 168, 14)} fill="#341A44" /><Path d={ridge(12, 184, 10)} fill="#1C1030" /></> },
  ocean: { sky: ['#0B1E3F', '#14578A', '#38A3B8'], draw: id => <>{glow(70, 45, 40, '#D9F6FF', 0.55, 'a', id)}{times(6, i => <Path key={i} d={wave(100 + i * 17, 2.4, 0.55, i * 1.7)} fill={['#1A7FA0', '#156C93', '#115A82', '#0D4970', '#0A395C', '#072A48'][i]} opacity={0.92} />)}</> },
  mountains: { sky: ['#0F1D45', '#3A4F96', '#C7A3C9'], draw: id => <>{glow(75, 62, 40, '#FFE4D6', 0.6, 'a', id)}{stars(8, 30, 60)}<Path d={ridge(21, 118, 42, 7)} fill="#7C85BD" /><Path d={ridge(33, 140, 36, 8)} fill="#48538F" /><Path d={ridge(41, 164, 28, 9)} fill="#232C5B" /><Path d={ridge(55, 186, 14)} fill="#0E1433" /></> },
  forest: { sky: ['#0A2A2E', '#1F5A50', '#8DB48E'], draw: id => { const r = rng(15); return <>{glow(50, 85, 55, '#EAF7C8', 0.55, 'a', id)}{times(3, row => times(13, i => { const x = i * 9 - 4 + r() * 5, h = 34 + r() * 26 + row * 14, b = 158 + row * 24; return <Path key={`${row}${i}`} d={`M${x} ${b - h}L${x + 7} ${b}L${x - 7} ${b}Z`} fill={['#2F6B58', '#17463F', '#08241F'][row]} />; }))}<Rect y={156} width={100} height={26} fill="#17463F" opacity={0.6} /><Rect y={200} width={100} height={8} fill="#08241F" /></>; } },
  northern: { sky: ['#050B1E', '#0B2540', '#0E3B3F'], draw: id => <>{stars(23, 80, 130)}<Defs><LinearGradient id={`${id}n`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#6BFFB8" stopOpacity={0} /><Stop offset="0.6" stopColor="#49F0B0" stopOpacity={0.55} /><Stop offset="1" stopColor="#7B6BFF" stopOpacity={0} /></LinearGradient></Defs>{times(26, i => { const x = i * 4 - 2, y = 40 + Math.sin(i * 0.42) * 16; return <Rect key={i} x={x} y={y - 18} width={4.3} height={72 + Math.sin(i * 0.9) * 12} fill={`url(#${id}n)`} />; })}<Path d={ridge(61, 178, 16)} fill="#03101A" /></> },
  dunes: { sky: ['#2B2250', '#B4576A', '#F4A261'], draw: id => <>{glow(28, 78, 38, '#FFE0A6', 0.8, 'a', id)}<Circle cx={28} cy={78} r={8} fill="#FFEFD0" /><Path d="M-5 128C20 108 48 118 66 130S96 134 110 118V205H-5Z" fill="#D9824F" /><Path d="M-5 150C24 134 40 160 70 146S100 140 110 150V205H-5Z" fill="#A9573F" /><Path d="M-5 178C30 156 52 186 80 170S104 172 110 176V205H-5Z" fill="#6B2F35" /></> },
  city: { sky: ['#0A0E2A', '#232A66', '#7A4B8F'], draw: id => { const r = rng(77); return <>{stars(4, 40, 80)}{glow(50, 165, 70, '#FF9E7A', 0.4, 'a', id)}{times(2, row => times(12, i => { const x = i * 9 - 4, h = 34 + r() * (row ? 40 : 66), top = 200 - h - (row ? 0 : 14); return <G key={`${row}${i}`}><Rect x={x} y={top} width={8.4} height={h + 20} fill={row ? '#080B20' : '#1A1F4C'} />{times(Math.floor(h / 6), k => times(3, w => (r() > 0.55 ? <Rect key={`${k}${w}`} x={x + 1.2 + w * 2.3} y={top + 3 + k * 6} width={1.3} height={2.4} fill="#FFD98A" opacity={row ? 0.9 : 0.45} /> : null)))}</G>; }))}</>; } },
  rain: { sky: ['#141C2E', '#2C3E55', '#51687A'], draw: id => { const r = rng(31); return <>{glow(40, 40, 60, '#A9C3D8', 0.3, 'a', id)}{times(90, i => { const x = r() * 110, y = r() * 200, l = 4 + r() * 9; return <Line key={i} x1={x} y1={y} x2={x - l * 0.22} y2={y + l} stroke="#D8ECFF" strokeWidth={0.3} opacity={0.2 + r() * 0.45} />; })}{times(9, i => <Ellipse key={`e${i}`} cx={r() * 100} cy={176 + r() * 22} rx={3 + r() * 5} ry={0.8} stroke="#D8ECFF" strokeWidth={0.3} opacity={0.5} fill="none" />)}</>; } },
  stars: { sky: ['#03040F', '#0B1033', '#1B1F55'], draw: id => { const r = rng(91); return <>{times(5, i => glow(20 + i * 17, 150 - i * 28, 26, '#A9B4FF', 0.16, `m${i}`, id))}{stars(17, 190)}{times(60, i => { const k = r(); return <Circle key={`w${i}`} cx={10 + k * 82 + (r() - 0.5) * 16} cy={168 - k * 140 + (r() - 0.5) * 16} r={0.2 + r() * 0.25} fill="#fff" opacity={0.8} />; })}</>; } },
  moon: { sky: ['#0A1024', '#1C2650', '#3C3F78'], draw: id => <>{stars(6, 60, 150)}{glow(62, 58, 46, '#DDE3FF', 0.5, 'a', id)}<Circle cx={62} cy={58} r={17} fill="#F2F0E4" /><Circle cx={57} cy={53} r={3.4} fill="#D9D6C6" /><Circle cx={67} cy={62} r={4.6} fill="#DEDBCB" /><Circle cx={60} cy={67} r={2.2} fill="#D9D6C6" /><Path d="M-5 172C25 160 60 180 110 162V205H-5Z" fill="#10163A" /><Path d="M-5 186C30 176 70 194 110 180V205H-5Z" fill="#080C22" /></> },
  snow: { sky: ['#24406B', '#7EA3C9', '#E3EEF7'], draw: id => { const r = rng(12); return <>{glow(30, 50, 45, '#FFFFFF', 0.5, 'a', id)}<Path d={ridge(19, 140, 26, 8)} fill="#A9C2DC" /><Path d="M-5 160C28 146 62 170 110 152V205H-5Z" fill="#F4F9FD" />{times(5, i => { const x = 10 + i * 19 + r() * 6, b = 168 + r() * 8; return times(3, k => <Path key={`${i}${k}`} d={`M${x} ${b - 26 + k * 7}l${4 + k * 1.4} 10h${-8 - k * 2.8}Z`} fill="#3E6684" />); })}{times(70, i => <Circle key={`f${i}`} cx={r() * 100} cy={r() * 200} r={0.3 + r() * 0.8} fill="#fff" opacity={0.85} />)}</>; } },
  waves: { sky: ['#0E0B2B', '#1A1147', '#24104A'], draw: () => <>{times(16, i => <Path key={i} d={wave(40 + i * 10, 7 + Math.sin(i) * 3, 0.32, i * 0.5).split(' L110 205')[0]} stroke={['#8F7DFF', '#4C8DFF', '#45D3EA', '#C471F5'][i % 4]} strokeWidth={0.7} fill="none" opacity={0.35 + (i % 5) * 0.12} />)}</> },
  ember: { sky: ['#120606', '#3B0F12', '#8C2A16'], draw: id => { const r = rng(44); return <>{glow(50, 200, 85, '#FF7A2F', 0.75, 'a', id)}{times(70, i => { const y = r() ** 0.6 * 200; return <Circle key={i} cx={r() * 100} cy={y} r={0.2 + r() * 0.8} fill={r() > 0.5 ? '#FFC46B' : '#FF7A3C'} opacity={0.25 + y / 270} />; })}</>; } },
  mist: { sky: ['#3C4A63', '#8C9BB0', '#D8D9DC'], draw: id => <>{glow(66, 52, 34, '#FFF7E6', 0.8, 'a', id)}{times(5, i => <G key={i}><Path d={ridge(70 + i, 110 + i * 20, 26, 8)} fill={['#A3AFC0', '#8391A8', '#63738D', '#445470', '#26344E'][i]} /><Rect y={118 + i * 20} width={100} height={12} fill="#E6E9EE" opacity={0.18} /></G>)}</> },
  prism: { sky: ['#101226', '#1A1C3C', '#0D0F22'], draw: () => { const r = rng(52); return <>{times(9, y => times(5, x => { const a = x * 25 - 12, b = y * 25 - 12, col = ['#6D5BF2', '#4C8DFF', '#45D3EA', '#C05BF2', '#2F3A8C']; return <G key={`${x}${y}`}><Path d={`M${a} ${b}h25l-25 25Z`} fill={col[Math.floor(r() * 5)]} opacity={0.12 + r() * 0.5} /><Path d={`M${a + 25} ${b}v25h-25Z`} fill={col[Math.floor(r() * 5)]} opacity={0.08 + r() * 0.42} /></G>; }))}</>; } },
};
export const WALLPAPERS = Object.keys(SCENES);

const Scene = memo(function Scene({ name }: { name: string }) {
  const id = `w${useId().replace(/[^a-z0-9]/gi, '')}`, s = SCENES[name] ?? SCENES.nebula as (typeof SCENES)[string];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="xMidYMid slice">
      <Defs><LinearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">{s.sky.map((c, i) => <Stop key={c} offset={i / (s.sky.length - 1)} stopColor={c} />)}</LinearGradient></Defs>
      <Rect x={-60} y={-60} width={220} height={320} fill={`url(#${id}sky)`} />{s.draw(id)}
    </Svg>
  );
});

/** Fills its parent. A photo that is not on this device falls back to a built-in scene. */
export function Paper({ w, thumb }: { w: Wallpaper; thumb?: boolean }) {
  const { prefs } = useStore(), own = prefs['device.wallpapers'].find(x => `own:${x.id}` === w.image);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#080B16' }]}>
      {own ? <Image source={{ uri: own.uri }} blurRadius={thumb ? 0 : w.blur * 24} resizeMode="cover" style={{ position: 'absolute', width: `${w.zoom * 100}%`, height: `${w.zoom * 100}%`, left: `${-(w.zoom - 1) * w.x * 100}%`, top: `${-(w.zoom - 1) * w.y * 100}%` }} /> : <Scene name={w.image} />}
      {!thumb && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: w.dim }]} />}
    </View>
  );
}
export const clockStyle = (font: ClockFont, size: Wallpaper['size']) => {
  const fontSize = { m: 68, l: 88, xl: 112 }[size];
  return { fontSize, lineHeight: fontSize * 1.1, ...{ light: { fontWeight: '200' as const }, bold: { fontWeight: '800' as const }, serif: { fontFamily: 'serif', fontWeight: '400' as const }, mono: { fontFamily: 'monospace', fontWeight: '500' as const, letterSpacing: -4 } }[font] };
};
