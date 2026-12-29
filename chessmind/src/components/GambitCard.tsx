import { Cpu } from 'lucide-react';
import { Card, Badge } from './ui';
import { GAMBIT_INFO } from '../data/gambits';
import { gambitEval, gambitVerdict, VERDICT_HE, fmtPawns } from '../data/gambit-verdict';
import { openingById } from '../data/openings';

/** Engine verdict for a gambit: only numbers measured by scripts/eval-gambits.ts are shown. */
export function GambitCard({ id, lang }: { id: string; lang: 'he' | 'en' }) {
  const info = GAMBIT_INFO[id];
  const ev = gambitEval(id);
  const verdict = gambitVerdict(id);
  const o = openingById(id);
  if (!info || !o) return null;
  const who = info.by === 'w' ? 'הלבן' : 'השחור';
  const offerNo = Math.floor(info.ply / 2) + 1;
  const offerSan = `${offerNo}${info.ply % 2 ? '...' : '.'}${o.main.moves[info.ply]}`;
  if (lang === 'en') {
    return (
      <Card>
        <div className="flex items-center gap-2 text-white"><Cpu className="h-4 w-4 text-jade-400" /><b>Gambit by {info.by === 'w' ? 'White' : 'Black'}</b> · offer: <span dir="ltr" className="font-mono">{offerSan}</span></div>
        {ev ? <p className="mt-2 text-sm text-ink-300">Stockfish (depth {ev.depth}), from the gambiteer's side: after the offer {fmtPawns(ev.offered)}{ev.accepted !== null ? `, after it is accepted ${fmtPawns(ev.accepted)}` : ''}, end of the main line {fmtPawns(ev.end)}.</p>
          : <p className="mt-2 text-sm text-ink-400">Not measured with the engine yet.</p>}
      </Card>
    );
  }
  return (
    <Card className="border-jade-500/20">
      <div className="flex flex-wrap items-center gap-2">
        <Cpu className="h-4 w-4 text-jade-400" />
        <b className="text-white">גמביט של {who}</b>
        <span className="text-sm text-ink-300">· החומר מוצע במהלך <span dir="ltr" className="font-mono text-ink-100">{offerSan}</span></span>
        {verdict && <Badge tone={VERDICT_HE[verdict].tone}>{VERDICT_HE[verdict].label}</Badge>}
      </div>
      {ev && verdict ? (
        <>
          <p className="mt-2 text-sm text-ink-200">{VERDICT_HE[verdict].text}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[['אחרי ההצעה', ev.offered], ['אחרי שהחומר נלקח', ev.accepted], ['בסוף הקו הראשי', ev.end]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-ink-850 p-2">
                <div className="text-[11px] text-ink-400">{l}</div>
                <div className="font-mono text-lg text-white" dir="ltr">{v === null ? '—' : fmtPawns(v as number)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-ink-400">הערכות אמיתיות של Stockfish בעומק {ev.depth}, ביחידות של רגלי, מהצד של {who} (פלוס = טוב ל{who}). זו הערכה של משחק מושלם — ברמה שלנו, יוזמה וטריקים שווים הרבה יותר.</p>
        </>
      ) : <p className="mt-2 text-sm text-ink-400">הגמביט עוד לא נמדד עם המנוע.</p>}
    </Card>
  );
}
