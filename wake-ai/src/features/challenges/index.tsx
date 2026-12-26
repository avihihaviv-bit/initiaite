import { CameraView } from 'expo-camera';
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { isCorrect, mathQuestion, solve } from '../../domain/math';
import { memoryRound, type MemoryRound } from '../../domain/memory';
import { headDirection, PlankTimer, RepCounter, type HeadDirection, type Exercise, type PoseState } from '../../domain/pose';
import { ShakeCounter } from '../../domain/shake';
import { phraseMatches } from '../../domain/speech';
import type { ChallengeConfig, ChallengeKind, CustomSpec } from '../../domain/types';
import { askMotion } from '../../services/motion';
import { isWeb, Speech, speechOverNetwork } from '../../services/native';
import { useStore } from '../../services/store';
import { buzz, Button, Field, Ltr, Progress, Row, tap, Touch, Txt } from '../../ui/kit';
import { Icon } from '../../ui/Icon';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { say } from '../../services/voice';
import { isBody, NO_EFFORT, lacksTarget } from '../../domain/challenges';
import { COLOR, LogicChallenge, OperatorChallenge, ReactionChallenge, SeriesChallenge, SlideChallenge, StepsChallenge, StroopChallenge, TypingChallenge } from './games';
import './codes';
import { Kept, useKept } from './kept';
import { useMotion } from './useMotion';
import { PhotoChallenge } from './photo';
import { CameraGate, PoseCamera } from './PoseCamera';
import type { ChallengeProps } from './props';

const REST_S = 20, RESTS = 3;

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

/** Repetitions, or seconds for the plank. The count survives a rebuilt window and a rest. */
function RepsChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), plank = config.kind === 'plank';
  const counter = useMemo(() => (plank ? new PlankTimer() : new RepCounter(config.kind as Exercise)), [config.kind, plank]);
  const [done, setDone] = useKept('reps.done', () => 0), [before] = useState(done);
  const [s, setS] = useState<PoseState>({ reps: before, feedback: 'not_visible', confidence: 0, angle: null, progress: 0, quality: null });
  const [ready, setReady] = useKept('reps.ready', () => false), [rests, setRests] = useKept('reps.rests', () => RESTS), [resting, setResting] = useState(0), [lost, setLost] = useState(false);
  const finished = useRef(false), reps = useRef(before), paused = useRef(false), seenAt = useRef(0), spoken = useRef({ at: 0, what: '' });
  const coach = useCallback((what: string, gap: number) => { const now = Date.now(); if (now - spoken.current.at < gap || (what === spoken.current.what && now - spoken.current.at < 6000)) return; spoken.current = { at: now, what }; void say(what); }, []);
  const frame = useCallback((lm: Parameters<RepCounter['push']>[0], at: number, aspect: number) => {
    if (finished.current || paused.current) return;
    const pushed = counter.push(lm, at, aspect), next = { ...pushed, reps: Math.floor(pushed.reps) + before };
    setS(next);
    if (next.feedback !== 'not_visible' || !seenAt.current) seenAt.current = Date.now();
    setLost(Date.now() - seenAt.current > 5000);
    if (plank ? next.feedback === 'hold' || next.feedback === 'good' : next.progress > 0.25) active();
    if (next.reps > reps.current) {
      reps.current = next.reps; setDone(next.reps);
      if (!plank || next.reps % 5 === 0) { buzz(true); coach(String(next.reps), 0); }
    } else if (!['good', 'ready', 'hold', 'push_up'].includes(next.feedback)) coach(t.feedback[next.feedback], 3500);
    if (next.reps >= config.count) { finished.current = true; onDone(0); }
  }, [counter, config.count, onDone, active, before, setDone, plank, coach, t]);
  useEffect(() => {
    if (!resting) return;
    active();
    const id = setTimeout(() => { if (resting === 1) paused.current = false; setResting(resting - 1); }, 1000);
    return () => clearTimeout(id);
  }, [resting, active]);
  const resume = () => { paused.current = false; seenAt.current = 0; setResting(0); };
  if (!ready) return (
    <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
      <View style={{ alignItems: 'center' }}><Icon name={config.kind} size={96} color={c.violet} /></View>
      <Txt v="title" center>{plank ? `${t.kinds.plank}, ${t.seconds(config.count)}` : t.countOf(config.count, t.kinds[config.kind])}</Txt>
      <Txt v="heading" center>{t.place[config.kind] as string}</Txt>
      <Txt v="small" color={c.dim} center>{t.cameraPrivacy}</Txt><Txt v="small" color={c.dim} center>{t.formNote}</Txt>
      <Button title={t.start} onPress={() => setReady(true)} testID="pose-start" />
    </View>
  );
  const tone = s.feedback === 'good' || s.feedback === 'hold' ? c.good : s.feedback === 'not_visible' || s.feedback === 'get_in_position' ? c.warn : '#fff';
  return (
    <CameraGate>
      <View style={{ flex: 1, gap: space.m }}>
        <PoseCamera onFrame={frame}>
          <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.l, gap: space.s, backgroundColor: '#000B' }}>
            <Row><Ltr v="hero" color="#fff" testID="reps">{s.reps}</Ltr><View style={{ flex: 1 }}><Ltr v="heading" color="#C9D0EE">{`/ ${config.count}`}</Ltr><Txt v="small" color="#C9D0EE">{plank ? t.secondsWord : t.reps}</Txt></View><View style={{ alignItems: 'flex-end' }}><Txt v="small" color="#C9D0EE">{`${t.confidence} ${Math.round(s.confidence * 100)}%`}</Txt>{s.quality !== null && <Txt v="small" color="#C9D0EE" testID="quality">{`${t.technique} ${s.quality}%`}</Txt>}</View></Row>
            <Progress value={plank ? s.reps / config.count : s.progress} color={c.cyan} />
            <Txt v="heading" color={resting ? '#fff' : tone} accessibilityLiveRegion="polite">{resting ? t.resting(resting) : t.feedback[s.feedback]}</Txt>
            {lost && !resting && <Txt v="small" color={c.warn}>{t.notSeen}</Txt>}
          </View>
        </PoseCamera>
        {resting ? <Button kind="soft" icon="play" title={t.continueNow} onPress={resume} /> : <Button kind="soft" icon="pause" testID="rest" disabled={!rests} title={`${t.rest} · ${t.restsLeft(rests)}`} onPress={() => { paused.current = true; setRests(rests - 1); setResting(REST_S); }} />}
      </View>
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
  const t = useT(), c = useTheme(), [n, setN] = useKept('shake.n', () => 0), [before] = useState(n), [counter] = useState(() => new ShakeCounter()), last = useRef(n), done = useRef(false);
  const missing = useMotion(({ x, y, z }) => {
    const count = before + counter.push(x, y, z, Date.now());
    if (count === last.current || done.current) return;
    last.current = count; tap(); active(); setN(Math.min(count, config.count));
    if (count >= config.count) { done.current = true; onDone(0); }
  });
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l }}><Icon name="shake" size={110} color={c.violet} /><Txt v="title" center>{missing ? t.noMotion : t.shakeNow}</Txt>{missing && isWeb && <Button kind="soft" title={t.start} onPress={() => void askMotion()} />}<Ltr v="hero">{`${n}/${config.count}`}</Ltr><View style={{ width: '100%' }}><Progress value={n / config.count} /></View></View>;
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
function QrChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), { prefs } = useStore(), codes = prefs['device.codes'], target = codes.find(x => x.id === config.ref) ?? codes[codes.length - 1], saved = target?.code ?? prefs['device.qr'];
  const [wrong, setWrong] = useState(false), done = useRef(false);
  return <QrScanner message={wrong ? t.wrongCode : target ? `${t.scanSaved}: ${target.name}` : t.scanSaved} tone={wrong ? c.bad : undefined} onCode={code => {
    if (done.current) return;
    if (code === saved) { done.current = true; buzz(true); onDone(0); } else if (!wrong) { active(); setWrong(true); setTimeout(() => setWrong(false), 1500); }
  }} />;
}

function VoiceChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  const phrase = config.phrase || prefs.phrase || t.defaultPhrase;
  const [status, setStatus] = useState<'idle' | 'listening' | 'wrong' | 'network' | 'missing'>(Speech?.isAvailable() ? 'idle' : 'missing'), [heard, setHeard] = useState('');
  const network = useRef(speechOverNetwork.allowed), mistakes = useRef(0), done = useRef(false);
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
        : status === 'network' ? <><Txt center color={c.warn}>{t.speechNetwork}</Txt><Button title={t.speechUseNetwork} kind="soft" onPress={() => { network.current = speechOverNetwork.allowed = true; void listen(); }} /></>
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

const VIEWS: Partial<Record<ChallengeKind, (p: ChallengeProps) => React.ReactNode>> = {
  math: MathChallenge, operator: OperatorChallenge, series: SeriesChallenge, memory: MemoryChallenge, logic: LogicChallenge, typing: TypingChallenge, slide: SlideChallenge, reaction: ReactionChallenge, stroop: StroopChallenge,
  steps: StepsChallenge, shake: ShakeChallenge, photo: PhotoChallenge, qr: QrChallenge, voice: VoiceChallenge, head: HeadChallenge,
};
/** Plays any challenge. A challenge that cannot work here always has a way out: maths. */
export function ChallengeRunner({ config, onDone, onGiveUp, active }: Omit<ChallengeProps, 'onDone'> & { onGiveUp: (kind: ChallengeConfig['kind']) => void; onDone: (r: { kind: ChallengeConfig['kind']; mistakes: number }) => void }) {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  const [fallback, setFallback] = useKept('fallback', () => lacksTarget(config, prefs['device.photos'], prefs['device.codes'], prefs['device.qr']));
  const cfg: ChallengeConfig = useMemo(() => (fallback ? { kind: 'math', difficulty: 'medium', count: 3 } : config), [fallback, config]);
  const finished = useRef(false);
  const latest = useRef({ onDone, active });
  useEffect(() => { latest.current = { onDone, active }; });
  const done = useCallback((mistakes: number) => { if (!finished.current) { finished.current = true; latest.current.onDone({ kind: cfg.kind, mistakes }); } }, [cfg.kind]);
  const act = useCallback((level?: number) => latest.current.active(level), []);
  const p = { config: cfg, onDone: done, active: act }, View_ = isBody(cfg.kind) ? RepsChallenge : VIEWS[cfg.kind];
  const wayOut = !NO_EFFORT.includes(cfg.kind) || cfg.kind === 'head' || cfg.kind === 'voice' || cfg.kind === 'logic' || cfg.kind === 'typing' || (cfg.kind === 'custom' && !cfg.spec);
  return (
    <View style={{ flex: 1, gap: space.m }}>
      <View style={{ flex: 1 }}><Guard onError={() => { onGiveUp(cfg.kind); setFallback(true); }}>{cfg.kind === 'custom' ? cfg.spec && <CustomChallenge spec={cfg.spec} onDone={done} active={act} /> : View_ && <View_ {...p} />}</Guard></View>
      {wayOut && <Touch onPress={() => { onGiveUp(cfg.kind); setFallback(true); }} testID="cant-do" label={t.cantDo} style={{ alignItems: 'center', padding: space.m }}><Txt v="small" color={c.dim} style={{ textDecorationLine: 'underline' }}>{t.cantDo}</Txt><Txt v="small" color={c.faint}>{t.cantDoHint}</Txt></Touch>}
    </View>
  );
}
/** A crash inside a challenge must not take the alarm screen with it. */
class Guard extends Component<{ children: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); this.setState({ failed: false }); }
  render() { return this.state.failed ? null : this.props.children; }
}

export interface Mission { kind: ChallengeKind; startedAt: number; finishedAt: number; mistakes: number }
/** Several challenges in a row. What is already done stays done, even if Android rebuilds the window. */
export function MissionRunner({ missions, onDone, onGiveUp, active }: { missions: ChallengeConfig[]; active: ChallengeProps['active']; onGiveUp: (kind: ChallengeKind, startedAt: number) => void; onDone: (r: Mission[]) => void }) {
  const t = useT(), c = useTheme(), [results, setResults] = useKept<Mission[]>('run.results', () => []), [bags] = useKept<Record<string, unknown>[]>('run.bags', () => missions.map(() => ({}))), [started] = useKept('run.started', () => ({ current: Date.now() }));
  const i = results.length, config = missions[i], bag = bags[i];
  if (!config || !bag) return null;
  return (
    <View style={{ flex: 1, gap: space.m }}>
      {missions.length > 1 && <View style={{ gap: space.s }} testID="mission-progress"><Txt v="strong" center color={c.cyan}>{`${t.step(i + 1, missions.length)}: ${t.kinds[config.kind]}`}</Txt><Progress value={i / missions.length} color={c.cyan} /></View>}
      <Kept key={i} value={bag}>
        <ChallengeRunner config={config} active={active} onGiveUp={k => { onGiveUp(k, started.current); started.current = Date.now(); }} onDone={r => {
          const next = [...results, { ...r, startedAt: started.current, finishedAt: Date.now() }];
          started.current = Date.now();
          if (next.length >= missions.length) onDone(next); else setResults(next);
        }} />
      </Kept>
    </View>
  );
}
