import { WallpaperPicker } from '../features/WallpaperPicker';
import { setPref, useStore } from '../services/store';
import { Card, Screen, Txt } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

export default function Wallpapers() {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  return <Screen back title={t.wallpaper}><Txt color={c.dim}>{t.saveAsDefault}</Txt><Card><WallpaperPicker value={prefs.wallpaper} onChange={v => void setPref('wallpaper', v)} hour={7} minute={0} label="" missions={[prefs.challenge]} /></Card></Screen>;
}
