import { File, Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { openDb } from '../data/open';
import { exportAll } from '../data/repo';
import { ChallengePicker } from '../features/ChallengePicker';
import { SoundPicker } from '../features/SoundPicker';
import { deleteAccount, signIn, signOut, syncNow, useSession } from '../services/cloud';
import { cloudConfigured } from '../services/config';
import { eraseDevice, setPref, useStore } from '../services/store';
import { syncRules } from '../services/focus';
import { isIos, isWeb } from '../services/native';
import { Button, Card, Chip, Dialog, Field, Row, Screen, Setting, Toggle, Txt, Wrap } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

export default function Settings() {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore(), session = useSession();
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false), [ask, setAsk] = useState<'erase' | 'account' | null>(null);
  const run = async (work: () => Promise<string | void>) => { setBusy(true); setNote(null); try { const text = await work(); if (text) setNote({ text }); } catch (e) { setNote({ text: e instanceof Error && e.message ? `${t.failed} (${e.message})` : t.failed, bad: true }); } finally { setBusy(false); } };
  const login = (create: boolean) => run(async () => { const r = await signIn(email.trim(), password, create); setPassword(''); return r === 'confirm' ? t.checkEmail : t.synced; });
  const exportData = () => run(async () => {
    const json = JSON.stringify(await exportAll(await openDb()), null, 2);
    if (isWeb) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'wake-ai.json'; a.click(); return; }
    if (!isIos) { await Share.share({ message: json, title: 'wake-ai.json' }); return; }
    const f = new File(Paths.cache, 'wake-ai.json');
    if (f.exists) f.delete();
    f.create(); f.write(json);
    await Share.share({ url: f.uri });
  });
  return (
    <Screen back title={t.settings}>
      <Card onPress={() => router.push('/reliability')} label={t.reliability} testID="open-reliability"><Setting title={t.reliability} hint={t.reliabilityIntro} /></Card>
      <Card>
        <Txt v="heading">{t.appearance}</Txt>
        <Wrap>{(['dark', 'light', 'system'] as const).map(m => <Chip key={m} title={t.themes[m]} testID={`theme-${m}`} selected={prefs.theme === m} onPress={() => void setPref('theme', m)} />)}</Wrap>
        <Txt v="strong">{t.language}</Txt><Wrap><Chip title="English" testID="lang-en" selected={prefs.language === 'en'} onPress={() => void setPref('language', 'en')} /><Chip title="עברית" testID="lang-he" selected={prefs.language === 'he'} onPress={() => void setPref('language', 'he')} /></Wrap>
        <Setting title={t.speakReplies}><Toggle label={t.speakReplies} value={prefs.speak} onChange={v => void setPref('speak', v)} /></Setting>
        <Setting title={t.clock24}><Toggle label={t.clock24} value={prefs.clock24} onChange={v => void setPref('clock24', v)} /></Setting>
        <Field label={t.yourName} value={prefs.name} maxLength={40} onChangeText={v => void setPref('name', v)} />
      </Card>
      <Card><Txt v="heading">{t.defaults}</Txt><ChallengePicker value={prefs.challenge} onChange={v => void setPref('challenge', v)} /><Txt v="strong">{t.sound}</Txt><SoundPicker value={prefs.soundId} onChange={v => void setPref('soundId', v)} /><Txt v="strong">{t.voicePhrase}</Txt><Field label={t.voicePhrase} placeholder={t.defaultPhrase} value={prefs.phrase} maxLength={120} onChangeText={v => void setPref('phrase', v)} /></Card>
      <Card>
        <Txt v="heading">{t.cloud}</Txt>
        {!cloudConfigured ? <Txt color={c.dim}>{t.cloudOff}</Txt> : session ? <>
          <Txt>{t.signedInAs(session.email)}</Txt><Row><Button kind="soft" title={t.syncNow} disabled={busy} style={{ flex: 1 }} onPress={() => void run(async () => { await syncNow(); return t.synced; })} /><Button kind="soft" title={t.signOut} style={{ flex: 1 }} onPress={() => void run(signOut)} /></Row>
          <Setting title={t.cloudAi} hint={t.cloudAiHint}><Toggle label={t.cloudAi} value={prefs.cloudAi} onChange={v => void setPref('cloudAi', v)} /></Setting>
        </> : <>
          <Field label={t.email} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" /><Field label={t.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <Row><Button title={t.signIn} disabled={busy || !email || password.length < 6} style={{ flex: 1 }} onPress={() => void login(false)} /><Button kind="soft" title={t.signUp} disabled={busy || !email || password.length < 6} style={{ flex: 1 }} onPress={() => void login(true)} /></Row>
          <Txt v="small" color={c.dim}>{t.cloudAiSignIn}</Txt></>}
        {note && <Txt v="small" color={note.bad ? c.bad : c.good}>{note.text}</Txt>}
      </Card>
      <Card><Txt v="heading">{t.privacy}</Txt><Txt v="small" color={c.dim}>{t.cameraPrivacy}</Txt><Button kind="soft" title={t.exportData} onPress={() => void exportData()} /><Button kind="danger" title={t.eraseData} onPress={() => setAsk('erase')} />{session && <Button kind="danger" title={t.deleteAccount} onPress={() => setAsk('account')} />}</Card>
      <View />
      <Dialog visible={ask !== null} danger title={ask === 'account' ? t.deleteAccountQ : t.eraseQ} confirm={t.delete} onCancel={() => setAsk(null)} onConfirm={() => { const which = ask; setAsk(null); void run(which === 'account' ? deleteAccount : async () => { if (session) await signOut(); await eraseDevice(); await syncRules(); }); }} />
    </Screen>
  );
}
