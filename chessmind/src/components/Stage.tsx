// One layout for every exercise with a board: a banner, the board, the actions and the details.
// Inside a full-screen session (StageTop is set) it fills the window; anywhere else it sits in the page.
import { createContext, useContext, type ReactNode } from 'react';
import clsx from 'clsx';

export const StageTop = createContext<ReactNode>(null);
const ROOM = 'game-room bg-ink-950 text-ink-100';

export function Stage({ ask, board, act, info, compact }: { ask: ReactNode; board: ReactNode; act: ReactNode; info?: ReactNode; compact?: boolean }) {
  const top = useContext(StageTop);
  return (
    <div dir="rtl" className={top ? clsx(ROOM, 'pz-room day-room') : clsx('pz-inline', compact && 'pz-compact')}>
      {top && <div className="gr-top">{top}</div>}
      <div className="pz-ask">{ask}</div>
      <div className={top ? 'gr-board' : 'pz-board'}>{board}</div>
      <div className="pz-act">{act}</div>
      <div className="pz-info">{info}</div>
    </div>
  );
}

/** A step without a board (questions, summary): one readable column, with its actions fixed below. */
export function StagePage({ children, act, wide }: { children: ReactNode; act?: ReactNode; wide?: boolean }) {
  const top = useContext(StageTop);
  if (!top) return <div dir="rtl" className="space-y-3">{children}{act}</div>;
  return (
    <div dir="rtl" className={clsx(ROOM, 'day-page', wide && 'day-wide')}>
      <div className="gr-top">{top}</div>
      <div className="pz-page"><div className="my-auto w-full">{children}</div></div>
      {act && <div className="pz-act">{act}</div>}
    </div>
  );
}
