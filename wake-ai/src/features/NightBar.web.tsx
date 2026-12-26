import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nextOccurrence } from '../domain/schedule';
import { keepAwake } from '../services/native';
import { useStore } from '../services/store';
import { clockAt, dateText } from '../ui/format';
import { Button, Ltr, Touch, Txt } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';
import { useNow } from '../ui/useNow';

let on = false;
/** The page must stay open to ring. This says so whenever an alarm is set, and offers a dim screen that stays on all night. */
export function NightBar() {
  const t = useT(), c = useTheme(), now = useNow(5000), { alarms, prefs, gentle } = useStore(), [night, setNight] = useState(on), [locked, setLocked] = useState(true);
  const next = Math.min(...alarms.map(a => nextOccurrence(a, now)?.getTime() ?? Infinity));
  const turn = (v: boolean) => { on = v; setNight(v); void keepAwake(v).then(setLocked); };
  useEffect(() => { if (!Number.isFinite(next)) return; const warn = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [next]);
  if (!prefs.onboarded || (!Number.isFinite(next) && !night)) return null;
  if (!night) return (
    <Touch label={t.nightStart} testID="night-start" onPress={() => turn(true)} style={{ backgroundColor: c.raised, paddingVertical: space.s, paddingHorizontal: space.l }}><Txt v="small" center>{t.webPreview} <Txt v="small" color={c.cyan}>{t.nightStart}</Txt></Txt></Touch>
  );
  // The clock moves a little every minute so that it does not burn into an OLED screen.
  return (
    <View testID="night" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 10, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: space.l, padding: space.xl }}>
      <View style={{ alignItems: 'center', gap: space.s, transform: [{ translateY: (now.getMinutes() % 9 - 4) * 8 }, { translateX: (now.getMinutes() % 7 - 3) * 5 }] }}>
        <Ltr v="hero" color="#5B6186" style={{ fontSize: 76, lineHeight: 88 }}>{clockAt(now, prefs.clock24)}</Ltr><Txt color="#4A4F70">{dateText(now, t)}</Txt>
        {Number.isFinite(next) && <Txt color="#5B6186">{`${t.nextAlarm}: ${clockAt(next, prefs.clock24)}`}</Txt>}
        {gentle && <Txt color="#5B6186">{t.gentleNow}</Txt>}
      </View>
      <Txt v="small" center color="#4A4F70">{t.nightHint}</Txt>{!locked && <Txt v="small" center color="#B98A45">{t.nightWarning}</Txt>}
      <Button kind="soft" title={t.nightExit} testID="night-exit" onPress={() => turn(false)} />
    </View>
  );
}
