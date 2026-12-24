import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Download, Copy, LineChart, Bot, Users, Check } from 'lucide-react';
import { PageHeader, Card, Button, Tabs, Empty } from '../components/ui';
import { GameReviewView } from '../components/GameReview';
import { useProgress, type GameRecord } from '../store/progress';
import { detectOpening } from '../lib/opening-detect';

type Filter = 'all' | 'bots' | 'friends';
const OUT: Record<GameRecord['outcome'], { he: string; cls: string }> = {
  win: { he: 'ניצחון', cls: 'bg-jade-500/15 text-jade-200' }, loss: { he: 'הפסד', cls: 'bg-red-500/15 text-red-200' },
  draw: { he: 'תיקו', cls: 'bg-ink-700 text-ink-200' }, abandoned: { he: 'לא הסתיים', cls: 'bg-ink-800 text-ink-400' },
};

export default function Games() {
  const games = useProgress((s) => s.games);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<GameRecord | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const list = games.filter((g) => filter === 'all' || (filter === 'friends' ? Boolean(g.friend) : !g.friend));

  // Results per opponent, from the saved games only.
  const perOpp = useMemo(() => {
    const m = new Map<string, { w: number; d: number; l: number; acc: number[] }>();
    for (const g of games) {
      if (g.outcome === 'abandoned') continue;
      const k = g.friend ? `חבר: ${g.friend}` : g.bot.split(' · ')[0];
      const e = m.get(k) ?? { w: 0, d: 0, l: 0, acc: [] };
      if (g.outcome === 'win') e.w++; else if (g.outcome === 'draw') e.d++; else e.l++;
      if (g.accuracy !== undefined) e.acc.push(g.accuracy);
      m.set(k, e);
    }
    return [...m.entries()].sort((a, b) => b[1].w + b[1].d + b[1].l - (a[1].w + a[1].d + a[1].l));
  }, [games]);

  if (open) return (
    <div dir="rtl">
      <PageHeader eyebrow="היסטוריית משחקים" title={`${open.userColor === 'w' ? 'אתם (לבן)' : 'אתם (שחור)'} נגד ${open.friend ?? open.bot}`} subtitle={new Date(open.ts).toLocaleString('he-IL')} actions={<Button onClick={() => setOpen(null)}>חזרה לרשימה</Button>} />
      <GameReviewView sanMoves={open.sanMoves} startFen={open.startFen} userColor={open.userColor} orientation={open.userColor === 'w' ? 'white' : 'black'}
        onReviewed={(r) => useProgress.getState().updateGame(open.id, { accuracy: r.accuracy[open.userColor], blunders: r.counts[open.userColor].blunder, mistakes: r.counts[open.userColor].mistake })} />
    </div>
  );

  const download = (g: GameRecord) => {
    const blob = new Blob([g.pgn], { type: 'application/x-chess-pgn' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `chessmind-${new Date(g.ts).toISOString().slice(0, 10)}-${g.id}.pgn`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div dir="rtl">
      <PageHeader eyebrow="היסטוריה" title="המשחקים שלי" subtitle="כל משחק נגד בוט או חבר נשמר כאן. אפשר לנתח שוב, להעתיק PGN או להוריד קובץ." actions={<Tabs value={filter} onChange={setFilter} items={[{ value: 'all', label: 'הכל' }, { value: 'bots', label: <span className="flex items-center gap-1"><Bot className="h-3.5 w-3.5" />בוטים</span> }, { value: 'friends', label: <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />חברים</span> }]} />} />
      {perOpp.length > 0 && (
        <Card className="mb-4">
          <div className="mb-2 font-display text-lg font-semibold text-white">תוצאות לפי יריב</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {perOpp.map(([k, e]) => {
              const n = e.w + e.d + e.l;
              return (
                <div key={k} className="rounded-xl bg-ink-850 p-3 text-sm">
                  <div className="flex items-center justify-between"><span className="truncate font-medium text-white">{k}</span><span className="text-xs text-ink-400">{n} משחקים</span></div>
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-ink-700">
                    <span className="bg-jade-500" style={{ width: `${(e.w / n) * 100}%` }} /><span className="bg-ink-400" style={{ width: `${(e.d / n) * 100}%` }} /><span className="bg-red-500" style={{ width: `${(e.l / n) * 100}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-ink-300">{e.w} נ · {e.d} ת · {e.l} ה{e.acc.length ? ` · דיוק ממוצע ${Math.round(e.acc.reduce((a, b) => a + b, 0) / e.acc.length)}%` : ''}</div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
      {list.length === 0 ? <Empty title="עוד אין משחקים כאן" action={<div className="flex gap-2"><Button to="/play">שחקו נגד בוט</Button><Button variant="secondary" to="/friends">שחקו עם חבר</Button></div>}>משחקים נשמרים אוטומטית כשהם נגמרים.</Empty> : (
        <ul className="space-y-2">
          {list.map((g) => {
            const op = g.startFen ? null : detectOpening(g.sanMoves);
            return (
              <li key={g.id} className="card flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={clsx('rounded-full px-2 py-0.5 text-xs font-semibold', OUT[g.outcome].cls)}>{OUT[g.outcome].he}</span>
                    <b className="text-white">{g.friend ? `נגד ${g.friend}` : `נגד ${g.bot}`}</b>
                    <span className="text-xs text-ink-400">{g.userColor === 'w' ? 'לבן' : 'שחור'} · {Math.ceil(g.sanMoves.length / 2)} מהלכים · {new Date(g.ts).toLocaleDateString('he-IL')}</span>
                    {g.assists && <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-200">בעזרה</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-400">{op ? `📖 ${op.name}` : ''}{g.accuracy !== undefined ? ` · דיוק ${g.accuracy}%` : ''}{g.blunders !== undefined ? ` · ${g.blunders} טעויות גסות` : ''}</div>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" icon={<LineChart className="h-3.5 w-3.5" />} onClick={() => setOpen(g)}>{g.accuracy !== undefined ? 'ניתוח' : 'נתחו'}</Button>
                  <Button size="sm" variant="secondary" icon={copied === g.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={() => navigator.clipboard?.writeText(g.pgn).then(() => { setCopied(g.id); setTimeout(() => setCopied(null), 1500); })}>PGN</Button>
                  <Button size="sm" variant="ghost" aria-label="הורדת קובץ PGN" icon={<Download className="h-3.5 w-3.5" />} onClick={() => download(g)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
