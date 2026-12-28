// Choosing an opponent and game settings before a bot game.
import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Play as PlayIcon, Shuffle } from 'lucide-react';
import { BotFace, BOT_FACE, PieceImg } from './PieceImg';
import { Button, Notice } from './ui';
import { TIME_CONTROLS, type TimeControl } from './Clock';
import { BOT_LEVELS, BOT_STYLES, type BotLevel, type BotStyle } from '../lib/engine';
import { BOT_SECONDS, type ActiveGame, type BotSeconds } from '../lib/activegame';

export interface Aids { guard: boolean; danger: boolean; setGuard: (v: boolean) => void; setDanger: (v: boolean) => void }

export function Seg<T extends string | number>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { v: T; l: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-ink-850 p-1">
      {items.map((i) => <button key={i.v} type="button" role="radio" aria-checked={value === i.v} onClick={() => onChange(i.v)} className={clsx('flex h-10 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1 text-[13px] font-medium transition-colors', value === i.v ? 'bg-ink-600 text-white' : 'text-ink-300 hover:text-white')}>{i.l}</button>)}
    </div>
  );
}
export const PacePicker = ({ pace, setPace }: { pace: BotSeconds; setPace: (s: BotSeconds) => void }) =>
  <Seg label="כמה זמן הבוט חושב" value={pace} onChange={setPace} items={BOT_SECONDS.map((s) => ({ v: s, l: `${s} שנ׳` }))} />;

export function Toggle({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex w-full items-center gap-3 py-1.5 text-start">
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-white">{title}</span><span className="block text-xs leading-5 text-ink-300">{text}</span></span>
      <span dir="ltr" className={clsx('flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors', on ? 'bg-[#81b64c]' : 'bg-ink-500')}><span className={clsx('h-5 w-5 rounded-full bg-[#fff] shadow transition-transform', on && 'translate-x-5')} /></span>
    </button>
  );
}
export const TrainingAids = ({ aids }: { aids: Aids }) => (
  <div>
    <Toggle on={aids.guard} set={aids.setGuard} title="שומר טעויות" text="אזהרה לפני מהלך שמפסיד כלי או מאפשר מט" />
    <Toggle on={aids.danger} set={aids.setDanger} title="כלים בסכנה" text="סימון אדום על כלים שלכם שאפשר לקחת" />
  </div>
);
export const ClockPicker = ({ tc, setTc }: { tc: TimeControl; setTc: (t: TimeControl) => void }) =>
  <Seg label="שעון" value={tc.id} onChange={(id) => setTc(TIME_CONTROLS.find((x) => x.id === id)!)} items={TIME_CONTROLS.map((x) => ({ v: x.id, l: x.base ? <span dir="ltr">{x.id}</span> : 'ללא' }))} />;

interface Props {
  level: BotLevel; setLevel: (l: BotLevel) => void; style: BotStyle; setStyle: (s: BotStyle) => void;
  color: 'w' | 'b' | 'random'; setColor: (c: 'w' | 'b' | 'random') => void; tc: TimeControl; setTc: (t: TimeControl) => void;
  pace: BotSeconds; setPace: (s: BotSeconds) => void; aids: Aids; customStart: boolean;
  onStart: () => void; saved: ActiveGame | null; onResume: () => void;
}

export function BotLobby(p: Props) {
  const bot = BOT_LEVELS[p.level];
  return (
    <div dir="rtl" className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(270px,340px)]">
      <div className="min-w-0 space-y-4">
        {p.saved && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-ink-800 p-3">
            <BotFace level={p.saved.level as BotLevel} className="h-11 w-11" />
            <div className="min-w-0 flex-1"><div className="font-semibold text-white">יש לכם משחק פתוח</div><div className="text-sm text-ink-300">נגד בוט {BOT_LEVELS[p.saved.level as BotLevel].label}, אחרי {Math.ceil(p.saved.moves.length / 2)} מהלכים</div></div>
            <Button variant="secondary" onClick={p.onResume}>המשך משחק</Button>
          </div>
        )}
        <section className="keep-white relative isolate flex min-h-[230px] flex-col items-start justify-end overflow-hidden rounded-3xl p-5 text-white transition-colors duration-300 sm:p-7" style={{ background: BOT_FACE[p.level].color }}>
          <PieceImg key={p.level} code={BOT_FACE[p.level].piece} className="lobby-piece" />
          <h1 className="font-display text-3xl font-semibold leading-tight text-[#fff] sm:text-4xl">בוט {bot.label}</h1>
          <p className="mt-1 max-w-[17rem] text-[15px] leading-6 text-[#fff]">{bot.blurb}</p>
          <button type="button" onClick={p.onStart} className="mt-4 flex h-12 items-center gap-2 rounded-xl bg-[#fff] px-6 text-base font-bold text-[#15191a] shadow-lg transition active:scale-[.97]"><PlayIcon className="h-4 w-4 rotate-180 fill-current" />התחילו משחק</button>
        </section>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="radiogroup" aria-label="בחירת יריב">
          {(Object.keys(BOT_LEVELS) as BotLevel[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={p.level === k} aria-label={`בוט ${BOT_LEVELS[k].label}`} onClick={() => p.setLevel(k)} className={clsx('flex flex-col items-center gap-1 rounded-2xl p-2 transition', p.level === k ? 'bg-ink-700 ring-2 ring-[#81b64c]' : 'hover:bg-ink-800')}>
              <BotFace level={k} className="h-12 w-12" /><span className="text-sm font-semibold tabular-nums text-white">{BOT_LEVELS[k].approxElo}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        {p.customStart && <Notice tone="info">המשחק יתחיל מהעמדה שבחרתם בניתוח.</Notice>}
        <Field label="הצבע שלכם"><Seg label="הצבע שלכם" value={p.color} onChange={p.setColor} items={[{ v: 'w', l: <><PieceImg code="wK" className="h-6 w-6" />לבן</> }, { v: 'random', l: <><Shuffle className="h-4 w-4" />אקראי</> }, { v: 'b', l: <><PieceImg code="bK" className="h-6 w-6" />שחור</> }]} /></Field>
        <Field label="כמה זמן הבוט חושב"><PacePicker pace={p.pace} setPace={p.setPace} /></Field>
        <Field label="שעון"><ClockPicker tc={p.tc} setTc={p.setTc} />
          {p.tc.base > 0 && <p className="mt-1.5 text-xs text-ink-300">עם שעון הבוט משחק מהר יותר כשנשאר לו מעט זמן.</p>}</Field>
        {!bot.elo && <Field label="סגנון"><Seg label="סגנון" value={p.style} onChange={p.setStyle} items={(Object.keys(BOT_STYLES) as BotStyle[]).map((k) => ({ v: k, l: BOT_STYLES[k].he }))} /><p className="mt-1.5 text-xs text-ink-300">{BOT_STYLES[p.style].blurb}</p></Field>}
        <TrainingAids aids={p.aids} />
        <p className="text-xs leading-5 text-ink-300">Stockfish מעריך כל מהלך של הבוטים. הדירוגים משוערים, ומשחק עם רמזים או אזהרות נשמר עם סימון "בעזרה".</p>
      </div>
    </div>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <div><div className="mb-1.5 text-sm font-medium text-ink-200">{label}</div>{children}</div>;
