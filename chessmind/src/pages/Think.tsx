import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Brain, Calculator, SkipForward } from 'lucide-react';
import { PageHeader, Tabs, Button, Card } from '../components/ui';
import { ThinkDrill, CalcDrill } from '../components/ThinkDrill';
import type { PuzzleDef } from '../data/puzzles';
import { useProgress } from '../store/progress';
import { pickDrillPuzzle } from '../lib/training';

type Mode = 'think' | 'calc';

export default function Think() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'calc' ? 'calc' : 'think');
  const rating = useProgress((s) => s.puzzleRating);
  const results = useProgress((s) => s.thinkResults);
  const used = useMemo(() => new Set(results.filter((r) => r.kind === mode).map((r) => r.puzzleId)), [results, mode]);
  const [puzzle, setPuzzle] = useState<PuzzleDef | null>(() => pickDrillPuzzle(mode, rating, used));
  const [done, setDone] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => { const m = params.get('mode') === 'calc' ? 'calc' : 'think'; if (m !== mode) { setMode(m); setPuzzle(pickDrillPuzzle(m, rating, used)); setDone(false); } }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = (m = mode) => { setPuzzle(pickDrillPuzzle(m, rating, used, puzzle?.id)); setDone(false); setN((x) => x + 1); };

  const recent = results.filter((r) => r.kind === mode).slice(-10);
  const stat = (k: 'hanging' | 'threat' | 'checks') => recent.length ? `${recent.filter((r) => r[k]).length}/${recent.length}` : '—';

  return (
    <div dir="rtl">
      <PageHeader eyebrow="אימון חשיבה" title="חשוב כמו מאסטר" subtitle={mode === 'think' ? 'לא רק "מה המהלך" — אלא איך מגיעים אליו: סורקים סכנות, איומים ומהלכים כופים, ורק אז בוחרים. כל שלב נבדק.' : 'מחשבים וריאציה שלמה בראש, בלי להזיז כלים — ואז בודקים אותה מול הפתרון ו־Stockfish.'}
        actions={<Tabs value={mode} onChange={(m) => { setMode(m); next(m); }} items={[{ value: 'think', label: <span className="flex items-center gap-1"><Brain className="h-3.5 w-3.5" />תהליך חשיבה</span> }, { value: 'calc', label: <span className="flex items-center gap-1"><Calculator className="h-3.5 w-3.5" />חישוב וריאציות</span> }]} />} />
      {mode === 'think' && recent.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ink-800 px-3 py-1 text-ink-200">10 אחרונים · כלים בסכנה {stat('hanging')}</span>
          <span className="rounded-full bg-ink-800 px-3 py-1 text-ink-200">איום היריב {stat('threat')}</span>
          <span className="rounded-full bg-ink-800 px-3 py-1 text-ink-200">ספירת שחים {stat('checks')}</span>
        </div>
      )}
      {mode === 'calc' && recent.length > 0 && <div className="mb-4 text-xs text-ink-300">וריאציות נכונות ב־10 האחרונות: {recent.filter((r) => r.move === 'best').length}/{recent.length}</div>}
      {puzzle ? (
        <>
          {mode === 'think' ? <ThinkDrill key={puzzle.id + n} puzzle={puzzle} onDone={() => setDone(true)} /> : <CalcDrill key={puzzle.id + n} puzzle={puzzle} onDone={() => setDone(true)} />}
          <div className="mt-4 flex gap-2">
            <Button variant={done ? 'primary' : 'secondary'} icon={<SkipForward className="h-4 w-4" />} onClick={() => next()}>{done ? 'לעמדה הבאה' : 'דלגו לעמדה אחרת'}</Button>
          </div>
        </>
      ) : <Card>אין עמדות זמינות.</Card>}
      <Card className="mt-6 text-sm text-ink-300">
        <div className="mb-1 font-semibold text-white">למה זה חשוב?</div>
        ברמה של 300–1000 רוב המשחקים לא מוכרעים בגלל "לא ידעתי את המהלך" אלא בגלל "לא הסתכלתי": כלי שנשאר תלוי, איום שלא ראינו, שח שלא בדקנו. התרגיל הזה מאמן את הרגל הסריקה — אותה רשימה שמאסטרים עושים כמעט אוטומטית לפני כל מהלך.
      </Card>
    </div>
  );
}
