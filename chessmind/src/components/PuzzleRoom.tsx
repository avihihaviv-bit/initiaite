// Full-screen puzzle solving, laid out like the game room (see .pz-room in index.css).
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import { PuzzleActions, PuzzleAsk, PuzzleBoard, PuzzleInfo } from './PuzzleParts';
import { iconBtn } from './RoomShell';
import { usePuzzle } from '../lib/usePuzzle';
import { useProgress } from '../store/progress';
import type { PuzzleDef } from '../data/puzzles';

interface Props { puzzle: PuzzleDef; round: number; stats: ReactNode; onExit: () => void; onNext: () => void; nextLabel?: string; onResult: (solved: boolean) => void; timed?: boolean; overlay?: ReactNode }

export function PuzzleRoom({ puzzle, round, stats, onExit, overlay, ...rest }: Props) {
  const soundOn = useProgress((s) => s.profile.sound !== false);
  useEffect(() => { const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = old; }; }, []);
  return createPortal(
    <div dir="rtl" className="game-room pz-room bg-ink-950 text-ink-100" role="main" aria-label="חידות">
      <div className="gr-top flex items-center gap-1">
        <button type="button" className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-ink-200 hover:bg-ink-700 hover:text-white" onClick={onExit}><ArrowRight className="h-5 w-5" />יציאה</button>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-4 text-[15px] font-semibold tabular-nums text-white">{stats}</div>
        <button type="button" className={iconBtn} onClick={() => useProgress.getState().setProfile({ sound: !soundOn })} aria-label={soundOn ? 'השתק צלילים' : 'הפעל צלילים'}>{soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
      </div>
      <Round key={round} puzzle={puzzle} {...rest} />
      {overlay && <div className="absolute inset-0 z-50 grid place-items-center bg-black/60 p-4"><div className="pop-in w-full max-w-sm rounded-3xl bg-ink-900 p-6 text-center shadow-2xl" role="dialog" aria-modal="true">{overlay}</div></div>}
    </div>, document.body);
}

function Round({ puzzle, onNext, nextLabel, onResult, timed }: Pick<Props, 'puzzle' | 'onNext' | 'nextLabel' | 'onResult' | 'timed'>) {
  const h = usePuzzle(puzzle, onResult);
  return (
    <>
      <div className="pz-ask"><PuzzleAsk h={h} /></div>
      <div className="gr-board"><PuzzleBoard h={h} /></div>
      {/* A timed run has no hints or solutions: it moves on by itself. */}
      <div className="pz-info">{timed ? <p className="text-[15px] leading-relaxed text-ink-200">בדקו קודם שחים, אחר כך הכאות, אחר כך איומים. שלוש טעויות מסיימות את הריצה.</p> : <PuzzleInfo h={h} />}</div>
      <div className="pz-act">{!timed && <PuzzleActions h={h} onNext={onNext} nextLabel={nextLabel} />}</div>
    </>
  );
}
