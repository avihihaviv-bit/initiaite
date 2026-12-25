import Svg, { Circle, Path } from 'react-native-svg';

const P = {
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  alarm: 'M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10.5V14l2.5 1.5M4 6.5L7 4M20 6.5L17 4',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  chart: 'M5 20V11M12 20V4M19 20v-6',
  spark: 'M12 3c.6 5 3.5 8 9 9-5.500 1-8.400 4-9 9-.6-5-3.500-8-9-9 5.500-1 8.400-4 9-9z',
  plus: 'M12 5v14M5 12h14', check: 'M5 12.500l4.500 4.500L19 7.500', close: 'M6 6l12 12M18 6L6 18',
  forward: 'M9 5l7 7-7 7', backward: 'M15 5l-7 7 7 7',
  trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  flame: 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0C7 11 8.500 10 9 8c1.500.5 2.500 1.500 3 3 .8-2.500.8-5 0-8z',
  shield: 'M12 3l7 3v5c0 5-3 8.500-7 10-4-1.500-7-5-7-10V6z', warning: 'M12 4l9 16H3zM12 10v4M12 17v.1',
  play: 'M8 5l11 7-11 7z', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21',
  send: 'M12 20V5M6 11l6-6 6 6', camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', history: 'M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 1.500',
  math: 'M4 7h6M7 4v6M14 7h6M5 15l4 4M9 15l-4 4M14 15.500h6M14 18.500h6', memory: 'M4 4h7v7H4zM13 13h7v7h-7zM16.500 4v7M13 7.500h7M4 16.500h7',
  pushups: 'M3 18h18M5 15l10-4 4 4M15 11l1 4M18.500 8.500a1.500 1.500 0 1 0 0-.1', squats: 'M12 5a1.500 1.500 0 1 0 0-.1M12 8l-3 5h6l-1 7M9 13l-1 1M12 9l5 1',
  shake: 'M8 4h8v16H8zM4 8v8M20 8v8', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 20h2',
  voice: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4', head: 'M12 4a5 5 0 0 0-5 5v2a5 5 0 0 0 10 0V9a5 5 0 0 0-5-5zM4 20c1-3 4-4 8-4s7 1 8 4', custom: 'M12 3c.6 5 3.500 8 9 9-5.500 1-8.400 4-9 9-.6-5-3.500-8-9-9 5.500-1 8.400-4 9-9z', none: 'M12 4v8M7 7a7 7 0 1 0 10 0',
} as const;
export type IconName = keyof typeof P;
export const Icon = ({ name, size = 22, color, fill }: { name: IconName; size?: number; color: string; fill?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d={P[name]} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill={fill ? color : 'none'} />
  </Svg>
);
/** Clock ring whose opening holds a spark. */
export const Logo = ({ size = 72, ring, ink }: { size?: number; ring: string; ink: string }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
    <Path d="M62.400 19.400A33 33 0 1 0 80.600 37.600" stroke={ring} strokeWidth={7} strokeLinecap="round" />
    <Path d="M50 50V31M50 50l-13.500 8" stroke={ink} strokeWidth={6} strokeLinecap="round" />
    <Circle cx={50} cy={50} r={3} fill={ink} />
    <Path d="M76 11c1.200 9 4 11.800 13 13-9 1.200-11.800 4-13 13-1.200-9-4-11.800-13-13 9-1.200 11.800-4 13-13z" fill={ink} />
  </Svg>
);
