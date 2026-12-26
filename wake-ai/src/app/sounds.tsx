import { SoundPicker } from '../features/SoundPicker';
import { setPref, useStore } from '../services/store';
import { Card, Screen, Txt } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

export default function Sounds() {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  return <Screen back title={t.sound}><Txt color={c.dim}>{t.defaults}</Txt><Card><SoundPicker value={prefs.soundId} onChange={v => void setPref('soundId', v)} /></Card></Screen>;
}
