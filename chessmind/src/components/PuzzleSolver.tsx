// A puzzle inside a page (daily training, lessons, trainers): board and actions fit the window together.
import clsx from 'clsx';
import { PuzzleActions, PuzzleAsk, PuzzleBoard, PuzzleInfo } from './PuzzleParts';
import { usePuzzle } from '../lib/usePuzzle';
import type { PuzzleDef } from '../data/puzzles';

interface Props { puzzle: PuzzleDef; onNext?: () => void; onResult?: (solved: boolean, ms: number) => void; nextLabel?: string; compact?: boolean }
export const PuzzleSolver = (p: Props) => <Solver key={p.puzzle.id} {...p} />; // a new puzzle always starts clean

function Solver({ puzzle, onNext, onResult, nextLabel, compact }: Props) {
  const h = usePuzzle(puzzle, onResult);
  return (
    <div dir="rtl" className={clsx('pz-inline', compact && 'pz-compact')}>
      <div className="pz-ask"><PuzzleAsk h={h} /></div>
      <div className="pz-board"><PuzzleBoard h={h} /></div>
      <div className="pz-act"><PuzzleActions h={h} onNext={onNext} nextLabel={nextLabel} /></div>
      <div className="pz-info"><PuzzleInfo h={h} /></div>
    </div>
  );
}
