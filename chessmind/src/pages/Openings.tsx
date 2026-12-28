import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { CheckCircle2, Search, Star, Cpu } from 'lucide-react';
import { OPENINGS, type Opening } from '../data/openings';
import { OPENINGS_HE, COURSE_ALL as COURSE_HE } from '../data/openings-he';
import { GAMBIT_INFO } from '../data/gambits';
import { gambitVerdict, gambitScore, VERDICT_HE, fmtPawns } from '../data/gambit-verdict';
import { PageHeader, Tabs, Badge, Progress } from '../components/ui';
import { BOARD_THEMES } from '../components/Board';
import { useProgress } from '../store/progress';

type Filter = 'all' | 'w' | 'b' | 'gambits';
type Level = 'all' | Opening['level'];
const LEVEL_HE: Record<Opening['level'], string> = { Beginner: 'מתחילים', Intermediate: 'בינוני', Advanced: 'מתקדם' };
const FAMILY_HE: Record<Opening['family'], string> = { 'Open games': 'פתיחות פתוחות', 'Semi-open': 'פתוחות למחצה', 'Closed games': 'פתיחות סגורות', 'Indian systems': 'מערכות הודיות', Flank: 'פתיחות אגף' };

function finalFen(o: Opening) {
  const c = new Chess();
  for (const m of o.main.moves.slice(0, 8)) c.move(m);
  return c.fen();
}
const order = (id: string) => { const i = COURSE_HE.indexOf(id); return i < 0 ? 999 : i; };
const RECOMMENDED = Object.entries(GAMBIT_INFO).filter(([, g]) => g.recommended).map(([id]) => id);

export default function Openings() {
  const [filter, setFilter] = useState<Filter>('all');
  const [level, setLevel] = useState<Level>('all');
  const [q, setQ] = useState('');
  const progress = useProgress((s) => s.openings);
  const theme = useProgress((s) => s.profile.boardTheme);
  const list = useMemo(() => OPENINGS
    .filter((o) => (filter === 'all' || (filter === 'gambits' ? !!GAMBIT_INFO[o.id] : o.side === filter && !GAMBIT_INFO[o.id])) && (level === 'all' || o.level === level))
    .filter((o) => !q.trim() || (OPENINGS_HE[o.id]?.name ?? '').includes(q.trim()) || o.name.toLowerCase().includes(q.trim().toLowerCase()) || o.eco.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => order(a.id) - order(b.id)), [filter, level, q]);
  const colors = BOARD_THEMES[theme] ?? BOARD_THEMES.green;
  const mastered = OPENINGS.filter((o) => progress[o.id]?.mastered).length;
  return (
    <div dir="rtl">
      <PageHeader eyebrow="מאמן פתיחות" title={`${OPENINGS.length} פתיחות וגמביטים — קורס מלא בעברית`}
        subtitle="לומדים את הקו הראשי מהלך אחר מהלך עם הסבר לכל מהלך חשוב, מכירים וריאציות ומלכודות, ואז מתרגלים לשחק את הקו מהזיכרון. כל המהלכים נבדקו כחוקיים, והקווים הראשיים נבדקו גם עם Stockfish."
        actions={<Tabs value={filter} onChange={setFilter} items={[{ value: 'all', label: 'הכול' }, { value: 'w', label: 'ללבן' }, { value: 'b', label: 'לשחור' }, { value: 'gambits', label: `גמביטים (${Object.keys(GAMBIT_INFO).length})` }]} />} />
      {filter === 'gambits' && !q && <GambitIntro onPick={() => undefined} />}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש פתיחה…" className="h-10 w-56 rounded-xl border border-ink-600 bg-ink-850 ps-9 pe-3 text-sm text-white placeholder:text-ink-400 focus:border-jade-500 focus:outline-none" />
        </div>
        {(['all', 'Beginner', 'Intermediate', 'Advanced'] as const).map((l) => (
          <button key={l} onClick={() => setLevel(l)} className={`h-10 rounded-xl border px-3 text-sm transition ${level === l ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300 hover:border-ink-400'}`}>
            {l === 'all' ? 'כל הרמות' : LEVEL_HE[l]}
          </button>
        ))}
        <span className="ms-auto text-sm text-ink-300">שלטתם ב־<b className="text-white">{mastered}</b> מתוך {OPENINGS.length}</span>
      </div>
      {list.length === 0 && <div className="card p-8 text-center text-ink-300">לא נמצאו פתיחות. נסו חיפוש אחר.</div>}
      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((o) => {
          const p = progress[o.id];
          const he = OPENINGS_HE[o.id];
          const n = order(o.id);
          return (
            <Link key={o.id} to={`/openings/${o.id}`} className="card lift group overflow-hidden transition hover:border-jade-500/40">
              <div className="pointer-events-none relative p-4 pb-0" dir="ltr">
                <Chessboard id={'op-' + o.id} position={finalFen(o)} arePiecesDraggable={false} boardOrientation={o.side === 'w' ? 'white' : 'black'} showBoardNotation={false} animationDuration={0}
                  customDarkSquareStyle={{ backgroundColor: colors.dark }} customLightSquareStyle={{ backgroundColor: colors.light }} customBoardStyle={{ borderRadius: '10px' }} />
                {n < 999 && !GAMBIT_INFO[o.id] && <span className="keep-white absolute end-6 top-6 rounded-lg bg-black/60 px-2 py-0.5 text-xs font-bold text-white backdrop-blur" dir="rtl">שיעור {n + 1}</span>}
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-[15px] font-semibold text-white group-hover:text-jade-300">{he?.name ?? o.name}</div>
                  {p?.mastered && <CheckCircle2 className="h-4 w-4 shrink-0 text-jade-400" />}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-400" dir="ltr">{o.name}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge>{o.eco}</Badge><Badge tone={o.side === 'w' ? 'neutral' : 'blue'}>{o.side === 'w' ? 'ללבן' : 'לשחור'}</Badge><Badge tone="green">{LEVEL_HE[o.level]}</Badge>{GAMBIT_INFO[o.id] && <GambitBadge id={o.id} />}</div>
                <p className="mt-2 line-clamp-2 text-xs text-ink-300">{he?.summary ?? o.summary}</p>
                <div className="mt-1 text-[11px] text-ink-400">{FAMILY_HE[o.family]}</div>
                {p && <div className="mt-3"><div className="mb-1 flex justify-between text-[11px] text-ink-400"><span>תרגול הכי טוב</span><span>{p.bestAccuracy}%</span></div><Progress value={p.bestAccuracy} /></div>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function GambitBadge({ id }: { id: string }) {
  const v = gambitVerdict(id);
  const s = gambitScore(id);
  return (
    <>
      <Badge tone="yellow">גמביט של {GAMBIT_INFO[id].by === 'w' ? 'הלבן' : 'השחור'}</Badge>
      {v && s !== undefined && <Badge tone={VERDICT_HE[v].tone}><Cpu className="h-3 w-3" />{VERDICT_HE[v].label} <span dir="ltr">({fmtPawns(s)})</span></Badge>}
    </>
  );
}

function GambitIntro({ onPick: _ }: { onPick: () => void }) {
  return (
    <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="card p-4 text-sm text-ink-200">
        <div className="mb-1 font-display text-base font-semibold text-white">מה זה גמביט?</div>
        <p>גמביט הוא פתיחה שבה צד אחד מקריב חומר (בדרך כלל רגלי) תמורת פיתוח מהיר, מרכז או התקפה. חלק מהגמביטים תקינים לגמרי, וחלק עובדים רק אם היריב טועה.</p>
        <p className="mt-2 text-ink-300">לכן כל גמביט כאן נמדד עם Stockfish: התגית מראה את ההערכה של המנוע אחרי שהחומר נלקח, מהצד של מי שהקריב. <b className="text-white">גמביט "לא תקין" עדיין שווה ללמוד</b> — כדי לדעת להעניש אותו כשמשחקים אותו נגדכם.</p>
      </div>
      <div className="card p-4">
        <div className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-white"><Star className="h-4 w-4 text-yellow-400" />מומלץ ללמוד קודם</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {RECOMMENDED.map((id) => (
            <Link key={id} to={`/openings/${id}`} className="rounded-xl border border-ink-700 bg-ink-850 p-3 transition hover:border-jade-500/50">
              <div className="text-sm font-semibold text-white">{OPENINGS_HE[id]?.name}</div>
              <div className="mt-0.5 text-xs text-ink-300">{GAMBIT_INFO[id].recommended}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
