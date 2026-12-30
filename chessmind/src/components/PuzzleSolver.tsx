// A puzzle as one step of something else (daily session, lessons, trainers).
import { Stage } from './Stage';
import { PuzzleActions, PuzzleAsk, PuzzleBoard, PuzzleInfo } from './PuzzleParts';
import { usePuzzle } from '../lib/usePuzzle';
import type { PuzzleDef } from '../data/puzzles';

interface Props { puzzle: PuzzleDef; onNext?: () => void; onResult?: (solved: boolean, ms: number) => void; nextLabel?: string; compact?: boolean; lead?: string }
export const PuzzleSolver = (p: Props) => <Solver key={p.puzzle.id} {...p} />; // a new puzzle always starts clean

function Solver({ puzzle, onNext, onResult, nextLabel, compact, lead }: Props) {
  const h = usePuzzle(puzzle, onResult);
  return <Stage compact={compact} ask={<PuzzleAsk h={h} />} board={<PuzzleBoard h={h} />} act={<PuzzleActions h={h} onNext={onNext} nextLabel={nextLabel} />}
    info={<>{lead && <p className="mb-2 text-sm font-semibold text-ink-200">{lead}</p>}<PuzzleInfo h={h} /></>} />;
}
