// A game against a bot, on the shared full-screen RoomShell.
import type { Chess } from 'chess.js';
import { FastForward, Flag, Lightbulb, LineChart, RotateCcw, ShieldAlert, Undo2 } from 'lucide-react';
import { Act, ConfirmAct, RoomShell } from './RoomShell';
import { BotFace } from './PieceImg';
import { Clock } from './Clock';
import { Button } from './ui';
import { PacePicker, TrainingAids, type Aids } from './BotLobby';
import { BOT_LEVELS, type BotLevel } from '../lib/engine';
import { hangingSquares } from '../lib/scan';
import type { BotSeconds } from '../lib/activegame';
import { useProgress, type GameRecord } from '../store/progress';

export interface RoomProps {
  game: Chess; level: BotLevel; userColor: 'w' | 'b'; playing: boolean;
  think: { ms: number; id: number } | null; onSkip: () => void;
  onMove: (from: string, to: string, promotion?: string) => boolean;
  pending: { msg: string } | null; onPendingBack: () => void; onPendingPlay: () => void;
  hint: { uci: string; san: string } | null; hints: number; hintBusy: boolean; onHint: () => void;
  onUndo: () => void; onResign: () => void; onExit: () => void; onReview: () => void; onRematch: () => void;
  result: { text: string; outcome: GameRecord['outcome'] } | null; error: string | null; onRetry: () => void;
  clock: { left: { w: number; b: number }; running: 'w' | 'b' | null } | null;
  pace: BotSeconds; setPace: (s: BotSeconds) => void; aids: Aids;
}

export function GameRoom(p: RoomProps) {
  const { game, userColor, playing, think } = p;
  const bot = userColor === 'w' ? 'b' : 'w';
  const name = useProgress((s) => s.profile.name);
  const plies = game.history().length;
  const myTurn = playing && game.turn() === userColor && !think;
  const canUndo = game.history({ verbose: true }).some((m) => m.color === userColor);
  const clockOf = (c: 'w' | 'b') => p.clock && <Clock ms={p.clock.left[c]} running={playing && p.clock.running === c} />;
  return (
    <RoomShell label="משחק נגד בוט" boardId="play-board" game={game} bottom={userColor} canMove={myTurn && !p.pending} onMove={p.onMove}
      onExit={p.onExit} exitTitle={playing && plies ? 'המשחק נשמר ותוכלו להמשיך אותו' : undefined}
      opp={{
        name: `בוט ${BOT_LEVELS[p.level].approxElo}`, face: <BotFace level={p.level} className="h-11 w-11" />, active: Boolean(think), clock: clockOf(bot), status: think ? 'חושב…' : null,
        action: think && <button type="button" onClick={p.onSkip} title="הבוט ישחק מיד" className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-ink-700 px-2.5 text-xs font-semibold text-ink-100 transition hover:bg-ink-600 active:scale-95"><FastForward className="h-3.5 w-3.5 rotate-180" />שחק עכשיו</button>,
        bar: think && <span key={think.id} className="gr-think" style={{ animationDuration: `${think.ms}ms` }} />,
      }}
      me={{ name: name || 'אתם', active: myTurn, clock: clockOf(userColor), status: myTurn ? (game.inCheck() ? 'שח! תורכם' : 'תורכם') : null }}
      arrows={p.hint ? [[p.hint.uci.slice(0, 2), p.hint.uci.slice(2, 4), 'rgba(74,222,128,0.85)']] : []}
      highlights={p.aids.danger && myTurn ? Object.fromEntries(hangingSquares(game.fen(), userColor).map((sq) => [sq, 'rgba(239,68,68,0.45)'])) : {}}
      onEscape={p.onPendingBack}
      boardCard={p.pending && (
        <>
          <div className="flex items-start gap-2 text-sm leading-6 text-orange-100"><ShieldAlert className="h-5 w-5 shrink-0 text-orange-300" /><div><b>רגע, שווה לבדוק.</b> {p.pending.msg}</div></div>
          <div className="mt-3 flex flex-wrap gap-2"><Button onClick={p.onPendingBack}>אחשוב שוב</Button><Button variant="ghost" onClick={p.onPendingPlay}>לשחק בכל זאת</Button></div>
        </>
      )}
      result={!playing && p.result ? {
        title: p.result.text, tone: p.result.outcome, piece: (p.result.outcome === 'loss' ? bot : userColor) + 'K', canReview: plies >= 2, onReview: p.onReview,
        note: plies >= 2 ? 'המשחק נשמר. בניתוח תראו את 3 הטעויות הגדולות.' : 'המשחק קצר מדי לניתוח.',
        buttons: <><Button variant="secondary" onClick={p.onRematch}>משחק חוזר</Button><Button variant="ghost" onClick={p.onExit}>החלפת יריב</Button></>,
      } : null}
      liveNote={p.hint && <p className="mx-3 mb-2 shrink-0 text-sm text-jade-200">רמז מ־Stockfish: <b dir="ltr">{p.hint.san}</b></p>}
      notes={p.error && <p className="mx-3 mb-2 shrink-0 text-sm text-red-300">שגיאת מנוע: {p.error} <button type="button" className="underline" onClick={p.onRetry}>נסו שוב</button></p>}
      menu={<><div><div className="mb-1.5 text-sm text-ink-200">כמה זמן הבוט חושב</div><PacePicker pace={p.pace} setPace={p.setPace} /><p className="mt-1.5 text-xs text-ink-300">חל מהמהלך הבא של הבוט.</p></div><TrainingAids aids={p.aids} /></>}
      actions={(live) => playing ? (
        <>
          <Act icon={<Undo2 />} label="ביטול" title="ביטול המהלך האחרון" disabled={!canUndo} onClick={p.onUndo} />
          <Act icon={<Lightbulb />} label={p.hintBusy ? 'מחשב…' : p.hints ? `רמז (${p.hints})` : 'רמז'} disabled={!myTurn || p.hintBusy || Boolean(p.hint) || !live} onClick={p.onHint} />
          <ConfirmAct icon={<Flag />} label="כניעה" onConfirm={p.onResign} />
        </>
      ) : (
        <>
          <Act icon={<LineChart />} label="ניתוח" disabled={plies < 2} onClick={p.onReview} />
          <Act icon={<RotateCcw />} label="משחק חוזר" onClick={p.onRematch} />
        </>
      )} />
  );
}
