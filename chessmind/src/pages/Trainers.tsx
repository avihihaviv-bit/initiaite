import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { Chess } from 'chess.js';
import { Grid3x3, Route as RouteIcon, Eye, CalendarDays, RotateCcw } from 'lucide-react';
import { PageHeader, Tabs, Card, Button, Notice } from '../components/ui';
import { Board } from '../components/Board';
import { PuzzleSolver } from '../components/PuzzleSolver';
import { allPuzzles } from '../lib/training';
import { randomSquare, knightTask, knightFen, knightMoves, knightDistance, hangingQuiz, dailyIndex } from '../lib/trainers';
import { PIECE_HE } from '../lib/scan';
import { dayKey } from '../store/progress';
import { playSound } from '../lib/sound';

type Tab = 'daily' | 'coords' | 'knight' | 'hanging';
const TABS: Tab[] = ['daily', 'coords', 'knight', 'hanging'];
const best = (k: string) => Number(localStorage.getItem('cm-best-' + k) ?? 0);
const setBest = (k: string, v: number) => { if (v > best(k)) localStorage.setItem('cm-best-' + k, String(v)); };

export default function Trainers() {
  const [params] = useSearchParams();
  const initial = params.get('t') as Tab;
  const [tab, setTab] = useState<Tab>(TABS.includes(initial) ? initial : 'daily');
  useEffect(() => { const t = params.get('t') as Tab; if (TABS.includes(t)) setTab(t); }, [params]);
  return (
    <div dir="rtl">
      <PageHeader eyebrow="מאמנים קצרים" title="אימוני ראייה ומהירות" subtitle="תרגילים של דקה–שתיים שבונים את הבסיס: לראות את הלוח, לזהות כלים בסכנה ולהזיז פרש בלי לחשוב."
        actions={<Tabs value={tab} onChange={setTab} items={[
          { value: 'daily', label: <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />חידת היום</span> },
          { value: 'coords', label: <span className="flex items-center gap-1"><Grid3x3 className="h-3.5 w-3.5" />קואורדינטות</span> },
          { value: 'knight', label: <span className="flex items-center gap-1"><RouteIcon className="h-3.5 w-3.5" />מסלול פרש</span> },
          { value: 'hanging', label: <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" />מה תלוי?</span> },
        ]} />} />
      {tab === 'daily' && <Daily />}
      {tab === 'coords' && <Coords />}
      {tab === 'knight' && <Knight />}
      {tab === 'hanging' && <Hanging />}
    </div>
  );
}

const boardWrap = { maxWidth: 'min(100%, max(320px, calc(100dvh - 260px)))' };

function Daily() {
  const day = dayKey();
  const p = allPuzzles[dailyIndex(day, allPuzzles.length)];
  const key = 'cm-daily-' + day;
  const [done, setDone] = useState<string | null>(() => localStorage.getItem(key));
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-300">חידה אחת ביום, זהה לכל מי שמשתמש באפליקציה היום ({new Date().toLocaleDateString('he-IL')}). אפשר לשלוח לחבר ולהשוות.</p>
      {done && <Notice tone={done === '1' ? 'success' : 'info'}>{done === '1' ? 'פתרתם את חידת היום! חזרו מחר לחידה חדשה.' : 'ניסיתם את חידת היום. אפשר לנסות שוב — חידה חדשה מחר.'}</Notice>}
      <PuzzleSolver key={p.id} puzzle={p} onResult={(ok) => { if (!done) { localStorage.setItem(key, ok ? '1' : '0'); setDone(ok ? '1' : '0'); } }} />
    </div>
  );
}

function Coords() {
  const [side, setSide] = useState<'white' | 'black'>('white');
  const [run, setRun] = useState<{ end: number; score: number; miss: number } | null>(null);
  const [target, setTarget] = useState(randomSquare());
  const [flash, setFlash] = useState<{ sq: string; ok: boolean } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [record, setRecord] = useState(() => best('coords-' + side));
  useEffect(() => { setRecord(best('coords-' + side)); }, [side]);
  useEffect(() => { if (!run) return; const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, [run]);
  const left = run ? Math.max(0, Math.ceil((run.end - now) / 1000)) : 30;
  const over = Boolean(run && left === 0);
  useEffect(() => { if (over && run) { setBest('coords-' + side, run.score); setRecord(best('coords-' + side)); playSound('end'); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (sq: string) => {
    if (!run || over) return;
    const ok = sq === target;
    setFlash({ sq, ok }); setTimeout(() => setFlash(null), 250);
    if (ok) { setRun({ ...run, score: run.score + 1 }); setTarget(randomSquare(target)); playSound('move'); }
    else { setRun({ ...run, miss: run.miss + 1 }); playSound('illegal'); }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="relative mx-auto w-full" style={boardWrap}>
        <Board id="coords-board" fen="8/8/8/8/8/8/8/8 w - - 0 1" orientation={side} coords={false} allowMoves={false} sounds={false} fit={false} onSquareTap={tap}
          highlights={flash ? { [flash.sq]: flash.ok ? 'rgba(74,222,128,0.6)' : 'rgba(239,68,68,0.6)' } : {}} />
        {run && !over && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div dir="ltr" className="rounded-2xl bg-ink-950/70 px-6 py-3 font-mono text-6xl font-bold text-white shadow-2xl">{target}</div></div>}
      </div>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">איפה המשבצת?</div>
        <p className="text-sm text-ink-300">יש 30 שניות. לחצו על המשבצת שמופיעה. בלי אותיות ומספרים על הלוח — בדיוק כמו שצריך לראות במשחק.</p>
        <div className="grid grid-cols-2 gap-1.5">{(['white', 'black'] as const).map((c) => <button key={c} disabled={Boolean(run && !over)} onClick={() => setSide(c)} className={clsx('rounded-lg border py-2 text-sm', side === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>מצד {c === 'white' ? 'לבן' : 'שחור'}</button>)}</div>
        <div className="flex items-center justify-between rounded-xl bg-ink-850 p-3"><div><div className="text-xs text-ink-400">זמן</div><div className="font-mono text-2xl text-white">{left}</div></div><div><div className="text-xs text-ink-400">נכונות</div><div className="font-mono text-2xl text-jade-300">{run?.score ?? 0}</div></div><div><div className="text-xs text-ink-400">טעויות</div><div className="font-mono text-2xl text-red-300">{run?.miss ?? 0}</div></div><div><div className="text-xs text-ink-400">שיא</div><div className="font-mono text-2xl text-white">{record}</div></div></div>
        {over && run && <Notice tone="success">{run.score} משבצות ב־30 שניות{run.score >= record && run.score > 0 ? ' — שיא חדש!' : ''}. {run.score < 15 ? 'המטרה הראשונה: 15.' : run.score < 25 ? 'יפה! המטרה הבאה: 25.' : 'מעולה — ראייה של שחקן מועדון.'}</Notice>}
        <Button className="w-full" disabled={Boolean(run && !over)} onClick={() => { setTarget(randomSquare()); setNow(Date.now()); setRun({ end: Date.now() + 30_000, score: 0, miss: 0 }); }}>{run ? 'שוב' : 'התחילו'}</Button>
      </Card>
    </div>
  );
}

function Knight() {
  const [task, setTask] = useState(knightTask);
  const [pos, setPos] = useState(task.from);
  const [moves, setMoves] = useState(0);
  const [streak, setStreak] = useState(0);
  const done = pos === task.to;
  const fen = useMemo(() => knightFen(pos, task.to), [pos, task.to]);
  const next = () => { const t = knightTask(); setTask(t); setPos(t.from); setMoves(0); };
  useEffect(() => { if (done) { playSound(moves === task.min ? 'success' : 'move'); if (moves === task.min) setStreak((s) => { setBest('knight', s + 1); return s + 1; }); else setStreak(0); } }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMove = (from: string, to: string) => {
    if (done || from !== pos || !knightMoves(pos).includes(to)) return false;
    setPos(to); setMoves((m) => m + 1); return true;
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="mx-auto w-full" style={boardWrap}>
        <Board id="knight-board" fen={fen} onMove={onMove} allowMoves={!done} fit={false} highlights={{ [task.to]: 'rgba(250,204,21,0.55)' }} />
      </div>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">הביאו את הפרש למשבצת הצהובה</div>
        <p className="text-sm text-ink-300">ממשבצת <b dir="ltr" className="text-white">{task.from}</b> אל <b dir="ltr" className="text-white">{task.to}</b> במספר המהלכים הקטן ביותר. המינימום (מחושב בחיפוש מלא): <b className="text-white">{task.min}</b>.</p>
        <div className="rounded-xl bg-ink-850 p-3 text-sm text-ink-200">מהלכים: <b className="text-white">{moves}</b> · רצף מושלם: <b className="text-jade-300">{streak}</b> · שיא: {best('knight')}</div>
        {!done && moves > 0 && <p className="text-xs text-ink-400">מכאן נשארו לפחות {knightDistance(pos, task.to)} מהלכים.</p>}
        {done && <Notice tone={moves === task.min ? 'success' : 'info'}>{moves === task.min ? `מושלם — ${moves} מהלכים, המינימום!` : `הגעתם ב־${moves} מהלכים. אפשר ב־${task.min}. נסו לתכנן אחורה מהיעד.`}</Notice>}
        <div className="flex gap-2"><Button onClick={next}>{done ? 'המשימה הבאה' : 'דלגו'}</Button><Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setPos(task.from); setMoves(0); }}>מההתחלה</Button></div>
        <p className="text-[11px] text-ink-500">למה זה חשוב: מזלגות פרש הם הטקטיקה הנפוצה ביותר ברמות 300–1200. מי שרואה את מסלולי הפרש מהר — רואה מזלגות.</p>
      </Card>
    </div>
  );
}

// Real positions: every puzzle start position, plus the position after each solution move.
function hangingPool(): string[] {
  const out = new Set<string>();
  for (const p of allPuzzles) {
    const c = new Chess(p.fen); out.add(c.fen());
    for (const u of p.solution) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } if (!c.isGameOver() && !c.inCheck()) out.add(c.fen()); }
  }
  return [...out].filter((f) => !new Chess(f).inCheck());
}

function Hanging() {
  const pool = useMemo(hangingPool, []);
  const [i, setI] = useState(() => Math.floor(Math.random() * pool.length));
  const q = useMemo(() => hangingQuiz(pool[i])!, [pool, i]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const chess = useMemo(() => new Chess(q.fen), [q.fen]);
  const victim = q.side === 'w' ? 'b' : 'w';
  const startTs = useRef(Date.now());
  const tap = (sq: string) => {
    if (checked) return;
    const p = chess.get(sq as never) as { color: string } | undefined;
    if (!p || p.color !== victim) return;
    const n = new Set(picked); if (n.has(sq)) n.delete(sq); else n.add(sq); setPicked(n);
  };
  const correct = checked && picked.size === q.answer.length && q.answer.every((s) => picked.has(s));
  const check = () => { setChecked(true); const ok = picked.size === q.answer.length && q.answer.every((s) => picked.has(s)); setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 })); playSound(ok ? 'success' : 'error'); };
  const next = () => { setI((x) => (x + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length); setPicked(new Set()); setChecked(false); startTs.current = Date.now(); };
  const hl: Record<string, string> = {};
  for (const s of picked) hl[s] = 'rgba(56,189,248,0.55)';
  if (checked) { for (const s of q.answer) hl[s] = 'rgba(74,222,128,0.6)'; for (const s of picked) if (!q.answer.includes(s)) hl[s] = 'rgba(239,68,68,0.6)'; }
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="mx-auto w-full" style={boardWrap}>
        <Board id="hanging-board" fen={q.fen} orientation={q.side === 'w' ? 'white' : 'black'} allowMoves={false} sounds={false} fit={false} onSquareTap={tap} highlights={hl} />
      </div>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">אילו כלים של היריב אפשר לזכות בהם?</div>
        <p className="text-sm text-ink-300">אתם משחקים ב{q.side === 'w' ? 'לבן' : 'שחור'}. סמנו כל כלי של היריב שמותקף יותר פעמים ממה שהוא מוגן, או שמותקף על ידי כלי זול ממנו. אם אין כזה — לחצו "בדיקה" בלי לסמן.</p>
        <div className="rounded-xl bg-ink-850 p-3 text-sm text-ink-200">נכונות: <b className="text-jade-300">{score.right}</b> / {score.total}</div>
        {checked && (
          <Notice tone={correct ? 'success' : 'warn'}>
            {q.answer.length === 0 ? 'אין כאן כלי שאפשר לזכות בו בחינם.' : <>אפשר לזכות ב: {q.answer.map((s) => <b key={s} className="ms-1">{PIECE_HE[(chess.get(s as never) as { type: string }).type]} <span dir="ltr">{s}</span></b>)}.</>}
            {!correct && ' השוו מה סימנתם — ירוק = נכון, אדום = לא נכון.'}
          </Notice>
        )}
        <div className="flex gap-2">{!checked ? <Button onClick={check}>בדיקה{picked.size ? ` (${picked.size})` : ' — אין כלום'}</Button> : <Button onClick={next}>העמדה הבאה</Button>}</div>
        <p className="text-[11px] text-ink-500">העמדות לקוחות מהחידות המאומתות שבאפליקציה. התשובה מחושבת מספירת תוקפים ומגינים (כמו בתרגיל "חשוב כמו מאסטר"), לא מניחוש.</p>
      </Card>
    </div>
  );
}
