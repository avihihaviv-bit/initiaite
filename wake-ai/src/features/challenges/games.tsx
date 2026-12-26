import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { OPS, operatorQuestion, REACTION_LIMIT, reactionWait, seriesQuestion, slide, slideBoard, slideMoves, slideSolved, StepCounter, stroopQuestion, typedRight, typedUpTo } from '../../domain/games';
import { logicQuestion } from '../../domain/logic';
import { COLORS } from '../../domain/memory';
import { askMotion } from '../../services/motion';
import { isWeb } from '../../services/native';
import { useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, buzz, Field, Ltr, Progress, Row, tap, Touch, Txt } from '../../ui/kit';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { useKept } from './kept';
import { useMotion } from './useMotion';
import type { ChallengeProps } from './props';

export const COLOR: Record<string, string> = { violet: '#8F7DFF', blue: '#3D7BFF', cyan: '#45D3EA', amber: '#FFB84C', rose: '#FF6F91', green: '#4FDDA0' };

/** Rounds of "one question, a few answers". A wrong answer costs a new question, so guessing takes longer than thinking. */
function Quiz<Q>({ name, make, config, onDone, active, render, options, right, wide }: ChallengeProps & { name: string; make: () => Q; render: (q: Q) => React.ReactNode; options: (q: Q) => string[]; right: (q: Q, i: number) => boolean; wide?: boolean }) {
  const t = useT(), c = useTheme();
  const [i, setI] = useKept(`${name}.i`, () => 0), [q, setQ] = useKept<Q>(`${name}.q`, make), [mistakes] = useKept(`${name}.mistakes`, () => ({ current: 0 })), [wrong, setWrong] = useState(false);
  const answer = (k: number) => {
    active();
    if (!right(q, k)) { buzz(false); mistakes.current++; setWrong(true); return setQ(make()); }
    buzz(true); setWrong(false);
    if (i + 1 >= config.count) onDone(mistakes.current); else { setI(i + 1); setQ(make()); }
  };
  return (
    <View style={{ gap: space.l, flex: 1 }}>
      <Txt v="small" color={c.dim} center>{t.question(i + 1, config.count)}</Txt><Progress value={i / config.count} />
      <View style={{ flex: 1, justifyContent: 'center', minHeight: 120 }}>{render(q)}</View>
      <Txt v="small" color={c.bad} center accessibilityLiveRegion="polite">{wrong ? t.wrong : ' '}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, justifyContent: 'center' }}>
        {options(q).map((o, k) => <Touch key={`${i}${o}`} label={o} testID={`answer-${k}`} onPress={() => answer(k)} style={{ minWidth: wide ? 280 : 132, minHeight: 60, borderRadius: radius.m, paddingHorizontal: space.l, paddingVertical: space.m, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Txt v="heading" center>{o}</Txt></Touch>)}
      </View>
    </View>
  );
}
export const OperatorChallenge = (p: ChallengeProps) => { const t = useT(); return <Quiz {...p} name="operator" make={() => operatorQuestion(p.config.difficulty)} options={() => [...OPS]} right={(q, i) => OPS[i] === q.answer} render={q => <><Txt center>{t.chooseSign}</Txt><Ltr v="big" testID="operator-prompt" style={{ textAlign: 'center' }}>{`${q.a}  ?  ${q.b}  =  ${q.result}`}</Ltr></>} />; };
export const SeriesChallenge = (p: ChallengeProps) => { const t = useT(); return <Quiz {...p} name="series" make={() => seriesQuestion(p.config.difficulty)} options={q => q.options.map(String)} right={(q, i) => q.options[i] === q.answer} render={q => <><Txt center>{t.nextNumber}</Txt><Ltr v="big" testID="series-prompt" style={{ textAlign: 'center', fontSize: q.shown.length > 5 ? 30 : 38 }}>{`${q.shown.join(', ')}, ?`}</Ltr></>} />; };
export const LogicChallenge = (p: ChallengeProps) => { const { prefs } = useStore(); return <Quiz wide {...p} name="logic" make={() => logicQuestion(p.config.difficulty, prefs.language)} options={q => q.options} right={(q, i) => q.answer === i} render={q => <Txt v="heading" center testID="logic-prompt">{q.prompt}</Txt>} />; };
export const StroopChallenge = (p: ChallengeProps) => { const t = useT(), set = COLORS.slice(0, { easy: 4, medium: 5, hard: 6 }[p.config.difficulty]); return <Quiz {...p} name="stroop" make={() => stroopQuestion(set)} options={() => set.map(x => t.colors[x] as string)} right={(q, i) => set[i] === q.ink} render={q => <><Txt center>{t.inkQuestion}</Txt><Txt v="hero" center testID={`ink-${q.ink}`} color={COLOR[q.ink]} style={{ fontSize: 60, lineHeight: 76, fontWeight: '800' }}>{t.colors[q.word] as string}</Txt></>} />; };

export function TypingChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), pool = t.sentences, len = { easy: 0, medium: 2, hard: 4 }[config.difficulty];
  const make = (i: number) => { const base = config.phrase || (pool[(Math.floor(Math.random() * pool.length))] as string); return !config.phrase && len + i > 1 ? `${base}. ${pool[Math.floor(Math.random() * pool.length)]}` : base; };
  const [i, setI] = useKept('typing.i', () => 0), [want, setWant] = useKept('typing.want', () => make(0)), [got, setGot] = useKept('typing.got', () => ''), [mistakes] = useKept('typing.mistakes', () => ({ current: 0 })), [wrong, setWrong] = useState(false);
  const submit = () => {
    if (!typedRight(want, got)) { buzz(false); mistakes.current++; return setWrong(true); }
    buzz(true); setGot('');
    if (i + 1 >= config.count) onDone(mistakes.current); else { setI(i + 1); setWant(make(i + 1)); }
  };
  return (
    <View style={{ gap: space.l }}>
      <Txt v="small" color={c.dim} center>{t.question(i + 1, config.count)}</Txt><Txt center color={c.dim}>{t.typeThis}</Txt>
      <Txt v="title" center testID="typing-prompt">{want}</Txt><Progress value={typedUpTo(want, got)} color={c.cyan} />
      <Field label={t.typeThis} placeholder={t.typingHint} testID="typing-input" value={got} multiline autoCorrect={false} autoCapitalize="none" spellCheck={false} contextMenuHidden onChangeText={v => { active(); setWrong(false); /* no pasting */ setGot(v.length > got.length + 12 ? got : v); }} style={{ minHeight: 90 }} />
      <Txt v="small" color={c.bad} center>{wrong ? t.wrong : ' '}</Txt><Button testID="typing-submit" title={t.confirm} disabled={!got} onPress={submit} />
    </View>
  );
}

export function SlideChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), [board, setBoard] = useKept('slide.board', () => slideBoard(config.difficulty)), done = useRef(false);
  const n = Math.sqrt(board.length), size = n === 3 ? 92 : 70, open = slideMoves(board);
  const press = (i: number) => {
    if (done.current || !open.includes(i)) return;
    active(); const next = slide(board, i); setBoard(next);
    if (slideSolved(next)) { done.current = true; buzz(true); setTimeout(() => onDone(0), 350); }
  };
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l }}>
      <Txt center color={c.dim}>{t.slideHint}</Txt>
      <View style={{ direction: 'ltr', width: n * (size + 6), flexDirection: 'row', flexWrap: 'wrap' }}>
        {board.map((v, i) => <View key={i} style={{ width: size, height: size, margin: 3 }}>{v > 0 && <Touch label={String(v)} testID={`tile-${v}`} onPress={() => press(i)} style={{ width: size, height: size, borderRadius: radius.m, backgroundColor: v === i + 1 ? c.button : c.raised, alignItems: 'center', justifyContent: 'center' }}><Ltr v="title" color={v === i + 1 ? c.onAccent : c.text}>{v}</Ltr></Touch>}</View>)}
      </View>
    </View>
  );
}

export function ReactionChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), [n, setN] = useKept('reaction.n', () => 0), [mistakes] = useKept('reaction.mistakes', () => ({ current: 0 }));
  const [go, setGo] = useState(0), [note, setNote] = useState(''), [round, setRound] = useState(0), limit = REACTION_LIMIT[config.difficulty];
  useEffect(() => { const id = setTimeout(() => setGo(Date.now()), reactionWait()); return () => clearTimeout(id); }, [round]);
  const press = () => {
    active();
    const ms = go ? Date.now() - go : 0;
    setGo(0); setRound(r => r + 1);
    if (!go || ms > limit) { mistakes.current++; buzz(false); return setNote(go ? t.tooSlow(ms) : t.tooSoon); }
    buzz(true); setNote(t.reactionOk(ms));
    if (n + 1 >= config.count) onDone(mistakes.current); else setN(n + 1);
  };
  return (
    <View style={{ flex: 1, gap: space.l }}>
      <Txt v="small" color={c.dim} center>{t.question(n + 1, config.count)}</Txt><Progress value={n / config.count} /><Txt center color={c.dim}>{t.reactionStart}</Txt>
      {/* Reacts on press-in: waiting for the finger to lift would add its own delay. */}
      <View accessible accessibilityRole="button" accessibilityLabel={go ? t.tapNow : t.wait} testID={go ? 'reaction-go' : 'reaction-wait'} onStartShouldSetResponder={() => true} onResponderGrant={press} style={{ flex: 1, minHeight: 260, borderRadius: radius.l, backgroundColor: go ? '#1FA870' : c.raised, alignItems: 'center', justifyContent: 'center' }}><Txt v="title" color={go ? '#fff' : c.dim}>{go ? t.tapNow : t.wait}</Txt></View>
      <Txt center color={c.dim} accessibilityLiveRegion="polite">{note || ' '}</Txt>
    </View>
  );
}

export function StepsChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), [n, setN] = useKept('steps.n', () => 0), [before] = useState(n), [counter] = useState(() => new StepCounter()), last = useRef(n), done = useRef(false);
  const missing = useMotion(({ x, y, z }) => {
    const count = before + counter.push(x, y, z, Date.now());
    if (count === last.current || done.current) return;
    last.current = count; active(); setN(Math.min(count, config.count));
    if (count >= config.count) { done.current = true; buzz(true); onDone(0); } else if (count % 10 === 0) tap();
  });
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l }}><Icon name="steps" size={110} color={c.violet} /><Txt v="title" center>{missing ? t.noMotion : t.stepsHint}</Txt>{missing && isWeb && <Button kind="soft" title={t.start} onPress={() => void askMotion()} />}<Row><Ltr v="hero" testID="steps">{`${n}/${config.count}`}</Ltr></Row><View style={{ width: '100%' }}><Progress value={n / config.count} /></View></View>;
}
