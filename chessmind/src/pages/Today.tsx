// The daily session's start page. The session itself opens full screen (?on=<session id>), so the back button leaves it.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, ChevronLeft, RotateCcw } from 'lucide-react';
import { Board } from '../components/Board';
import { Seg } from '../components/BotLobby';
import { DayRoom } from '../components/DayRoom';
import { MODES, SEG, minOf, segsOf, type DayMode } from '../lib/day';
import { PROGRAM, planFor, currentDay, conceptFor, pickPuzzles, pickDrillPuzzle } from '../lib/training';
import { duePuzzles } from '../lib/srs';
import { ENDGAME_UNITS } from '../data/endgames';
import { useProgress, dayKey, type SessionRecord } from '../store/progress';

export default function Today() {
  const [params, setParams] = useSearchParams();
  const sessions = useProgress((s) => s.sessions);
  const on = params.get('on');

  const start = (mode: DayMode, replace = false) => {
    const cur = useProgress.getState(); const today = dayKey(); const day = currentDay(cur.sessions);
    const plan = planFor(day, cur.attempts, cur.concepts);
    // Quick sessions target the weakest themes; programme sessions the themes of the day.
    const queue = pickPuzzles({ themes: mode === 'quick' ? [] : plan.themes, attempts: cur.attempts, rating: cur.puzzleRating, n: MODES[mode].puzzles }).map((p) => p.id);
    const eg = ENDGAME_UNITS.find((u) => !cur.endgames[u.id]?.success) ?? ENDGAME_UNITS[0];
    const id = mode === 'quick' ? today + '-quick' : today;
    cur.saveSession({ id, date: today, day, startedAt: Date.now(), seconds: 0, segment: 0, puzzles: [], conceptId: conceptFor(plan, cur.concepts), queue, mode, segs: MODES[mode].segs.map((x) => x[0]),
      ...(mode === 'full' ? { thinkPuzzle: pickDrillPuzzle('think', cur.puzzleRating, new Set([...cur.thinkResults.map((r) => r.puzzleId), ...queue]))?.id, endgameId: eg.id } : {}) });
    setParams({ on: id }, { replace });
  };

  const session = on ? sessions.find((s) => s.id === on) : undefined;
  if (session) return <DayRoom key={session.id + session.startedAt} id={session.id} onExit={() => setParams({}, { replace: true })} onRestart={() => start(session.mode ?? 'normal', true)} onQuick={() => start('quick', true)} />;
  return <Lobby start={start} open={(id) => setParams({ on: id })} />;
}

function Lobby({ start, open }: { start: (m: DayMode) => void; open: (id: string) => void }) {
  const sessions = useProgress((s) => s.sessions); const attempts = useProgress((s) => s.attempts); const concepts = useProgress((s) => s.concepts);
  const [mode, setMode] = useState<DayMode>('normal');
  const today = dayKey();
  const main = sessions.find((s) => s.id === today); const quick = sessions.find((s) => s.id === today + '-quick');
  const unfinished = [main, quick].find((s) => s && !s.completedAt);
  const done = !unfinished && Boolean(main?.completedAt);
  const day = main?.day ?? currentDay(sessions);
  const plan = useMemo(() => planFor(day, attempts, concepts), [day, attempts, concepts]);
  const due = useMemo(() => duePuzzles(attempts).length, [attempts]);
  const shownMode = unfinished ? unfinished.mode ?? 'normal' : done ? 'quick' : mode;
  const parts = unfinished ? segsOf(unfinished).map((k) => ({ k, min: minOf(unfinished, k) })) : MODES[shownMode].segs.map(([k, min]) => ({ k, min }));
  const at = unfinished ? Math.min(unfinished.segment, parts.length - 1) : done ? -1 : 0;
  return (
    <div dir="rtl" className="space-y-6">
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="keep-white overflow-hidden rounded-3xl bg-[#4b7a33] p-4 text-[#fff] sm:p-5">
          <div className="flex items-center gap-4 sm:gap-6">
            <div aria-hidden="true" className="pointer-events-none w-[36%] max-w-[190px] shrink-0 overflow-hidden rounded-lg"><Board id="today-preview" fen={plan.challenge.fen} orientation={plan.challenge.fen.split(' ')[1] === 'b' ? 'black' : 'white'} fit={false} coords={false} allowMoves={false} sounds={false} /></div>
            <div className="min-w-0">
              <div className="text-[15px] font-medium">יום {day}{day <= 7 ? ' מתוך 7' : ''}</div>
              <h1 className="mt-0.5 font-display text-2xl font-semibold leading-tight text-[#fff] sm:text-3xl">{done ? 'סיימתם להיום!' : plan.title}</h1>
              <p className="mt-1.5 text-[15px] leading-snug">{done ? (main?.passed === false ? 'מחר נחזור על הנושא עם חידות אחרות.' : 'מחר ממשיכים ליום הבא.') : plan.subtitle}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {unfinished ? <Cta onClick={() => open(unfinished.id)}>המשיכו: {SEG[parts[at].k].he}</Cta>
              : done ? <>{main && <Cta onClick={() => open(main.id)}>הסיכום של היום</Cta>}<Cta soft onClick={() => start('quick')}>עוד 5 דקות</Cta></>
                : <Cta onClick={() => start(mode)}>התחילו {MODES[mode].total} דקות</Cta>}
          </div>
        </section>
        <section>
          {!unfinished && !done && <div className="mb-3"><Seg label="אורך האימון" value={mode} onChange={setMode} items={(['quick', 'normal', 'full'] as DayMode[]).map((k) => ({ v: k, l: `${MODES[k].total} דק׳` }))} /></div>}
          <p className="text-[15px] leading-snug text-ink-100">{unfinished ? 'ההתקדמות נשמרה. ממשיכים מאיפה שעצרתם.' : done ? 'אימון קצר נוסף:' : MODES[mode].desc}{due > 0 && ` ${due === 1 ? 'חידה אחת מחכה' : `${due} חידות מחכות`} לחזרה.`}</p>
          <ol className="mt-2">
            {parts.map(({ k, min }, i) => (
              <li key={k} className="flex items-center gap-3 border-b border-ink-700 py-2.5 last:border-0">
                {unfinished && i < at ? <CheckCircle2 className="h-6 w-6 shrink-0 text-jade-400" /> : <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-semibold', unfinished && i === at ? 'keep-white bg-[#81b64c] text-[#fff]' : 'bg-ink-700 text-ink-100')}>{i + 1}</span>}
                <span className="min-w-0 flex-1 leading-tight"><b className="text-white">{SEG[k].he}</b><span className="block text-sm text-ink-200">{SEG[k].desc}</span></span>
                <span className="shrink-0 text-sm tabular-nums text-ink-200">{min} דק׳</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <WeekPath day={day} sessions={sessions} />
    </div>
  );
}

const Cta = ({ soft, children, onClick }: { soft?: boolean; children: React.ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className={clsx('flex h-12 items-center gap-1.5 rounded-xl px-5 text-base font-bold transition active:scale-[.97]', soft ? 'bg-[#00000040] text-[#fff] hover:bg-[#00000059]' : 'bg-[#fff] text-[#15191a] shadow-lg')}>{children}<ChevronLeft className="h-4 w-4" /></button>
);

export function WeekPath({ day, sessions }: { day: number; sessions: SessionRecord[] }) {
  return (
    <section dir="rtl">
      <h2 className="font-display text-xl font-semibold text-white">מסלול 7 הימים</h2>
      <ol className="mt-3 grid gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {PROGRAM.map((p) => {
          const recs = sessions.filter((s) => s.day === p.day && s.completedAt && s.mode !== 'quick');
          const passed = recs.some((s) => s.passed !== false);
          return (
            <li key={p.day} aria-current={p.day === day ? 'step' : undefined} className={clsx('rounded-xl px-3 py-2.5', p.day === day ? 'bg-ink-700' : 'bg-ink-850')}>
              <div className="flex items-center justify-between text-sm text-ink-200">יום {p.day}{passed ? <CheckCircle2 className="h-4 w-4 text-jade-400" /> : recs.length ? <RotateCcw className="h-4 w-4 text-orange-300" /> : null}</div>
              <div className="mt-0.5 text-[15px] font-medium leading-snug text-white">{p.title}</div>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-sm text-ink-200">עוברים ליום הבא אחרי שפותרים חצי מהחידות ועונים נכון על שני שלישים מהמבחן. אחרת חוזרים על היום עם חידות אחרות.</p>
    </section>
  );
}
