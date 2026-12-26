import { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Linking, View } from 'react-native';
import { activeUntil, NEVER_BLOCK, SOCIAL_PACKAGES, type FocusRule } from '../domain/focus';
import { addRule, canBlock, newRule, removeRule } from '../services/focus';
import { Blocker, isIos } from '../services/native';
import { useStore } from '../services/store';
import { clock, clockAt, countdown } from '../ui/format';
import { Icon } from '../ui/Icon';
import { Button, Card, Chip, Dialog, Field, IconButton, Ltr, Row, Screen, Toggle, Touch, Txt, Wrap } from '../ui/kit';
import { radius, space, useT, useTheme } from '../ui/theme';
import { useNow } from '../ui/useNow';
import { Wheel } from '../ui/Wheel';

type App = { id: string; name: string; icon: string | null };

function AppList({ apps, chosen, onChange }: { apps: App[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  const t = useT(), c = useTheme(), [q, setQ] = useState('');
  const social = apps.filter(a => SOCIAL_PACKAGES.includes(a.id)).map(a => a.id), shown = apps.filter(a => a.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => Number(social.includes(b.id)) - Number(social.includes(a.id)));
  return (
    <View style={{ gap: space.s }}>
      {social.length > 0 && <Wrap><Chip role="checkbox" testID="social-set" title={`${t.socialSet} (${social.length})`} selected={social.every(x => chosen.includes(x))} onPress={() => onChange(social.every(x => chosen.includes(x)) ? chosen.filter(x => !social.includes(x)) : [...new Set([...chosen, ...social])])} /></Wrap>}
      <Field label={t.searchApps} value={q} onChangeText={setQ} />
      {shown.map(a => { const on = chosen.includes(a.id); return (
        <Touch key={a.id} role="checkbox" selected={on} label={a.name} testID={`app-${a.id}`} onPress={() => onChange(on ? chosen.filter(x => x !== a.id) : [...chosen, a.id])} style={{ minHeight: 52, justifyContent: 'center' }}>
          <Row>{a.icon ? <Image source={{ uri: a.icon }} style={{ width: 34, height: 34 }} /> : <Icon name="lock" color={c.dim} />}<Txt style={{ flex: 1 }}>{a.name}</Txt><View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: on ? c.button : c.line, backgroundColor: on ? c.button : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={16} color={c.onAccent} />}</View></Row>
        </Touch>); })}
    </View>
  );
}
function TimeRow({ label, value, onChange }: { label: string; value: number; onChange: (m: number) => void }) {
  const t = useT();
  return <View style={{ alignItems: 'center', gap: space.s }}><Txt v="small">{label}</Txt><View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center' }}><Wheel label={`${label}, ${t.hour}`} count={24} value={Math.floor(value / 60)} onChange={h => onChange(h * 60 + value % 60)} /><Ltr v="heading">:</Ltr><Wheel label={`${label}, ${t.minute}`} count={60} value={value % 60} onChange={m => onChange(Math.floor(value / 60) * 60 + m)} /></View></View>;
}

export default function Focus() {
  const t = useT(), c = useTheme(), now = useNow(15_000), { prefs } = useStore(), rules = prefs['device.focus'];
  const [status, setStatus] = useState<{ usage: boolean; overlay: boolean } | null>(null), [apps, setApps] = useState<App[]>([]), [chosen, setChosen] = useState<string[]>(() => rules[rules.length - 1]?.apps ?? []), [minutes, setMinutes] = useState(60), [open, setOpen] = useState(false), [edit, setEdit] = useState<FocusRule | null>(null), [asking, setAsking] = useState<string | null>(null);
  const look = useCallback(() => { void Blocker?.status().then(setStatus).catch(() => {}); }, []);
  useEffect(() => {
    if (!Blocker) return;
    look();
    void Blocker.listApps().then(list => { const ok = list.filter(a => !NEVER_BLOCK.test(a.id)); setApps(ok); setChosen(x => (x.length ? x : ok.filter(a => SOCIAL_PACKAGES.includes(a.id)).map(a => a.id))); }).catch(() => {});
    const s = AppState.addEventListener('change', x => { if (x === 'active') look(); });
    return () => s.remove();
  }, [look]);
  if (!canBlock) return (
    <Screen back title={t.focus}><Card><Row><Icon name="lock" color={c.warn} /><Txt v="heading" style={{ flex: 1 }}>{isIos ? t.focusIosTitle : t.focusWebTitle}</Txt></Row>{(isIos ? t.focusIos : t.focusWeb).map(x => <Txt key={x} color={c.dim}>{x}</Txt>)}{isIos && <Button kind="soft" title={t.openScreenTime} onPress={() => void Linking.openSettings()} />}</Card></Screen>
  );
  const ready = !!status?.usage && status.overlay, running = rules.filter(r => activeUntil(r, now)), until = Math.max(0, ...running.map(r => activeUntil(r, now) ?? 0)), weekly = rules.filter(r => r.start === null);
  const end = async () => { for (const r of running) await (r.start !== null ? removeRule(r.id) : addRule({ ...r, enabled: false })); };
  const names = (ids: string[]) => ids.map(x => apps.find(a => a.id === x)?.name).filter(Boolean).slice(0, 4).join(', ') || t.appsChosen(ids.length);
  if (edit) return (
    <Screen back title={t.addSchedule} footer={<Row><Button kind="soft" title={t.cancel} style={{ flex: 1 }} onPress={() => setEdit(null)} /><Button title={t.save} testID="focus-save" disabled={!edit.days.length || !edit.apps.length} style={{ flex: 1 }} onPress={() => { void addRule(edit); setEdit(null); }} /></Row>}>
      <Card><Field label={t.nameIt} value={edit.name} maxLength={40} onChangeText={name => setEdit({ ...edit, name })} /><Row style={{ gap: 6 }}>{t.daysShort.map((d, i) => { const on = edit.days.includes(i); return <Touch key={i} role="checkbox" selected={on} label={t.days[i]} testID={`focus-day-${i}`} onPress={() => setEdit({ ...edit, days: on ? edit.days.filter(x => x !== i) : [...edit.days, i].sort() })} style={{ flex: 1, height: 46, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.button : c.raised }}><Txt v="strong" color={on ? c.onAccent : c.dim}>{d}</Txt></Touch>; })}</Row></Card>
      <Card><TimeRow label={t.from} value={edit.from} onChange={from => setEdit({ ...edit, from })} /><TimeRow label={t.to} value={edit.to} onChange={to => setEdit({ ...edit, to })} /></Card>
      <Card><Txt v="heading">{t.focusApps}</Txt><AppList apps={apps} chosen={edit.apps} onChange={ids => setEdit({ ...edit, apps: ids })} /></Card>
    </Screen>
  );
  return (
    <Screen back title={t.focus}>
      <Txt color={c.dim}>{t.focusHint}</Txt>
      {!ready && status && <Card style={{ borderWidth: 1, borderColor: c.warn }}><Txt v="heading">{t.focusPermissions}</Txt>{([['usage', t.usage, t.usageHint], ['overlay', t.overlay, t.overlayHint]] as const).map(([k, title, hint]) => <Row key={k}><Icon name={status[k] ? 'check' : 'warning'} color={status[k] ? c.good : c.warn} /><View style={{ flex: 1 }}><Txt v="strong">{title}</Txt><Txt v="small" color={c.dim}>{hint}</Txt></View>{!status[k] && <Button kind="soft" title={t.fix} testID={`focus-${k}`} onPress={() => void Blocker?.openSettings(k)} />}</Row>)}</Card>}
      {until ? <Card testID="focus-running"><Row><Icon name="lock" color={c.good} /><View style={{ flex: 1 }}><Txt v="heading">{t.focusActive(clockAt(until, prefs.clock24))}</Txt><Txt v="small" color={c.dim}>{`${countdown(until - now.getTime(), t)} · ${names([...new Set(running.flatMap(r => r.apps))])}`}</Txt></View></Row><Button kind="soft" title={t.focusEnd} testID="focus-end" onPress={() => void end()} /></Card>
        : <Card>
          <Txt v="heading">{t.focusFor}</Txt><Wrap>{[15, 30, 60, 90, 120, 240].map(n => <Chip key={n} title={t.minutesShort(n)} selected={minutes === n} onPress={() => setMinutes(n)} />)}</Wrap>
          <Touch label={t.chooseApps} testID="focus-choose" onPress={() => setOpen(!open)}><Row style={{ minHeight: 48 }}><View style={{ flex: 1 }}><Txt v="strong">{t.focusApps}</Txt><Txt v="small" color={c.dim}>{chosen.length ? names(chosen) : t.chooseApps}</Txt></View><Txt v="small" color={c.cyan}>{t.appsChosen(chosen.length)}</Txt></Row></Touch>
          {open && <AppList apps={apps} chosen={chosen} onChange={setChosen} />}
          <Button title={t.focusStart} testID="focus-start" disabled={!ready || !chosen.length} onPress={() => { const s = Date.now(); void addRule(newRule({ apps: chosen, start: s, end: s + minutes * 60_000 })); setOpen(false); }} />
        </Card>}
      <Txt v="heading">{t.focusSchedules}</Txt>
      {!weekly.length && <Txt color={c.dim}>{t.focusEmpty}</Txt>}
      {weekly.map(r => <Card key={r.id}><Row><Touch style={{ flex: 1 }} label={`${t.edit} ${r.name}`} onPress={() => setEdit(r)}><View><Txt v="strong">{r.name || t.focus}</Txt><Ltr start>{`${clock(Math.floor(r.from / 60), r.from % 60, prefs.clock24)} – ${clock(Math.floor(r.to / 60), r.to % 60, prefs.clock24)}`}</Ltr><Txt v="small" color={c.dim}>{`${r.days.length === 7 ? t.everyDay : r.days.map(d => t.daysMid[d]).join(', ')} · ${names(r.apps)}`}</Txt></View></Touch><Toggle label={r.name || t.focus} value={r.enabled} onChange={enabled => void addRule({ ...r, enabled })} /><IconButton name="trash" color={c.bad} label={t.delete} onPress={() => setAsking(r.id)} /></Row></Card>)}
      <Wrap>{([[22, 7], [16, 18], [7, 9]] as const).map(([f, to], i) => <Chip key={f} role="button" icon="plus" title={t.scheduleNames[i] as string} testID={`focus-add-${i}`} onPress={() => setEdit(newRule({ name: t.scheduleNames[i] as string, apps: chosen, days: [0, 1, 2, 3, 4, 5, 6], from: f * 60, to: to * 60 }))} />)}</Wrap>
      <Card><Txt v="heading">{t.limitsTitle}</Txt>{t.focusLimits.map(x => <Txt key={x} v="small" color={c.dim}>{x}</Txt>)}</Card>
      <Dialog visible={!!asking} danger title={t.deleteScheduleQ} confirm={t.delete} onCancel={() => setAsking(null)} onConfirm={() => { if (asking) void removeRule(asking); setAsking(null); }} />
    </Screen>
  );
}
