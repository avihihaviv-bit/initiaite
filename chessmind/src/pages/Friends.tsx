import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Chess } from 'chess.js';
import { Wifi, Link2, Smartphone, Copy, Share2, Flag, Handshake, RotateCcw, LineChart, Undo2, Check, RefreshCw } from 'lucide-react';
import { PageHeader, Tabs, Card, Button, Notice, Spinner, Badge } from '../components/ui';
import { Board } from '../components/Board';
import { PlayerBar } from './Play';
import { GameReviewView } from '../components/GameReview';
import { Clock, TIME_CONTROLS, useClock, type TimeControl } from '../components/Clock';
import { mergeMoves, replay, encodeGame, decodeGame, resultOf, newGameId, type LinkGame } from '../lib/friendgame';
import { getRoom, insideArtifact, type NamedRoom, type Peer, type Room } from '../lib/live';
import { useProgress, type GameRecord } from '../store/progress';

type Mode = 'local' | 'live' | 'link';
const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');
const nickKey = 'cm-nick';

/** Save a finished friend game to the history (never counted in the training-level estimate). */
function saveGame(c: Chess, me: 'w' | 'b', friend: string, mode: Mode, forced?: { winner: 'w' | 'b' | null; text: string }): string {
  const r = forced ?? resultOf(c);
  const res: GameRecord['result'] = r.winner === 'w' ? '1-0' : r.winner === 'b' ? '0-1' : '1/2-1/2';
  const outcome: GameRecord['outcome'] = r.winner === null ? 'draw' : r.winner === me ? 'win' : 'loss';
  const id = 'f' + Date.now();
  const name = useProgress.getState().profile.name || 'אני';
  c.header('White', me === 'w' ? name : friend, 'Black', me === 'b' ? name : friend, 'Result', res);
  if (c.history().length >= 2) useProgress.getState().recordGame({ id, ts: Date.now(), pgn: c.pgn(), sanMoves: c.history(), result: res, userColor: me, bot: `חבר: ${friend}`, botElo: 0, outcome, friend, mode });
  return id;
}

export default function Friends() {
  const [mode, setMode] = useState<Mode>('local');
  const [review, setReview] = useState<{ moves: string[]; me: 'w' | 'b' } | null>(null);
  if (review) return (
    <div dir="rtl">
      <PageHeader eyebrow="ניתוח משחק עם חבר" title="ניתוח המשחק" actions={<Button onClick={() => setReview(null)}>חזרה</Button>} />
      <GameReviewView sanMoves={review.moves} userColor={review.me} orientation={review.me === 'w' ? 'white' : 'black'} />
    </div>
  );
  return (
    <div dir="rtl">
      <PageHeader eyebrow="שחמט עם חברים" title="שחקו נגד חברים" subtitle="שלוש דרכים: על אותו מכשיר, אונליין בזמן אמת, או בקוד ששולחים בוואטסאפ. כל מהלך נבדק לחוקיות. אחרי המשחק — ניתוח Stockfish מלא."
        actions={<Tabs value={mode} onChange={setMode} items={[
          { value: 'local', label: <span className="flex items-center gap-1"><Smartphone className="h-3.5 w-3.5" />אותו מכשיר</span> },
          { value: 'live', label: <span className="flex items-center gap-1"><Wifi className="h-3.5 w-3.5" />אונליין</span> },
          { value: 'link', label: <span className="flex items-center gap-1"><Link2 className="h-3.5 w-3.5" />בקוד / וואטסאפ</span> },
        ]} />} />
      {mode === 'local' && <LocalGame onReview={(moves, me) => setReview({ moves, me })} />}
      {mode === 'live' && <LiveGame onReview={(moves, me) => setReview({ moves, me })} />}
      {mode === 'link' && <LinkGameView onReview={(moves, me) => setReview({ moves, me })} />}
    </div>
  );
}

// ---------------------------------------------------------------- same device

function LocalGame({ onReview }: { onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const myName = useProgress((s) => s.profile.name) || 'אני';
  const [names, setNames] = useState({ w: myName, b: 'חבר' });
  const [me, setMe] = useState<'w' | 'b'>('w');
  const [flip, setFlip] = useState(true);
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[0]);
  const [game, setGame] = useState(() => new Chess());
  const [last, setLast] = useState<[string, string] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [over, setOver] = useState<{ text: string } | null>(null);
  const gameRef = useRef(game); gameRef.current = game;
  const clock = useClock((side) => end({ winner: side === 'w' ? 'b' : 'w', text: `נגמר הזמן ל${names[side]} — ${names[side === 'w' ? 'b' : 'w']} ניצח/ה.` }));
  const friend = names[me === 'w' ? 'b' : 'w'];

  const end = (forced?: { winner: 'w' | 'b' | null; text: string }) => {
    const c = gameRef.current; clock.stop();
    const r = forced ?? resultOf(c);
    saveGame(cloneGame(c), me, friend, 'local', forced);
    setOver({ text: r.text }); setPlaying(false);
  };
  const start = () => { const g = new Chess(); setGame(g); setLast(null); setOver(null); setPlaying(true); clock.reset(tc, 'w'); };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (!playing) return false;
    const next = cloneGame(game);
    try { next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    clock.moved(game.turn());
    setGame(next); setLast([from, to]); gameRef.current = next;
    if (resultOf(next).over) end();
    return true;
  };
  const orientation = flip && playing ? (game.turn() === 'w' ? 'white' : 'black') : me === 'w' ? 'white' : 'black';
  const top = orientation === 'white' ? 'b' : 'w';
  const bottom = top === 'w' ? 'b' : 'w';
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="mx-auto w-full" style={{ maxWidth: 'min(100%, max(320px, calc(100dvh - 250px)))' }}>
        <PlayerBar name={names[top]} active={playing && game.turn() === top} fen={game.fen()} side={top} clock={tc.base ? <Clock ms={clock.left[top]} running={clock.running === top} /> : null} />
        <Board id="local-board" fen={game.fen()} orientation={orientation} onMove={playing ? onMove : undefined} lastMove={last} fit={false} />
        <PlayerBar name={names[bottom]} sub={playing ? (game.turn() === bottom ? (game.inCheck() ? 'בשח — תורך' : 'תורך') : undefined) : undefined} active={playing && game.turn() === bottom} fen={game.fen()} side={bottom} clock={tc.base ? <Clock ms={clock.left[bottom]} running={clock.running === bottom} /> : null} />
      </div>
      <Card className="space-y-3">
        {!playing && !over && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm"><span className="label">לבן</span><input className="input mt-1" value={names.w} maxLength={20} onChange={(e) => setNames({ ...names, w: e.target.value })} /></label>
              <label className="text-sm"><span className="label">שחור</span><input className="input mt-1" value={names.b} maxLength={20} onChange={(e) => setNames({ ...names, b: e.target.value })} /></label>
            </div>
            <div className="text-sm"><span className="label">מי מכם זה אתם? (בשביל ההיסטוריה והניתוח)</span>
              <div className="mt-1 grid grid-cols-2 gap-1.5">{(['w', 'b'] as const).map((c) => <button key={c} onClick={() => setMe(c)} className={clsx('rounded-lg border py-2', me === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{names[c] || (c === 'w' ? 'לבן' : 'שחור')}</button>)}</div>
            </div>
            <TcPicker tc={tc} setTc={setTc} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} />להפוך את הלוח אוטומטית אחרי כל מהלך</label>
            <Button className="w-full" size="lg" onClick={start}>התחילו</Button>
          </>
        )}
        {playing && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Undo2 className="h-3.5 w-3.5" />} disabled={!game.history().length} onClick={() => { const n = cloneGame(game); n.undo(); setGame(n); setLast(null); }}>ביטול מהלך (בהסכמה)</Button>
            <Button size="sm" variant="secondary" icon={<Handshake className="h-3.5 w-3.5" />} onClick={() => end({ winner: null, text: 'תיקו בהסכמה.' })}>תיקו בהסכמה</Button>
            <Button size="sm" variant="danger" icon={<Flag className="h-3.5 w-3.5" />} onClick={() => { const t = game.turn(); end({ winner: t === 'w' ? 'b' : 'w', text: `${names[t]} נכנע/ה.` }); }}>כניעה של מי שבתור</Button>
          </div>
        )}
        {over && (
          <div className="space-y-3 pop-in">
            <div className="font-display text-xl font-semibold text-white">{over.text}</div>
            <p className="text-xs text-ink-400">{game.history().length >= 2 ? 'המשחק נשמר בהיסטוריה (לא נספר בהערכת רמת האימון).' : 'המשחק קצר מדי לשמירה.'}</p>
            <div className="flex flex-wrap gap-2">
              <Button icon={<LineChart className="h-4 w-4" />} disabled={game.history().length < 2} onClick={() => onReview(game.history(), me)}>ניתוח המשחק</Button>
              <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setNames({ w: names.b, b: names.w }); setMe(me === 'w' ? 'b' : 'w'); setOver(null); }}>משחק חוזר (החלפת צבעים)</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

const cloneGame = (g: Chess) => { const c = new Chess(); for (const m of g.history({ verbose: true })) c.move(m); return c; };

function TcPicker({ tc, setTc }: { tc: TimeControl; setTc: (t: TimeControl) => void }) {
  return (
    <div className="text-sm"><span className="label">זמן</span>
      <div className="mt-1 grid grid-cols-3 gap-1.5 sm:grid-cols-5">{TIME_CONTROLS.map((t) => <button key={t.id} onClick={() => setTc(t)} className={clsx('rounded-lg border py-2 text-xs', tc.id === t.id ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{t.he}</button>)}</div>
    </div>
  );
}

// ---------------------------------------------------------------- live online (artifact room)

interface LiveState { code: string; color: 'w' | 'b'; tc: string; moves: string[] }
const LIVE_KEY = 'cm-live-game';

function LiveGame({ onReview }: { onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const [room, setRoom] = useState<Room | null | undefined>(undefined);
  const [nick, setNick] = useState(() => localStorage.getItem(nickKey) || useProgress.getState().profile.name || '');
  const [lobby, setLobby] = useState<readonly Peer[]>([]);
  const [st, setSt] = useState<LiveState | null>(() => { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch { return null; } });
  const [joinCode, setJoinCode] = useState('');
  const [colorPick, setColorPick] = useState<'w' | 'b' | 'random'>('w');
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[3]);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => live && setSlow(true), 6000);
    getRoom().then((r) => { if (!live) return; setRoom(r); clearTimeout(t); });
    return () => { live = false; clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!room) return;
    const off = room.onPeers((c) => setLobby(c.peers));
    return off;
  }, [room]);
  useEffect(() => { if (room) room.presence({ nick: nick.slice(0, 20), open: st && st.moves.length === 0 ? st.code : null }).catch(() => {}); }, [room, nick, st?.code, st?.moves.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (s: LiveState | null) => { setSt(s); if (s) localStorage.setItem(LIVE_KEY, JSON.stringify(s)); else localStorage.removeItem(LIVE_KEY); };

  if (room === undefined) return <Card><Spinner label="מתחבר לחדר המשחקים…" />{slow && <p className="mt-2 text-xs text-ink-400">זה לוקח יותר מהרגיל. אם זה לא מתחבר — השתמשו במצב "בקוד / וואטסאפ".</p>}</Card>;
  if (room === null) return (
    <Notice tone="warn" title="משחק אונליין לא זמין בעותק הזה של האפליקציה">
      {insideArtifact()
        ? 'האפליקציה פתוחה ב־claude.ai, אבל אין לה חיבור לחדר המשחקים (ייתכן שאתם צופים דרך קישור ציבורי או לא מחוברים). פתחו אותה כשאתם מחוברים לחשבון.'
        : 'משחק בזמן אמת עובד כשהאפליקציה פתוחה בתוך claude.ai. כאן אפשר לשחק עם חבר על אותו מכשיר, או "בקוד / וואטסאפ" — זה עובד מכל מקום.'}
      <div className="mt-2 text-xs">איך מזמינים חבר: ב־claude.ai פותחים את האפליקציה ← כפתור Share ← מזמינים את החבר. החבר צריך חשבון claude.ai כדי להתחבר בזמן אמת.</div>
    </Notice>
  );

  if (st) return <LiveMatch room={room} st={st} nick={nick} onSave={(patch) => save({ ...st, ...patch })} onLeave={() => save(null)} onReview={onReview} />;

  const others = lobby.filter((p) => !p.isMe && typeof p.presence.nick === 'string');
  const open = others.filter((p) => typeof p.presence.open === 'string');
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">משחק חדש</div>
        <label className="block text-sm"><span className="label">הכינוי שלכם</span><input className="input mt-1" value={nick} maxLength={20} placeholder="למשל אבי" onChange={(e) => { setNick(e.target.value); localStorage.setItem(nickKey, e.target.value); }} /></label>
        <div className="text-sm"><span className="label">הצבע שלכם</span>
          <div className="mt-1 grid grid-cols-3 gap-1.5">{(['w', 'random', 'b'] as const).map((c) => <button key={c} onClick={() => setColorPick(c)} className={clsx('rounded-lg border py-2', colorPick === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{c === 'w' ? 'לבן' : c === 'b' ? 'שחור' : 'אקראי'}</button>)}</div>
        </div>
        <TcPicker tc={tc} setTc={setTc} />
        <Button className="w-full" disabled={!nick.trim()} onClick={() => save({ code: newGameId(), color: colorPick === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPick, tc: tc.id, moves: [] })}>צרו משחק וקבלו קוד</Button>
      </Card>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">הצטרפות למשחק של חבר</div>
        <div className="flex gap-2"><input dir="ltr" className="input font-mono" value={joinCode} maxLength={8} placeholder="קוד, למשל k3v6q2" onChange={(e) => setJoinCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} />
          <Button disabled={joinCode.length < 4 || !nick.trim()} onClick={() => save({ code: joinCode, color: 'w', tc: 'guest', moves: [] })}>הצטרפו</Button></div>
        {!nick.trim() && <p className="text-xs text-orange-200">כתבו כינוי משמאל כדי להצטרף.</p>}
        <div>
          <div className="label mb-1">מחוברים עכשיו ({others.length})</div>
          {others.length === 0 ? <p className="text-sm text-ink-400">אין כרגע אף אחד אחר באפליקציה. שלחו לחבר את הקוד אחרי שתיצרו משחק.</p> : (
            <ul className="space-y-1.5">{others.map((p) => (
              <li key={p.peer} className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2 text-sm">
                <span className="text-ink-100">{String(p.presence.nick).slice(0, 20)}</span>
                {typeof p.presence.open === 'string' ? <Button size="sm" disabled={!nick.trim()} onClick={() => save({ code: String(p.presence.open).replace(/[^a-z0-9]/g, '').slice(0, 8), color: 'w', tc: 'guest', moves: [] })}>הצטרפו למשחק שלו/ה</Button> : <span className="text-xs text-ink-500">לא מחכה למשחק</span>}
              </li>))}</ul>
          )}
          {open.length > 0 && <p className="mt-1 text-[11px] text-ink-500">{open.length} מחכים ליריב.</p>}
        </div>
      </Card>
    </div>
  );
}

function LiveMatch({ room, st, nick, onSave, onLeave, onReview }: { room: Room; st: LiveState; nick: string; onSave: (p: Partial<LiveState>) => void; onLeave: () => void; onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const onMoves = (moves: string[]) => onSave({ moves });
  const [nr, setNr] = useState<NamedRoom | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [peers, setPeers] = useState<readonly Peer[]>([]);
  const [color, setColor] = useState<'w' | 'b' | null>(st.tc === 'guest' && st.moves.length === 0 ? null : st.color);
  const [tcId, setTcId] = useState(st.tc);
  const [moves, setMoves] = useState(st.moves);
  const [over, setOver] = useState<{ text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [drawOffered, setDrawOffered] = useState<number | null>(null);
  const opponentPeer = useRef<string | null>(null);
  const savedRef = useRef(false);
  const movesRef = useRef(moves); movesRef.current = moves;
  const clock = useClock((side) => { if (side === color) { nr?.presence({ flagged: true }); finishLive({ winner: side === 'w' ? 'b' : 'w', text: 'נגמר לכם הזמן.' }); } });
  const tc = TIME_CONTROLS.find((t) => t.id === tcId) ?? TIME_CONTROLS[0];
  const chess = useMemo(() => replay(moves) ?? new Chess(), [moves]);

  // Join the game's own room.
  useEffect(() => {
    let r: NamedRoom | null = null; let alive = true;
    room.join('g-' + st.code).then((x) => { if (!alive) { x.leave(); return; } r = x; setNr(x); }).catch((e) => setErr(e?.code === 'not_permitted' ? 'אין הרשאה לחדרי משחק בעותק הזה.' : 'לא הצלחנו להיכנס לחדר המשחק. נסו שוב.'));
    return () => { alive = false; r?.leave(); };
  }, [room, st.code]);
  useEffect(() => { if (!nr) return; return nr.onPeers((c) => setPeers(c.peers)); }, [nr]);

  // The opponent: the peer we locked onto, or (first time / after they reloaded) a player of the other colour.
  const opp = peers.find((p) => p.peer === opponentPeer.current) ?? peers.find((p) => !p.isMe && (p.presence.color === 'w' || p.presence.color === 'b') && (color === null || p.presence.color !== color));
  const oppName = opp && typeof opp.presence.nick === 'string' ? opp.presence.nick.slice(0, 20) : 'חבר';

  // Guest: take the colour opposite to the host's.
  useEffect(() => {
    if (color || !opp) return;
    const hc = opp.presence.color;
    if (hc === 'w' || hc === 'b') {
      const mine = hc === 'w' ? 'b' : 'w'; const t = typeof opp.presence.tc === 'string' && TIME_CONTROLS.some((x) => x.id === opp.presence.tc) ? (opp.presence.tc as string) : 'none';
      setColor(mine); setTcId(t); onSave({ color: mine, tc: t });
    }
  }, [opp, color]);

  // Publish my state.
  useEffect(() => { if (nr && color) nr.presence({ nick: nick.slice(0, 20), color, tc: tcId, moves, left: clock.left, code: st.code }).catch(() => {}); }, [nr, color, moves, tcId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Start the clock when both are here.
  const started = Boolean(opp && color);
  useEffect(() => { if (started && tc.base && clock.running === null && !over && !chess.isGameOver()) { if (moves.length === 0) clock.reset(tc, 'w'); else clock.sync(clock.left.w || clock.left.b ? clock.left : { w: tc.base * 1000, b: tc.base * 1000 }, chess.turn()); } }, [started]); // eslint-disable-line react-hooks/exhaustive-deps

  // Take the opponent's moves (validated) and their game-ending signals.
  useEffect(() => {
    if (!opp || !color) return;
    opponentPeer.current = opp.peer;
    const theirColor = color === 'w' ? 'b' : 'w';
    const merged = mergeMoves(movesRef.current, opp.presence.moves, theirColor);
    if (merged) {
      setMoves(merged); onMoves(merged);
      const l = opp.presence.left as { w?: unknown; b?: unknown } | undefined;
      if (tc.base && l && typeof l.w === 'number' && typeof l.b === 'number') clock.sync({ w: l.w, b: l.b }, (replay(merged)?.turn()) ?? null);
      const c = replay(merged); if (c && resultOf(c).over) finishLive();
    }
    if (!over && opp.presence.resigned === true) finishLive({ winner: color, text: `${oppName} נכנע/ה — ניצחתם!` });
    if (!over && opp.presence.flagged === true) finishLive({ winner: color, text: `ל${oppName} נגמר הזמן — ניצחתם!` });
    if (!over && typeof opp.presence.drawOffer === 'number' && opp.presence.drawOffer === movesRef.current.length) setDrawOffered(opp.presence.drawOffer);
    if (!over && typeof opp.presence.drawAccept === 'number' && opp.presence.drawAccept === movesRef.current.length && drawOffered === -1) finishLive({ winner: null, text: 'תיקו בהסכמה.' });
  }, [opp]); // eslint-disable-line react-hooks/exhaustive-deps

  function finishLive(forced?: { winner: 'w' | 'b' | null; text: string }) {
    if (savedRef.current || !color) return;
    savedRef.current = true; clock.stop();
    const c = replay(movesRef.current) ?? new Chess();
    const r = forced ?? resultOf(c);
    saveGame(c, color, oppName, 'live', forced);
    setOver({ text: r.text });
  }

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!color || !opp || over || chess.turn() !== color) return false;
    const c = replay(moves) ?? new Chess();
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const next = [...moves, uciOf(m)];
    clock.moved(color);
    setMoves(next); onMoves(next);
    if (resultOf(c).over) setTimeout(() => finishLive(), 50);
    return true;
  };

  const share = `בואו נשחק שחמט ב־ChessMind! פתחו את האפליקציה ← "שחקו נגד חברים" ← אונליין ← הצטרפות, והקלידו את הקוד: ${st.code}`;
  const lastUci = moves[moves.length - 1];
  const myTurn = color && chess.turn() === color;
  if (err) return <Notice tone="error" title="שגיאה">{err} <button className="underline" onClick={onLeave}>חזרה</button></Notice>;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="mx-auto w-full" style={{ maxWidth: 'min(100%, max(320px, calc(100dvh - 250px)))' }}>
        <PlayerBar name={opp ? oppName : 'ממתינים ליריב…'} active={Boolean(opp && !myTurn)} fen={chess.fen()} side={color === 'b' ? 'w' : 'b'} clock={tc.base ? <Clock ms={clock.left[color === 'b' ? 'w' : 'b']} running={clock.running === (color === 'b' ? 'w' : 'b')} /> : null} />
        <Board id="live-board" fen={chess.fen()} orientation={color === 'b' ? 'black' : 'white'} onMove={myTurn && !over ? onMove : undefined} lastMove={lastUci ? [lastUci.slice(0, 2), lastUci.slice(2, 4)] : null} fit={false} />
        <PlayerBar name={nick || 'אתם'} sub={!opp ? 'ממתינים שהחבר יצטרף' : myTurn && !over ? (chess.inCheck() ? 'בשח — תורכם' : 'תורכם') : undefined} active={Boolean(myTurn && !over)} fen={chess.fen()} side={color ?? 'w'} clock={tc.base && color ? <Clock ms={clock.left[color]} running={clock.running === color} /> : null} />
      </div>
      <Card className="space-y-3">
        <div className="flex items-center justify-between"><div className="font-display text-lg font-semibold text-white">משחק אונליין</div><Badge tone={nr?.connected() ? 'green' : 'yellow'}>{nr ? (opp ? 'מחובר' : 'ממתין') : 'מתחבר…'}</Badge></div>
        <div className="rounded-xl bg-ink-850 p-3 text-sm">
          <div className="text-ink-300">קוד המשחק</div>
          <div dir="ltr" className="font-mono text-2xl font-bold tracking-widest text-white">{st.code}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={() => { navigator.clipboard?.writeText(share).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>העתיקו הזמנה</Button>
            <Button size="sm" variant="secondary" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(share), '_blank', 'noopener')}>וואטסאפ</Button>
          </div>
          <p className="mt-2 text-[11px] text-ink-500">החבר צריך גישה לאפליקציה ב־claude.ai (Share ← הזמנה) ולהיות מחובר לחשבון.</p>
        </div>
        {!color && <Spinner label="מחכים שהמארח/ת יופיע/ו בחדר…" />}
        {color && <div className="text-sm text-ink-300">אתם משחקים ב<b className="text-white">{color === 'w' ? 'לבן' : 'שחור'}</b> · {tc.he}{peers.filter((p) => !p.isMe).length > 1 ? ` · ${peers.filter((p) => !p.isMe).length - 1} צופים` : ''}</div>}
        {drawOffered !== null && drawOffered >= 0 && !over && (
          <div className="rounded-xl bg-sky-500/10 p-3 text-sm text-sky-100">{oppName} מציע/ה תיקו.
            <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => { nr?.presence({ drawAccept: moves.length }); finishLive({ winner: null, text: 'תיקו בהסכמה.' }); }}>מסכימים</Button><Button size="sm" variant="ghost" onClick={() => setDrawOffered(null)}>לא</Button></div>
          </div>
        )}
        {opp && !over && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Handshake className="h-3.5 w-3.5" />} disabled={drawOffered === -1} onClick={() => { nr?.presence({ drawOffer: moves.length }); setDrawOffered(-1); }}>{drawOffered === -1 ? 'הצעת תיקו נשלחה' : 'הציעו תיקו'}</Button>
            <Button size="sm" variant="danger" icon={<Flag className="h-3.5 w-3.5" />} onClick={() => { nr?.presence({ resigned: true }); finishLive({ winner: color === 'w' ? 'b' : 'w', text: 'נכנעתם.' }); }}>כניעה</Button>
          </div>
        )}
        {over && (
          <div className="space-y-2 pop-in">
            <div className="font-display text-xl font-semibold text-white">{over.text}</div>
            <div className="flex flex-wrap gap-2">
              <Button icon={<LineChart className="h-4 w-4" />} disabled={moves.length < 2} onClick={() => color && onReview(chess.history(), color)}>ניתוח</Button>
              <Button variant="secondary" onClick={onLeave}>משחק חדש</Button>
            </div>
          </div>
        )}
        {!over && <Button size="sm" variant="ghost" onClick={onLeave}>יציאה מהמשחק</Button>}
        <p className="text-[11px] text-ink-500">כל מהלך של החבר נבדק לחוקיות לפני שהוא מופיע אצלכם. המשחק נשמר במכשיר — אם הדף נסגר, תחזרו לאותו קוד.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- by code / WhatsApp

interface LinkLocal { id: string; me: 'w' | 'b' }
const LINK_KEY = 'cm-link-games';
const myLinkColors = (): Record<string, 'w' | 'b'> => { try { return JSON.parse(localStorage.getItem(LINK_KEY) || '{}'); } catch { return {}; } };

function LinkGameView({ onReview }: { onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const myName = useProgress((s) => s.profile.name) || '';
  const [g, setG] = useState<{ game: LinkGame; chess: Chess; me: 'w' | 'b' } | null>(null);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [setup, setSetup] = useState({ me: myName || 'אני', friend: '', color: 'w' as 'w' | 'b' });
  const [moved, setMoved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [askColor, setAskColor] = useState<{ game: LinkGame; chess: Chess } | null>(null);

  const remember = (l: LinkLocal) => { const m = myLinkColors(); m[l.id] = l.me; localStorage.setItem(LINK_KEY, JSON.stringify(m)); };
  const load = () => {
    setErr(null);
    const d = decodeGame(paste);
    if ('error' in d) { setErr(d.error); return; }
    const known = myLinkColors()[d.game.id];
    if (known) { setG({ ...d, me: known }); setMoved(false); }
    else setAskColor(d); // first time we see this game on this device
  };
  const create = () => {
    if (!setup.friend.trim()) { setErr('כתבו את שם החבר.'); return; }
    const game: LinkGame = { v: 1, id: newGameId(), w: setup.color === 'w' ? setup.me : setup.friend, b: setup.color === 'b' ? setup.me : setup.friend, m: '' };
    remember({ id: game.id, me: setup.color });
    setG({ game, chess: new Chess(), me: setup.color }); setMoved(false);
  };

  if (askColor) {
    const toMove = askColor.chess.turn();
    return (
      <Card className="max-w-md space-y-3">
        <div className="font-display text-lg font-semibold text-white">מי אתם במשחק הזה?</div>
        <p className="text-sm text-ink-300">{askColor.game.w} (לבן) נגד {askColor.game.b} (שחור). כרגע התור של {toMove === 'w' ? askColor.game.w : askColor.game.b}.</p>
        <div className="grid grid-cols-2 gap-2">{(['w', 'b'] as const).map((c) => <Button key={c} variant={c === toMove ? 'primary' : 'secondary'} onClick={() => { remember({ id: askColor.game.id, me: c }); setG({ ...askColor, me: c }); setAskColor(null); setMoved(false); }}>{c === 'w' ? askColor.game.w : askColor.game.b}</Button>)}</div>
      </Card>
    );
  }

  if (!g) return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">משחק חדש בקוד</div>
        <p className="text-sm text-ink-300">משחקים "בהתכתבות": עושים מהלך, שולחים לחבר הודעה עם קוד, החבר מדביק אותו באפליקציה, משחק ושולח חזרה. עובד בכל מכשיר — בלי חשבון ובלי חיבור בזמן אמת.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm"><span className="label">השם שלכם</span><input className="input mt-1" value={setup.me} maxLength={20} onChange={(e) => setSetup({ ...setup, me: e.target.value })} /></label>
          <label className="text-sm"><span className="label">שם החבר</span><input className="input mt-1" value={setup.friend} maxLength={20} placeholder="למשל דני" onChange={(e) => setSetup({ ...setup, friend: e.target.value })} /></label>
        </div>
        <div className="grid grid-cols-2 gap-1.5">{(['w', 'b'] as const).map((c) => <button key={c} onClick={() => setSetup({ ...setup, color: c })} className={clsx('rounded-lg border py-2 text-sm', setup.color === c ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>אני {c === 'w' ? 'לבן' : 'שחור'}</button>)}</div>
        <Button className="w-full" onClick={create}>התחילו</Button>
      </Card>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">קיבלתם קוד מחבר?</div>
        <textarea dir="ltr" className="input min-h-[120px] font-mono text-xs" value={paste} placeholder="הדביקו כאן את כל ההודעה או רק את הקוד (CM1.…)" onChange={(e) => setPaste(e.target.value)} />
        {err && <Notice tone="error">{err}</Notice>}
        <Button disabled={!paste.trim()} onClick={load}>טענו את המשחק</Button>
      </Card>
    </div>
  );

  const { chess, me, game } = g;
  const hist = chess.history({ verbose: true });
  const lastM = hist[hist.length - 1];
  const r = resultOf(chess);
  const myTurn = chess.turn() === me && !r.over && !moved;
  const friend = me === 'w' ? game.b : game.w;
  const code = encodeGame({ ...game, m: hist.map(uciOf).join(' ') });
  const msg = `♟️ ChessMind — ${game.w} נגד ${game.b}. ${lastM ? `שיחקתי ${lastM.san}. ` : ''}${r.over ? r.text : 'תורך!'}\nפתחו את האפליקציה ← "שחקו נגד חברים" ← "בקוד / וואטסאפ" והדביקו:\n${code}`;
  const onMove = (from: string, to: string, promotion?: string) => {
    if (!myTurn) return false;
    const c = cloneGame(chess);
    try { c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setG({ ...g, chess: c }); setMoved(true);
    if (resultOf(c).over) saveGame(cloneGame(c), me, friend, 'link');
    return true;
  };
  const undo = () => { const c = cloneGame(chess); c.undo(); setG({ ...g, chess: c }); setMoved(false); };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="mx-auto w-full" style={{ maxWidth: 'min(100%, max(320px, calc(100dvh - 250px)))' }}>
        <PlayerBar name={friend} active={chess.turn() !== me && !r.over} fen={chess.fen()} side={me === 'w' ? 'b' : 'w'} />
        <Board id="link-board" fen={chess.fen()} orientation={me === 'w' ? 'white' : 'black'} onMove={myTurn ? onMove : undefined} lastMove={lastM ? [lastM.from, lastM.to] : null} fit={false} />
        <PlayerBar name={me === 'w' ? game.w : game.b} sub={myTurn ? 'תורכם — שחקו מהלך אחד ושלחו' : undefined} active={myTurn} fen={chess.fen()} side={me} />
      </div>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">{r.over ? r.text : myTurn ? 'תורכם' : moved ? 'עכשיו שלחו לחבר' : `ממתינים ל${friend}`}</div>
        {(moved || r.over || chess.turn() !== me) && (
          <div className="space-y-2">
            <textarea readOnly dir="auto" className="input min-h-[110px] text-xs" value={msg} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={() => navigator.clipboard?.writeText(msg).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>העתיקו</Button>
              <Button size="sm" variant="secondary" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener')}>שלחו בוואטסאפ</Button>
              {typeof navigator.share === 'function' && <Button size="sm" variant="ghost" onClick={() => navigator.share({ text: msg }).catch(() => {})}>שיתוף…</Button>}
              {moved && !r.over && <Button size="sm" variant="ghost" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={undo}>שיניתי את דעתי</Button>}
            </div>
          </div>
        )}
        {!r.over && chess.turn() !== me && (
          <div className="space-y-2">
            <textarea dir="ltr" className="input min-h-[70px] font-mono text-xs" value={paste} placeholder="כשהחבר עונה — הדביקו כאן את הקוד שלו" onChange={(e) => setPaste(e.target.value)} />
            {err && <Notice tone="error">{err}</Notice>}
            <Button size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} disabled={!paste.trim()} onClick={() => {
              setErr(null); const d = decodeGame(paste);
              if ('error' in d) { setErr(d.error); return; }
              if (d.game.id !== game.id) { setErr('זה קוד של משחק אחר.'); return; }
              const ours = hist.map(uciOf);
              const theirs = d.chess.history({ verbose: true }).map(uciOf);
              if (theirs.length <= ours.length || ours.some((u, i) => u !== theirs[i])) { setErr('בקוד הזה אין מהלך חדש של החבר (או שהמשחק שונה ממה שאצלכם).'); return; }
              setG({ ...g, chess: d.chess }); setMoved(false); setPaste('');
              if (resultOf(d.chess).over) saveGame(cloneGame(d.chess), me, friend, 'link');
            }}>טענו את התשובה</Button>
          </div>
        )}
        {r.over && <Button icon={<LineChart className="h-4 w-4" />} onClick={() => onReview(chess.history(), me)}>ניתוח המשחק</Button>}
        <Button size="sm" variant="ghost" onClick={() => { setG(null); setPaste(''); }}>משחק אחר</Button>
        <p className="text-[11px] text-ink-500">כל מהלך בקוד נבדק לחוקיות עם chess.js — קוד עם מהלך לא חוקי נדחה.</p>
      </Card>
    </div>
  );
}
