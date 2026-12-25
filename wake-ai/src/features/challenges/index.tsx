import { CameraView } from 'expo-camera';
import { Accelerometer } from 'expo-sensors';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { isCorrect, mathQuestion, solve } from '../../domain/math';
import { memoryRound, type MemoryRound } from '../../domain/memory';
import { headDirection, RepCounter, type HeadDirection, type PoseState } from '../../domain/pose';
import { ShakeCounter } from '../../domain/shake';
import { phraseMatches } from '../../domain/speech';
import type { ChallengeConfig, CustomSpec } from '../../domain/types';
import { Speech } from '../../services/native';
import { useStore } from '../../services/store';
import { buzz, Button, Field, Ltr, Progress, Row, tap, Touch, Txt } from '../../ui/kit';
import { Icon } from '../../ui/Icon';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { useKept } from './kept';
import { CameraGate, PoseCamera } from './PoseCamera';

export interface ChallengeProps {
  config: ChallengeConfig;
  onDone: (mistakes: number) => void;
  /** Called whenever the user makes a real effort; turns the alarm down for a while. 0 = silent, for the microphone. */
  active: (level?: number) => void;
}

const MathStep = ({ prompt, answer, onOk, onWrong, active }: { prompt: string; answer: number; onOk: () => void; onWrong: () => void; active: () => void }) => {
  const c = useTheme(), t = useT();
  const [value, setValue] = useState(''), [wrong, setWrong] = useState(false);
  const key = (k: string) => { tap(); active(); setWrong(false); setValue(v => (k === '⌫' ? v.slice(0, -1) : k === '−' ? (v.startsWith('-') ? v.slice(1) : `-${v}`) : v.length < 8 ? v + k : v)); };
  const submit = () => {
    if (!value || value === '-') return;
    if (isCorrect(value, answer)) { buzz(true); onOk(); } else { buzz(false); setWrong(true); setValue(''); onWrong(); }
  };
  return (
    <View style={{ gap: space.l }}>
      <Ltr v="big" testID="math-prompt" style={{ textAlign: 'center' }}>{prompt}</Ltr>
      <View style={{ minHeight: 64, borderRadius: radius.m, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: wrong ? c.bad : 'transparent' }}>
        <Ltr v="big" color={value ? c.text : c.faint}>{value || (/x/i.test(prompt) ? 'x = ?' : '?')}</Ltr>
      </View>
      <Txt v="small" color={c.bad} center accessibilityLiveRegion="polite">{wrong ? t.wrong : ' '}</Txt>
      <View style={{ direction: 'ltr', gap: space.s }}>
        {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['−', '0', '⌫']].map(r => (
          <Row key={r[0]} style={{ gap: space.s }}>{r.map(k => <Touch key={k} testID={`key-${k === '⌫' ? 'del' : k === '−' ? 'minus' : k}`} label={k === '⌫' ? t.delete : k} onPress={() => key(k)} style={{ flex: 1, height: 58, borderRadius: radius.m, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Ltr v="title" style={{ fontWeight: '500' }}>{k}</Ltr></Touch>)}</Row>
        ))}
      </View>
      <Button testID="math-submit" title={t.confirm} disabled={!value} onPress={submit} />
    </View>
  );
};

function MathChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme();
  const [i, setI] = useKept('math.i', () => 0), [q, setQ] = useKept('math.q', () => mathQuestion(config.difficulty));
  const [mistakes] = useKept('math.mistakes', () => ({ current: 0 }));
  return (
    <View style={{ gap: space.l }}>
      <Txt v="small" color={c.dim} center>{t.question(i + 1, config.count)}</Txt>
      <Progress value={i / config.count} />
      <MathStep key={q.prompt + i} prompt={q.prompt} answer={q.answer} active={active} onWrong={() => { mistakes.current++; }}
        onOk={() => { if (i + 1 >= config.count) onDone(mistakes.current); else { setI(i + 1); setQ(mathQuestion(config.difficulty)); } }} />
    </View>
  );
}

const COLOR: Record<string, string> = { violet: '#8F7DFF', blue: '#3D7BFF', cyan: '#45D3EA', amber: '#FFB84C', rose: '#FF6F91', green: '#4FDDA0' };
const Tile = ({ item, lit, onPress, size = 74, label, testID }: { item: string | null; lit?: boolean; onPress?: () => void; size?: number; label: string; testID?: string }) => {
  const c = useTheme(), color = item ? COLOR[item] : undefined;
  return (
    <Touch testID={testID} label={label} disabled={!onPress} onPress={onPress} style={{ width: size, height: size, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: color ?? (lit ? c.button : c.raised), borderWidth: 3, borderColor: lit ? c.text : 'transparent' }}>
      <Ltr v="title" color={lit ? c.onAccent : c.text}>{color ? ' ' : item ?? ' '}</Ltr>
    </Touch>
  );
};
function Sequence({ items, choices, showMs, onOk, onWrong, active }: { items: string[]; choices: string[]; showMs: number; onOk: () => void; onWrong: () => void; active: () => void }) {
  const t = useT(), c = useTheme();
  const [shown, setShown] = useState(0), [entered, setEntered] = useState(0), [wrong, setWrong] = useState(false), [run, setRun] = useState(0);
  const watching = shown < items.length;
  useEffect(() => {
    if (!watching) return;
    const id = setTimeout(() => setShown(s => s + 1), showMs + 250);
    return () => clearTimeout(id);
  }, [shown, watching, showMs, run]);
  const press = (x: string) => {
    active();
    if (x !== items[entered]) { buzz(false); setWrong(true); onWrong(); setEntered(0); setShown(0); setRun(r => r + 1); return; }
    setWrong(false);
    if (entered + 1 === items.length) { buzz(true); onOk(); } else setEntered(entered + 1);
  };
  return (
    <View style={{ alignItems: 'center', gap: space.xl }}>
      <Txt v="heading" center accessibilityLiveRegion="polite">{watching ? t.watch : t.repeatIt}</Txt>
      <View style={{ height: 130, justifyContent: 'center' }}>{watching ? <Tile key={`${run}-${shown}`} item={items[shown] ?? null} lit size={120} label={items[shown] ?? ''} testID="memory-show" /> : <Ltr v="big" color={c.dim}>{`${entered} / ${items.length}`}</Ltr>}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m, justifyContent: 'center', maxWidth: 300, opacity: watching ? 0.3 : 1 }}>{choices.map(x => <Tile key={x} item={x} label={x} onPress={watching ? undefined : () => press(x)} testID={`memory-${x}`} />)}</View>
      <Txt v="small" color={c.bad}>{wrong ? t.wrong : ' '}</Txt>
    </View>
  );
}
function Pairs({ items, onOk, onWrong, active }: { items: string[]; onOk: () => void; onWrong: () => void; active: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<number[]>([]), [found, setFound] = useState<string[]>([]);
  const seen = useRef(new Set<number>());
  const press = (i: number) => {
    if (open.length === 2 || open.includes(i) || found.includes(items[i] as string)) return;
    active();
    const next = [...open, i];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next as [number, number];
    if (items[a] === items[b]) {
      const f = [...found, items[a] as string];
      buzz(true); setFound(f); setOpen([]);
      if (f.length * 2 === items.length) onOk();
    } else {
      // Only a miss on a card already seen is a mistake; the first look has to be a guess.
      if (seen.current.has(b)) onWrong();
      setTimeout(() => setOpen([]), 700);
    }
    seen.current.add(a).add(b);
  };
  return (
    <View style={{ alignItems: 'center', gap: space.xl }}>
      <Txt v="heading" center>{t.findPairs}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m, justifyContent: 'center', maxWidth: 340 }}>
        {items.map((x, i) => { const up = open.includes(i) || found.includes(x); return <Tile key={i} item={up ? x : null} lit={found.includes(x)} label={up ? x : String(i + 1)} onPress={() => press(i)} />; })}
      </View>
    </View>
  );
}
function MemoryChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme();
  const [i, setI] = useKept('memory.i', () => 0), [round, setRound] = useKept<MemoryRound>('memory.round', () => memoryRound(config.difficulty, 0));
  const [mistakes] = useKept('memory.mistakes', () => ({ current: 0 }));
  const p = { onWrong: () => { mistakes.current++; }, active, onOk: () => { if (i + 1 >= config.count) onDone(mistakes.current); else { setI(i + 1); setRound(memoryRound(config.difficulty, i + 1)); } } };
  return (
    <View style={{ gap: space.l }}>
      <Txt v="small" color={c.dim} center>{t.question(i + 1, config.count)}</Txt>
      <Progress value={i / config.count} />
      {round.mode === 'cards' ? <Pairs key={i} items={round.items} {...p} /> : <Sequence key={i} items={round.items} choices={round.choices} showMs={round.showMs} {...p} />}
    </View>
  );
}

function RepsChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme();
  const counter = useMemo(() => new RepCounter(config.kind === 'squats' ? 'squats' : 'pushups'), [config.kind]);
  const [done, setDone] = useKept('reps.done', () => 0), [before] = useState(done);
  const [s, setS] = useState<PoseState>({ reps: before, feedback: 'not_visible', confidence: 0, angle: null, progress: 0 });
  const [ready, setReady] = useKept('reps.ready', () => false), finished = useRef(false), reps = useRef(before);
  const frame = useCallback((lm: Parameters<RepCounter['push']>[0], at: number, aspect: number) => {
    const pushed = counter.push(lm, at, aspect), next = { ...pushed, reps: pushed.reps + before };
    setS(next);
    if (next.progress > 0.25) active();
    if (next.reps > reps.current) { reps.current = next.reps; setDone(next.reps); buzz(true); }
    if (next.reps >= config.count && !finished.current) { finished.current = true; onDone(0); }
  }, [counter, config.count, onDone, active, before, setDone]);
  if (!ready) return (
    <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
      <View style={{ alignItems: 'center' }}><Icon name={config.kind === 'squats' ? 'squats' : 'pushups'} size={96} color={c.violet} /></View>
      <Txt v="heading" center>{config.kind === 'squats' ? t.placeSquat : t.placePush}</Txt>
      <Txt v="small" color={c.dim} center>{t.cameraPrivacy}</Txt><Txt v="small" color={c.dim} center>{t.formNote}</Txt>
      <Button title={t.start} onPress={() => setReady(true)} testID="pose-start" />
    </View>
  );
  const tone = s.feedback === 'good' ? c.good : s.feedback === 'not_visible' || s.feedback === 'get_in_position' ? c.warn : '#fff';
  return (
    <CameraGate>
      <PoseCamera onFrame={frame}>
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.l, gap: space.s, backgroundColor: '#000B' }}>
          <Row><Ltr v="hero" color="#fff" testID="reps">{s.reps}</Ltr><View style={{ flex: 1 }}><Ltr v="heading" color="#C9D0EE">{`/ ${config.count}`}</Ltr><Txt v="small" color="#C9D0EE">{t.reps}</Txt></View><Txt v="small" color="#C9D0EE">{`${t.confidence} ${Math.round(s.confidence * 100)}%`}</Txt></Row>
          <Progress value={s.progress} color={c.cyan} />
          <Txt v="heading" color={tone} accessibilityLiveRegion="polite">{t.feedback[s.feedback]}</Txt>
        </View>
      </PoseCamera>
    </CameraGate>
  );
}

function HeadChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT();
  const [order] = useKept('head.order', () => Array.from({ length: config.count }, (_, i): HeadDirection => (i % 2 ? 'center' : Math.random() < 0.5 ? 'left' : 'right')));
  const [i, setI] = useKept('head.i', () => 0), [visible, setVisible] = useState(false);
  const at = useRef(i), held = useRef(0);
  const frame = useCallback((lm: Parameters<typeof headDirection>[0], time: number) => {
    const d = headDirection(lm);
    setVisible(!!d);
    if (at.current >= order.length) return;
    if (d !== order[at.current]) { held.current = 0; return; }
    if (!held.current) held.current = time;
    else if (time - held.current > 350) {
      held.current = 0; at.current++; buzz(true); active(); setI(at.current);
      if (at.current >= order.length) onDone(0);
    }
  }, [order, active, onDone, setI]);
  return (
    <CameraGate>
      <PoseCamera onFrame={frame}>
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.l, gap: space.s, backgroundColor: '#000B' }}>
          <Txt v="title" color="#fff" accessibilityLiveRegion="polite">{visible ? t.turnHead[order[Math.min(i, order.length - 1)] as HeadDirection] : t.showFace}</Txt>
          <Progress value={i / order.length} /><Txt v="small" color="#C9D0EE">{t.cameraPrivacy}</Txt>
        </View>
      </PoseCamera>
    </CameraGate>
  );
}

function ShakeChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme();
  const [n, setN] = useKept('shake.n', () => 0), [before] = useState(n);
  useEffect(() => {
    const counter = new ShakeCounter();
    let last = before;
    Accelerometer.setUpdateInterval(20);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const count = before + counter.push(x, y, z, Date.now());
      if (count === last) return;
      last = count; tap(); active(); setN(Math.min(count, config.count));
      if (count >= config.count) { sub.remove(); onDone(0); }
    });
    return () => sub.remove();
  }, [config.count, onDone, active, before, setN]);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l }}><Icon name="shake" size={110} color={c.violet} /><Txt v="title">{t.shakeNow}</Txt><Ltr v="hero">{`${n}/${config.count}`}</Ltr><View style={{ width: '100%' }}><Progress value={n / config.count} /></View></View>;
}

export function QrScanner({ onCode, message, tone }: { onCode: (code: string) => void; message: string; tone?: string }) {
  return (
    <CameraGate>
      <View style={{ flex: 1, minHeight: 360, borderRadius: radius.l, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'code128', 'datamatrix'] }} onBarcodeScanned={e => { if (e.data) onCode(e.data); }} />
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.l, backgroundColor: '#000B' }}><Txt v="heading" center color={tone ?? '#fff'} accessibilityLiveRegion="polite">{message}</Txt></View>
      </View>
    </CameraGate>
  );
}
function QrChallenge({ onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), saved = useStore().prefs['device.qr'];
  const [wrong, setWrong] = useState(false), done = useRef(false);
  return <QrScanner message={wrong ? t.wrongCode : t.scanSaved} tone={wrong ? c.bad : undefined} onCode={code => {
    if (done.current) return;
    if (code === saved) { done.current = true; buzz(true); onDone(0); } else if (!wrong) { active(); setWrong(true); setTimeout(() => setWrong(false), 1500); }
  }} />;
}

function VoiceChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  const phrase = config.phrase || prefs.phrase || t.defaultPhrase;
  const [status, setStatus] = useState<'idle' | 'listening' | 'wrong' | 'network' | 'missing'>(Speech?.isAvailable() ? 'idle' : 'missing'), [heard, setHeard] = useState('');
  const network = useRef(false), mistakes = useRef(0), done = useRef(false);
  useEffect(() => {
    if (!Speech) return;
    let last = '';
    const a = Speech.addListener('onResult', e => {
      last = e.text; setHeard(e.text); active(0);
      if (!done.current && phraseMatches(phrase, e.text)) { done.current = true; buzz(true); void Speech?.stop(); onDone(mistakes.current); }
    });
    const b = Speech.addListener('onEnd', e => {
      if (done.current) return;
      if (e.error === 'language' && !network.current) return setStatus('network');
      if (last) mistakes.current++;
      last = ''; active(1); setStatus(e.error === 'permission' ? 'missing' : 'wrong');
    });
    return () => { a.remove(); b.remove(); void Speech?.stop(); };
  }, [phrase, onDone, active]);
  const listen = async () => {
    try {
      if (!(await Speech?.requestPermission())?.granted) return setStatus('missing');
      setHeard(''); setStatus('listening'); active(0);
      await Speech?.start(t.speech, network.current);
    } catch { setStatus(network.current ? 'missing' : 'network'); active(1); }
  };
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: space.xl }}>
      <Txt color={c.dim} center>{t.sayThis}</Txt><Txt v="title" center>{`“${phrase}”`}</Txt>
      <Txt center color={c.dim} accessibilityLiveRegion="polite">{heard ? t.heard(heard) : ' '}</Txt>
      {status === 'missing' ? <Txt center color={c.warn}>{t.speechMissing}</Txt>
        : status === 'network' ? <><Txt center color={c.warn}>{t.speechNetwork}</Txt><Button title={t.speechUseNetwork} kind="soft" onPress={() => { network.current = true; void listen(); }} /></>
          : <><Txt center color={status === 'wrong' ? c.bad : c.dim}>{status === 'listening' ? t.listening : status === 'wrong' ? t.notMatched : ' '}</Txt><Button icon="mic" title={status === 'listening' ? t.listening : t.tapToSpeak} disabled={status === 'listening'} onPress={() => void listen()} /></>}
    </View>
  );
}

function CustomChallenge({ spec, onDone, active }: { spec: CustomSpec } & Omit<ChallengeProps, 'config'>) {
  const t = useT(), c = useTheme();
  const [i, setI] = useKept('custom.i', () => 0), [wrong, setWrong] = useState(false), [mistakes] = useKept('custom.mistakes', () => ({ current: 0 }));
  const step = spec.steps[i];
  const choices = useMemo(() => (step?.type === 'sequence' ? [...new Set(step.symbols)].sort() : []), [step]);
  if (!step) return null;
  const onOk = () => { setWrong(false); if (i + 1 >= spec.steps.length) onDone(mistakes.current); else setI(i + 1); };
  const onWrong = () => { mistakes.current++; };
  return (
    <View style={{ gap: space.l }}>
      <Txt v="heading" center>{spec.title}</Txt><Txt v="small" color={c.dim} center>{t.question(i + 1, spec.steps.length)}</Txt><Progress value={i / spec.steps.length} />
      {step.type === 'math' && <MathStep key={i} prompt={step.expression} answer={solve(step.expression) ?? 0} onOk={onOk} onWrong={onWrong} active={active} />}
      {step.type === 'sequence' && <Sequence key={i} items={step.symbols} choices={choices} showMs={step.showMs} onOk={onOk} onWrong={onWrong} active={active} />}
      {step.type === 'choice' && <View style={{ gap: space.m }}><Txt v="heading">{step.prompt}</Txt>{step.options.map((o, k) => <Button key={o} kind="soft" title={o} onPress={() => { active(); if (k === step.answerIndex) { buzz(true); onOk(); } else { buzz(false); setWrong(true); onWrong(); } }} />)}<Txt v="small" color={c.bad} center>{wrong ? t.wrong : ' '}</Txt></View>}
    </View>
  );
}

/** Plays any challenge. A challenge that cannot work here always has a way out: maths. */
export function ChallengeRunner({ config, onDone, onGiveUp, active }: Omit<ChallengeProps, 'onDone'> & { onGiveUp: (kind: ChallengeConfig['kind']) => void; onDone: (r: { kind: ChallengeConfig['kind']; mistakes: number }) => void }) {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  const [fallback, setFallback] = useKept('fallback', () => config.kind === 'qr' && !prefs['device.qr']);
  const cfg: ChallengeConfig = useMemo(() => (fallback ? { kind: 'math', difficulty: 'medium', count: 3 } : config), [fallback, config]);
  const finished = useRef(false);
  const latest = useRef({ onDone, active });
  useEffect(() => { latest.current = { onDone, active }; });
  const done = useCallback((mistakes: number) => { if (!finished.current) { finished.current = true; latest.current.onDone({ kind: cfg.kind, mistakes }); } }, [cfg.kind]);
  const act = useCallback((level?: number) => latest.current.active(level), []);
  const p = { config: cfg, onDone: done, active: act };
  return (
    <View style={{ flex: 1, gap: space.m }}>
      <View style={{ flex: 1 }}>
        {cfg.kind === 'math' && <MathChallenge {...p} />}{cfg.kind === 'memory' && <MemoryChallenge {...p} />}
        {(cfg.kind === 'pushups' || cfg.kind === 'squats') && <RepsChallenge {...p} />}{cfg.kind === 'head' && <HeadChallenge {...p} />}
        {cfg.kind === 'shake' && <ShakeChallenge {...p} />}{cfg.kind === 'qr' && <QrChallenge {...p} />}{cfg.kind === 'voice' && <VoiceChallenge {...p} />}
        {cfg.kind === 'custom' && cfg.spec && <CustomChallenge spec={cfg.spec} onDone={done} active={act} />}
      </View>
      {['pushups', 'squats', 'head', 'shake', 'qr', 'voice'].includes(cfg.kind) && <Touch onPress={() => { onGiveUp(cfg.kind); setFallback(true); }} testID="cant-do" label={t.cantDo} style={{ alignItems: 'center', padding: space.m }}><Txt v="small" color={c.dim} style={{ textDecorationLine: 'underline' }}>{t.cantDo}</Txt><Txt v="small" color={c.faint}>{t.cantDoHint}</Txt></Touch>}
    </View>
  );
}
