import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { QrScanner } from '../features/challenges';
import { setPref } from '../services/store';
import { buzz, Screen, Txt } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

export default function SaveQr() {
  const t = useT(), c = useTheme(), router = useRouter(), done = useRef(false);
  return <Screen back title={t.setupQr}><Txt color={c.dim}>{t.qrSetupHint}</Txt><QrScanner message={t.setupQr} onCode={code => { if (done.current) return; done.current = true; buzz(true); void setPref('device.qr', code).then(() => router.back()); }} /></Screen>;
}
