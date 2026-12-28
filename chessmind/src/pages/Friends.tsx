import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Wifi, Link2, Smartphone, Copy, Share2, Flag, Handshake, LineChart, Undo2, Check, ClipboardPaste, RotateCcw, UserPlus } from 'lucide-react';
import { PageHeader, Card, Button, Notice, Spinner } from '../components/ui';
import { Act, ConfirmAct, RoomShell } from '../components/RoomShell';
import { ClockPicker, Field, Seg, Toggle } from '../components/BotLobby';
import { GameReviewView } from '../components/GameReview';
import { Clock, TIME_CONTROLS, useClock, type TimeControl } from '../components/Clock';
import { mergeMoves, replay, encodeGame, decodeGame, resultOf, newGameId, type LinkGame } from '../lib/friendgame';
import { acceptReply, parseLink, parseLocal, type LinkSave, type LocalSave } from '../lib/friendsave';
import { getRoom, insideArtifact, type NamedRoom, type Peer, type Room } from '../lib/live';
import { useProgress, type GameRecord } from '../store/progress';

type Mode = 'local' | 'live' | 'link';
interface Ending { winner: 'w' | 'b' | null; text: string }
const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');
const nickKey = 'cm-nick';
const other = (c: 'w' | 'b') => (c === 'w' ? 'b' : 'w');
const cloneGame = (g: Chess) => { const c = new Chess(); for (const m of g.history({ verbose: true })) c.move(m); return c; };
const COLORS = [{ v: 'w' as const, l: 'לבן' }, { v: 'b' as const, l: 'שחור' }];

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
      <PageHeader title="שחקו נגד חברים" />
      <div className="mb-4 max-w-xl"><Seg label="איך משחקים" value={mode} onChange={setMode} items={[
        { v: 'local', l: <><Smartphone className="h-4 w-4 shrink-0" />אותו מכשיר</> },
        { v: 'live', l: <><Wifi className="h-4 w-4 shrink-0" />אונליין</> },
        { v: 'link', l: <><Link2 className="h-4 w-4 shrink-0" />בקוד / וואטסאפ</> },
      ]} /></div>
      {mode === 'local' && <LocalGame onReview={(moves, me) => setReview({ moves, me })} />}
      {mode === 'live' && <LiveGame onReview={(moves, me) => setReview({ moves, me })} />}
      {mode === 'link' && <LinkGameView onReview={(moves, me) => setReview({ moves, me })} />}
    </div>
  );
}

/** An unfinished game that can be continued or thrown away. */
function ResumeCard({ title, text, onResume, onDelete }: { title: string; text: ReactNode; onResume: () => void; onDelete: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-ink-800 p-4">
      <div className="min-w-0 flex-1"><div className="font-semibold text-white">{title}</div><div className="text-sm text-ink-300">{text}</div></div>
      <Button onClick={onResume}>המשך משחק</Button><Button variant="ghost" onClick={onDelete}>מחיקה</Button>
    </div>
  );
}

/** Copy and WhatsApp buttons for a message the player sends to a friend. */
function SendButtons({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState('ok'); } catch { setState('fail'); }
    setTimeout(() => setState('idle'), 2500);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Share2 className="h-4 w-4" />} onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener')}>שליחה בוואטסאפ</Button>
        <Button variant="secondary" icon={state === 'ok' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} onClick={copy}>{state === 'ok' ? 'הועתק' : 'העתקה'}</Button>
      </div>
      {state === 'fail' && <p className="mt-2 text-sm text-orange-200">ההעתקה נחסמה בדפדפן. סמנו את הטקסט והעתיקו ידנית.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- same device

const LOCAL_KEY = 'cm-local-game';
function LocalGame({ onReview }: { onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const myName = useProgress((s) => s.profile.name) || 'אני';
  const [names, setNames] = useState({ w: myName, b: 'חבר' });
  const [me, setMe] = useState<'w' | 'b'>('w');
  const [flip, setFlip] = useState(true);
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[0]);
  const [game, setGame] = useState(() => new Chess());
  const [phase, setPhase] = useState<'setup' | 'playing' | 'over'>('setup');
  const [over, setOver] = useState<Ending | null>(null);
  const [saved, setSaved] = useState(() => parseLocal(localStorage.getItem(LOCAL_KEY)));
  const gameRef = useRef(game); gameRef.current = game;
  const clock = useClock((side) => end({ winner: other(side), text: `נגמר הזמן ל${names[side]}. ${names[other(side)]} ניצח/ה.` }));
  const playing = phase === 'playing';

  const end = (forced?: Ending) => {
    const c = gameRef.current; clock.stop(); localStorage.removeItem(LOCAL_KEY);
    saveGame(cloneGame(c), me, names[other(me)], 'local', forced);
    setOver(forced ?? resultOf(c)); setPhase('over');
  };
  const store = () => {
    const c = gameRef.current;
    if (!playing || resultOf(c).over) return;
    if (!c.history().length) { localStorage.removeItem(LOCAL_KEY); return; }
    const s: LocalSave = { moves: c.history({ verbose: true }).map(uciOf), names, me, tc: tc.id, left: clock.left, flip };
    localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
  };
  useEffect(store, [game, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => { setGame(new Chess()); setOver(null); setPhase('playing'); clock.reset(tc, 'w'); };
  const resume = () => {
    if (!saved) return;
    const s = saved.save; const t = TIME_CONTROLS.find((x) => x.id === s.tc) ?? TIME_CONTROLS[0];
    setNames(s.names); setMe(s.me); setFlip(s.flip !== false); setTc(t); setGame(saved.chess); setOver(null); setPhase('playing');
    clock.reset(t, saved.chess.turn()); if (t.base) clock.sync(s.left, saved.chess.turn());
  };
  const exit = () => { store(); clock.stop(); setPhase('setup'); setSaved(parseLocal(localStorage.getItem(LOCAL_KEY))); };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (!playing) return false;
    const next = cloneGame(game);
    try { next.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    clock.moved(game.turn());
    setGame(next); gameRef.current = next;
    if (resultOf(next).over) end();
    return true;
  };
  const undo = () => { const n = cloneGame(game); n.undo(); setGame(n); if (tc.base) clock.sync(clock.left, n.turn()); };

  if (phase === 'setup') return (
    <div className="max-w-4xl">
      {saved && <ResumeCard title="יש לכם משחק פתוח" text={`${saved.save.names.w} נגד ${saved.save.names.b}, אחרי ${Math.ceil(saved.save.moves.length / 2)} מהלכים`} onResume={resume} onDelete={() => { localStorage.removeItem(LOCAL_KEY); setSaved(null); }} />}
      <Card className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="לבן"><input aria-label="שם הלבן" className="input" value={names.w} maxLength={20} onChange={(e) => setNames({ ...names, w: e.target.value })} /></Field>
          <Field label="שחור"><input aria-label="שם השחור" className="input" value={names.b} maxLength={20} onChange={(e) => setNames({ ...names, b: e.target.value })} /></Field>
        </div>
        <Field label="מי מהם אתם? (להיסטוריה ולניתוח)"><Seg label="מי מהם אתם" value={me} onChange={setMe} items={[{ v: 'w', l: names.w || 'לבן' }, { v: 'b', l: names.b || 'שחור' }]} /></Field>
        </div>
        <div className="space-y-4">
        <Field label="שעון"><ClockPicker tc={tc} setTc={setTc} /></Field>
        <Toggle on={flip} set={setFlip} title="היפוך לוח אוטומטי" text="אחרי כל מהלך הלוח מסתובב לשחקן שבתור" />
        <Button className="w-full" size="lg" onClick={start}>התחילו משחק</Button>
        </div>
      </Card>
    </div>
  );

  const bottom = flip && playing ? game.turn() : me;
  const plies = game.history().length;
  const seat = (c: 'w' | 'b') => {
    const turn = playing && game.turn() === c;
    return { name: names[c] || (c === 'w' ? 'לבן' : 'שחור'), active: turn, status: turn ? (game.inCheck() ? 'שח! התור שלך' : 'התור שלך') : null, clock: tc.base ? <Clock ms={clock.left[c]} running={clock.running === c} /> : null };
  };
  const rematch = () => { setNames({ w: names.b, b: names.w }); setMe(other(me)); start(); };
  return (
    <RoomShell label="משחק על אותו מכשיר" boardId="local-board" game={game} bottom={bottom} opp={seat(other(bottom))} me={seat(bottom)} canMove={playing} onMove={onMove}
      onExit={exit} exitTitle={playing && plies ? 'המשחק נשמר ותוכלו להמשיך אותו' : undefined}
      menu={<Toggle on={flip} set={setFlip} title="היפוך לוח אוטומטי" text="אחרי כל מהלך הלוח מסתובב לשחקן שבתור" />}
      result={over && !playing ? { title: over.text, tone: over.winner ? 'win' : 'draw', piece: (over.winner ?? me) + 'K', canReview: plies >= 2, onReview: () => onReview(game.history(), me), note: plies >= 2 ? 'המשחק נשמר בהיסטוריה.' : 'המשחק קצר מדי לשמירה.', buttons: <><Button variant="secondary" onClick={rematch}>משחק חוזר בצבעים הפוכים</Button><Button variant="ghost" onClick={exit}>סיום</Button></> } : null}
      actions={() => playing ? (
        <>
          <Act icon={<Undo2 />} label="ביטול" title="ביטול המהלך האחרון, בהסכמה" disabled={!plies} onClick={undo} />
          <ConfirmAct icon={<Handshake />} label="תיקו" title="תיקו בהסכמה" onConfirm={() => end({ winner: null, text: 'תיקו בהסכמה.' })} />
          <ConfirmAct icon={<Flag />} label="כניעה" title="כניעה של מי שבתור" onConfirm={() => { const t = game.turn(); end({ winner: other(t), text: `${names[t]} נכנע/ה.` }); }} />
        </>
      ) : (
        <><Act icon={<LineChart />} label="ניתוח" disabled={plies < 2} onClick={() => onReview(game.history(), me)} /><Act icon={<RotateCcw />} label="משחק חוזר" onClick={rematch} /></>
      )} />
  );
}

// ---------------------------------------------------------------- live online (artifact room)

interface LiveState { code: string; color: 'w' | 'b'; tc: string; moves: string[]; left?: { w: number; b: number } }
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
  const [inside, setInside] = useState(false); // in the full-screen game (a saved game can also wait in the lobby)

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
  useEffect(() => { if (room) room.presence({ nick: nick.slice(0, 20), open: inside && st && st.moves.length === 0 ? st.code : null }).catch(() => {}); }, [room, nick, inside, st?.code, st?.moves.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (s: LiveState | null) => { setSt(s); if (s) localStorage.setItem(LIVE_KEY, JSON.stringify(s)); else localStorage.removeItem(LIVE_KEY); };
  const enter = (s: LiveState) => { save(s); setInside(true); };

  if (room === undefined) return <Card><Spinner label="מתחבר לחדר המשחקים…" />{slow && <p className="mt-2 text-xs text-ink-400">זה לוקח יותר מהרגיל. אם זה לא מתחבר — השתמשו במצב "בקוד / וואטסאפ".</p>}</Card>;
  if (room === null) return (
    <Notice tone="warn" title="משחק אונליין לא זמין בעותק הזה של האפליקציה">
      {insideArtifact()
        ? 'האפליקציה פתוחה ב־claude.ai, אבל אין לה חיבור לחדר המשחקים (ייתכן שאתם צופים דרך קישור ציבורי או לא מחוברים). פתחו אותה כשאתם מחוברים לחשבון.'
        : 'משחק בזמן אמת עובד כשהאפליקציה פתוחה בתוך claude.ai. כאן אפשר לשחק עם חבר על אותו מכשיר, או "בקוד / וואטסאפ" — זה עובד מכל מקום.'}
      <div className="mt-2 text-xs">איך מזמינים חבר: ב־claude.ai פותחים את האפליקציה ← כפתור Share ← מזמינים את החבר. החבר צריך חשבון claude.ai כדי להתחבר בזמן אמת.</div>
    </Notice>
  );

  if (st && inside) return <LiveMatch room={room} st={st} nick={nick} onSave={(patch) => save({ ...st, ...patch })} onExit={() => setInside(false)} onDone={() => localStorage.removeItem(LIVE_KEY)} onLeave={() => { save(null); setInside(false); }} onReview={onReview} />;

  const others = lobby.filter((p) => !p.isMe && typeof p.presence.nick === 'string');
  const open = others.filter((p) => typeof p.presence.open === 'string');
  return (
    <div>
    {st && <ResumeCard title="יש לכם משחק אונליין פתוח" text={<>קוד <b dir="ltr" className="font-mono">{st.code}</b>, {st.moves.length ? `אחרי ${Math.ceil(st.moves.length / 2)} מהלכים` : 'עוד לא התחיל'}</>} onResume={() => setInside(true)} onDelete={() => save(null)} />}
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">משחק חדש</div>
        <label className="block text-sm"><span className="label">הכינוי שלכם</span><input className="input mt-1" value={nick} maxLength={20} placeholder="למשל אבי" onChange={(e) => { setNick(e.target.value); localStorage.setItem(nickKey, e.target.value); }} /></label>
        <Field label="הצבע שלכם"><Seg label="הצבע שלכם" value={colorPick} onChange={setColorPick} items={[COLORS[0], { v: 'random', l: 'אקראי' }, COLORS[1]]} /></Field>
        <Field label="שעון"><ClockPicker tc={tc} setTc={setTc} /></Field>
        <Button className="w-full" disabled={!nick.trim()} onClick={() => enter({ code: newGameId(), color: colorPick === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPick, tc: tc.id, moves: [] })}>צרו משחק וקבלו קוד</Button>
      </Card>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">הצטרפות למשחק של חבר</div>
        <div className="flex gap-2"><input dir="ltr" className="input font-mono" value={joinCode} maxLength={8} placeholder="קוד, למשל k3v6q2" onChange={(e) => setJoinCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} />
          <Button disabled={joinCode.length < 4 || !nick.trim()} onClick={() => enter({ code: joinCode, color: 'w', tc: 'guest', moves: [] })}>הצטרפו</Button></div>
        {!nick.trim() && <p className="text-xs text-orange-200">כתבו כינוי כדי להצטרף.</p>}
        <div>
          <div className="label mb-1">מחוברים עכשיו ({others.length})</div>
          {others.length === 0 ? <p className="text-sm text-ink-400">אין כרגע אף אחד אחר באפליקציה. שלחו לחבר את הקוד אחרי שתיצרו משחק.</p> : (
            <ul className="space-y-1.5">{others.map((p) => (
              <li key={p.peer} className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2 text-sm">
                <span className="text-ink-100">{String(p.presence.nick).slice(0, 20)}</span>
                {typeof p.presence.open === 'string' ? <Button size="sm" disabled={!nick.trim()} onClick={() => enter({ code: String(p.presence.open).replace(/[^a-z0-9]/g, '').slice(0, 8), color: 'w', tc: 'guest', moves: [] })}>הצטרפו למשחק שלו/ה</Button> : <span className="text-xs text-ink-500">לא מחכה למשחק</span>}
              </li>))}</ul>
          )}
          {open.length > 0 && <p className="mt-1 text-[11px] text-ink-500">{open.length} מחכים ליריב.</p>}
        </div>
      </Card>
    </div>
    </div>
  );
}

function LiveMatch({ room, st, nick, onSave, onExit, onDone, onLeave, onReview }: { room: Room; st: LiveState; nick: string; onSave: (p: Partial<LiveState>) => void; onExit: () => void; onDone: () => void; onLeave: () => void; onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const onMoves = (moves: string[]) => onSave({ moves });
  const [nr, setNr] = useState<NamedRoom | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [peers, setPeers] = useState<readonly Peer[]>([]);
  const [color, setColor] = useState<'w' | 'b' | null>(st.tc === 'guest' && st.moves.length === 0 ? null : st.color);
  const [tcId, setTcId] = useState(st.tc);
  const [moves, setMoves] = useState(st.moves);
  const [over, setOver] = useState<Ending | null>(null);
  const [invite, setInvite] = useState(st.moves.length === 0 && st.tc !== 'guest');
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
  const seenName = useRef<string | null>(null); // keeps the name on screen if the friend disconnects
  if (opp) seenName.current = typeof opp.presence.nick === 'string' && opp.presence.nick ? opp.presence.nick.slice(0, 20) : 'חבר';
  const oppName = seenName.current ?? 'חבר';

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
  useEffect(() => { if (started) setInvite(false); }, [started]);
  // Nobody can move while the friend is away, so nobody's clock should run either. The effect below restarts it.
  useEffect(() => { if (!started && !over && tc.base && clock.running) clock.sync(clock.left, null); }, [started]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tc.base && !over && (clock.left.w || clock.left.b)) onSave({ left: clock.left }); }, [moves]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (started && tc.base && clock.running === null && !over && !chess.isGameOver()) { if (moves.length === 0) clock.reset(tc, 'w'); else clock.sync(clock.left.w || clock.left.b ? clock.left : st.left ?? { w: tc.base * 1000, b: tc.base * 1000 }, chess.turn()); } }, [started]); // eslint-disable-line react-hooks/exhaustive-deps

  // Take the opponent's moves (validated) and their game-ending signals.
  useEffect(() => {
    if (!opp || !color) return;
    opponentPeer.current = opp.peer;
    const theirColor = color === 'w' ? 'b' : 'w';
    const merged = mergeMoves(movesRef.current, opp.presence.moves, theirColor);
    if (merged) {
      // finishLive and the draw check below read the ref before the next render.
      movesRef.current = merged; setMoves(merged); onMoves(merged); setDrawOffered(null);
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
    savedRef.current = true; clock.stop(); onDone();
    const c = replay(movesRef.current) ?? new Chess();
    const r = forced ?? resultOf(c);
    saveGame(c, color, oppName, 'live', forced);
    setOver(r);
  }

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!color || !opp || over || chess.turn() !== color) return false;
    const c = replay(moves) ?? new Chess();
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const next = [...moves, uciOf(m)];
    clock.moved(color);
    setMoves(next); onMoves(next); setDrawOffered(null);
    if (resultOf(c).over) setTimeout(() => finishLive(), 50);
    return true;
  };

  const share = `בואו נשחק שחמט ב־ChessMind! פתחו את האפליקציה ← "שחקו נגד חברים" ← אונליין ← הצטרפות, והקלידו את הקוד: ${st.code}`;
  const myTurn = Boolean(color && chess.turn() === color && opp && !over);
  const mine = color ?? 'w'; const theirs = other(mine);
  const spectators = Math.max(0, peers.filter((p) => !p.isMe).length - 1);
  const shownLeft = clock.left.w || clock.left.b ? clock.left : st.left ?? { w: tc.base * 1000, b: tc.base * 1000 };
  const clockOf = (c: 'w' | 'b') => (tc.base && color ? <Clock ms={shownLeft[c]} running={clock.running === c} /> : null);
  const exit = () => { if (over) { onLeave(); return; } if (tc.base && (clock.left.w || clock.left.b)) onSave({ left: clock.left }); onExit(); };
  const review = () => color && onReview(chess.history(), color);
  if (err) return <Notice tone="error" title="שגיאה">{err} <button className="underline" onClick={onExit}>חזרה</button></Notice>;
  return (
    <RoomShell label="משחק אונליין" boardId="live-board" game={chess} bottom={mine} canMove={myTurn} onMove={onMove} onExit={exit} exitTitle={over ? undefined : 'המשחק נשמר במכשיר ותוכלו לחזור אליו'}
      opp={{ name: seenName.current ?? 'ממתינים ליריב', active: Boolean(opp && !over && !myTurn), clock: clockOf(theirs), status: over ? null : !nr ? 'מתחבר…' : !opp ? (seenName.current ? 'לא מחובר/ת כרגע' : 'עוד לא הצטרף/ה') : myTurn ? null : 'בתור' }}
      me={{ name: nick || 'אתם', active: myTurn, clock: clockOf(mine), status: myTurn ? (chess.inCheck() ? 'שח! תורכם' : 'תורכם') : null }}
      boardCard={drawOffered !== null && drawOffered >= 0 && !over && (
        <>
          <p className="text-sm text-ink-100"><b>{oppName}</b> מציע/ה תיקו.</p>
          <div className="mt-3 flex gap-2"><Button onClick={() => { nr?.presence({ drawAccept: moves.length }); finishLive({ winner: null, text: 'תיקו בהסכמה.' }); }}>מסכימים לתיקו</Button><Button variant="ghost" onClick={() => setDrawOffered(null)}>ממשיכים לשחק</Button></div>
        </>
      )} onEscape={() => setDrawOffered(null)}
      sheet={invite ? { title: 'הזמנת חבר', onClose: () => setInvite(false), body: (
        <>
          <div className="rounded-2xl bg-ink-800 p-4 text-center"><div className="text-sm text-ink-300">קוד המשחק</div><div dir="ltr" className="select-all font-mono text-4xl font-bold tracking-widest text-white">{st.code}</div></div>
          <SendButtons text={share} />
          <p className="text-sm leading-6 text-ink-300">החבר צריך גישה לאפליקציה ב־claude.ai (Share ← הזמנה) ולהיות מחובר לחשבון. השאירו את המשחק פתוח עד שיצטרף.</p>
          <p className="text-sm text-ink-300">{color ? `אתם משחקים ב${color === 'w' ? 'לבן' : 'שחור'}. ${tc.he}.` : 'הצבע ייקבע כשהמארח/ת יתחבר/ו.'}{spectators > 0 && ` ${spectators} צופים.`}</p>
        </>) } : null}
      result={over ? { title: over.text, tone: over.winner === null ? 'draw' : over.winner === color ? 'win' : 'loss', piece: (over.winner ?? mine) + 'K', canReview: moves.length >= 2, onReview: review, note: moves.length >= 2 ? 'המשחק נשמר בהיסטוריה.' : 'המשחק קצר מדי לשמירה.', buttons: <Button variant="secondary" onClick={onLeave}>משחק חדש</Button> } : null}
      actions={() => over ? (
        <><Act icon={<LineChart />} label="ניתוח" disabled={moves.length < 2} onClick={review} /><Act icon={<RotateCcw />} label="משחק חדש" onClick={onLeave} /></>
      ) : (
        <>
          <Act icon={<UserPlus />} label="הזמנה" onClick={() => setInvite(true)} />
          <Act icon={<Handshake />} label={drawOffered === -1 ? 'הוצע' : 'תיקו'} title="הצעת תיקו" disabled={!opp || drawOffered === -1} onClick={() => { nr?.presence({ drawOffer: moves.length }); setDrawOffered(-1); }} />
          <ConfirmAct icon={<Flag />} label="כניעה" disabled={!opp || !color} onConfirm={() => { nr?.presence({ resigned: true }); finishLive({ winner: theirs, text: 'נכנעתם.' }); }} />
        </>
      )} />
  );
}

// ---------------------------------------------------------------- by code / WhatsApp

interface LinkLocal { id: string; me: 'w' | 'b' }
const LINK_KEY = 'cm-link-games';
const LINK_NOW = 'cm-link-now';
const myLinkColors = (): Record<string, 'w' | 'b'> => { try { return JSON.parse(localStorage.getItem(LINK_KEY) || '{}'); } catch { return {}; } };

function LinkGameView({ onReview }: { onReview: (moves: string[], me: 'w' | 'b') => void }) {
  const myName = useProgress((s) => s.profile.name) || '';
  const [g, setG] = useState(() => parseLink(localStorage.getItem(LINK_NOW)));
  const [inside, setInside] = useState(false);
  const [sheet, setSheet] = useState<'send' | 'reply' | null>(null);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [setup, setSetup] = useState({ me: myName || 'אני', friend: '', color: 'w' as 'w' | 'b' });
  const [askColor, setAskColor] = useState<{ game: LinkGame; chess: Chess } | null>(null);

  useEffect(() => {
    if (!g) { localStorage.removeItem(LINK_NOW); return; }
    const s: LinkSave = { code: encodeGame({ ...g.game, m: g.chess.history({ verbose: true }).map(uciOf).join(' ') }), me: g.me, moved: g.moved };
    localStorage.setItem(LINK_NOW, JSON.stringify(s));
  }, [g]);
  // After a move, let it land on the board before offering the message to send.
  useEffect(() => { if (!inside || !g?.moved || resultOf(g.chess).over) return; const t = setTimeout(() => setSheet('send'), 700); return () => clearTimeout(t); }, [g, inside]);
  const enter = (d: { game: LinkGame; chess: Chess }, me: 'w' | 'b') => { setG({ ...d, me, moved: false }); setPaste(''); setErr(null); setSheet(null); setInside(true); };
  /** Take the friend's reply to the open game; the same path from the lobby and from inside the game. */
  const reply = () => {
    if (!g) return;
    const d = decodeGame(paste);
    if ('error' in d) { setErr(d.error); return; }
    const bad = acceptReply(g.chess.history({ verbose: true }).map(uciOf), g.game.id, d);
    if (bad) { setErr(bad); return; }
    enter({ game: g.game, chess: d.chess }, g.me);
    if (resultOf(d.chess).over) saveGame(cloneGame(d.chess), g.me, g.me === 'w' ? g.game.b : g.game.w, 'link');
  };

  const remember = (l: LinkLocal) => { const m = myLinkColors(); m[l.id] = l.me; localStorage.setItem(LINK_KEY, JSON.stringify(m)); };
  const load = () => {
    setErr(null);
    const d = decodeGame(paste);
    if ('error' in d) { setErr(d.error); return; }
    const known = myLinkColors()[d.game.id];
    if (g && d.game.id === g.game.id) reply();
    else if (known) enter(d, known);
    else setAskColor(d); // first time we see this game on this device
  };
  const create = () => {
    if (!setup.friend.trim()) { setErr('כתבו את שם החבר.'); return; }
    const game: LinkGame = { v: 1, id: newGameId(), w: setup.color === 'w' ? setup.me : setup.friend, b: setup.color === 'b' ? setup.me : setup.friend, m: '' };
    remember({ id: game.id, me: setup.color });
    enter({ game, chess: new Chess() }, setup.color);
  };

  if (askColor) {
    const toMove = askColor.chess.turn();
    return (
      <Card className="max-w-md space-y-3">
        <div className="font-display text-lg font-semibold text-white">מי אתם במשחק הזה?</div>
        <p className="text-sm text-ink-300">{askColor.game.w} (לבן) נגד {askColor.game.b} (שחור). כרגע התור של {toMove === 'w' ? askColor.game.w : askColor.game.b}.</p>
        <div className="grid grid-cols-2 gap-2">{(['w', 'b'] as const).map((c) => <Button key={c} variant={c === toMove ? 'primary' : 'secondary'} onClick={() => { remember({ id: askColor.game.id, me: c }); enter(askColor, c); setAskColor(null); }}>{c === 'w' ? askColor.game.w : askColor.game.b}</Button>)}</div>
      </Card>
    );
  }

  if (!g || !inside) return (
    <div>
    {g && <ResumeCard title={`משחק פתוח: ${g.game.w} נגד ${g.game.b}`} text={g.chess.turn() === g.me ? 'התור שלכם' : 'ממתינים לתשובה של החבר'} onResume={() => { setErr(null); setPaste(''); setInside(true); }} onDelete={() => setG(null)} />}
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">משחק חדש בקוד</div>
        <p className="text-sm text-ink-300">משחקים "בהתכתבות": עושים מהלך, שולחים לחבר הודעה עם קוד, החבר מדביק אותו באפליקציה, משחק ושולח חזרה. עובד בכל מכשיר — בלי חשבון ובלי חיבור בזמן אמת.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm"><span className="label">השם שלכם</span><input className="input mt-1" value={setup.me} maxLength={20} onChange={(e) => setSetup({ ...setup, me: e.target.value })} /></label>
          <label className="text-sm"><span className="label">שם החבר</span><input className="input mt-1" value={setup.friend} maxLength={20} placeholder="למשל דני" onChange={(e) => setSetup({ ...setup, friend: e.target.value })} /></label>
        </div>
        <Field label="הצבע שלכם"><Seg label="הצבע שלכם" value={setup.color} onChange={(color) => setSetup({ ...setup, color })} items={COLORS} /></Field>
        <Button className="w-full" onClick={create}>התחילו</Button>
      </Card>
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold text-white">קיבלתם קוד מחבר?</div>
        <textarea dir="ltr" className="input min-h-[120px] font-mono text-xs" value={paste} placeholder="הדביקו כאן את כל ההודעה או רק את הקוד (CM1.…)" onChange={(e) => setPaste(e.target.value)} />
        {err && <Notice tone="error">{err}</Notice>}
        <Button disabled={!paste.trim()} onClick={load}>טענו את המשחק</Button>
      </Card>
    </div>
    </div>
  );

  const { chess, me, game, moved } = g;
  const hist = chess.history({ verbose: true });
  const lastM = hist[hist.length - 1];
  const r = resultOf(chess);
  const myTurn = chess.turn() === me && !r.over;
  const friend = me === 'w' ? game.b : game.w;
  const code = encodeGame({ ...game, m: hist.map(uciOf).join(' ') });
  const msg = `♟️ ChessMind — ${game.w} נגד ${game.b}. ${lastM ? `שיחקתי ${lastM.san}. ` : ''}${r.over ? r.text : 'תורך!'}\nפתחו את האפליקציה ← "שחקו נגד חברים" ← "בקוד / וואטסאפ" והדביקו:\n${code}`;
  const onMove = (from: string, to: string, promotion?: string) => {
    if (!myTurn) return false;
    const c = cloneGame(chess);
    try { c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setG({ ...g, chess: c, moved: true });
    if (resultOf(c).over) saveGame(cloneGame(c), me, friend, 'link');
    return true;
  };
  const undo = () => { const c = cloneGame(chess); c.undo(); setSheet(null); setG({ ...g, chess: c, moved: false }); };
  const exit = () => { setInside(false); setSheet(null); setPaste(''); setErr(null); if (r.over) setG(null); };
  const review = () => { setG(null); onReview(chess.history(), me); };
  return (
    <RoomShell label="משחק בקוד" boardId="link-board" game={chess} bottom={me} canMove={myTurn} onMove={onMove} onExit={exit} exitTitle={r.over ? undefined : 'המשחק נשמר במכשיר ותוכלו לחזור אליו'}
      opp={{ name: friend, active: !myTurn && !r.over, status: !myTurn && !r.over ? 'ממתינים לתשובה' : null }}
      me={{ name: me === 'w' ? game.w : game.b, active: myTurn, status: myTurn ? (chess.inCheck() ? 'שח! תורכם' : 'תורכם') : null }}
      sheet={sheet === 'send' ? { title: `שלחו את המהלך ל${friend}`, onClose: () => setSheet(null), body: (
        <>
          <textarea readOnly dir="auto" aria-label="ההודעה לחבר" className="input min-h-[120px] text-xs" value={msg} onFocus={(e) => e.target.select()} />
          <SendButtons text={msg} />
          <p className="text-sm leading-6 text-ink-300">כשתגיע תשובה, הדביקו אותה בכפתור "תשובה".</p>
        </>) } : sheet === 'reply' ? { title: `התשובה של ${friend}`, onClose: () => setSheet(null), body: (
        <>
          <textarea dir="ltr" aria-label="הקוד של החבר" className="input min-h-[120px] font-mono text-xs" value={paste} placeholder="CM1.…" onChange={(e) => setPaste(e.target.value)} />
          {err && <Notice tone="error">{err}</Notice>}
          <Button disabled={!paste.trim()} onClick={reply}>טענו את התשובה</Button>
          <p className="text-sm text-ink-300">אפשר להדביק את כל ההודעה. כל מהלך נבדק לחוקיות.</p>
        </>) } : null}
      result={r.over ? { title: r.text, tone: r.winner === null ? 'draw' : r.winner === me ? 'win' : 'loss', piece: (r.winner ?? me) + 'K', canReview: hist.length >= 2, onReview: review, note: 'המשחק נשמר בהיסטוריה.', buttons: <>{moved && <Button variant="secondary" onClick={() => setSheet('send')}>שליחת המהלך ל{friend}</Button>}<Button variant="ghost" onClick={exit}>סיום</Button></> } : null}
      actions={() => r.over ? (
        <><Act icon={<LineChart />} label="ניתוח" disabled={hist.length < 2} onClick={review} />{moved && <Act icon={<Share2 />} label="שליחה" onClick={() => setSheet('send')} />}</>
      ) : (
        <>
          <Act icon={<Undo2 />} label="ביטול" title="ביטול המהלך לפני ששלחתם" disabled={!moved} onClick={undo} />
          <Act icon={<Share2 />} label="שליחה" title="שליחת המהלך לחבר" disabled={myTurn} onClick={() => setSheet('send')} />
          <Act icon={<ClipboardPaste />} label="תשובה" title="הדבקת התשובה של החבר" disabled={myTurn} onClick={() => { setErr(null); setSheet('reply'); }} />
        </>
      )} />
  );
}
