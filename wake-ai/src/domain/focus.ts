
/** A block of chosen apps. Mirrored by FocusTime.kt; both run tests/fixtures/focus.json. */
export interface FocusRule {
  id: string;
  name: string;
  /** Android package names. */
  apps: string[];
  enabled: boolean;
  /** Weekly: minutes after midnight on these start days (0 = Sunday). `to` at or before `from` ends the next day. */
  days: number[];
  from: number;
  to: number;
  /** One session with fixed ends; when set, the weekly part is ignored. */
  start: number | null;
  end: number | null;
}
const at = (day: Date, offset: number, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, Math.floor(minutes / 60), minutes % 60).getTime();

/** The window running now, or the next one. */
export function focusWindow(r: Omit<FocusRule, 'id' | 'name' | 'apps'>, now: Date): { start: number; end: number } | null {
  if (!r.enabled) return null;
  if (r.start !== null && r.end !== null) return r.end > now.getTime() && r.end > r.start ? { start: r.start, end: r.end } : null;
  for (let i = -1; i <= 7; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!r.days.includes(day.getDay())) continue;
    const start = at(now, i, r.from), end = at(now, r.to <= r.from ? i + 1 : i, r.to);
    if (end > now.getTime()) return { start, end };
  }
  return null;
}
export const activeUntil = (r: FocusRule, now: Date): number | null => { const w = focusWindow(r, now); return w && w.start <= now.getTime() ? w.end : null; };
export function blockedNow(rules: FocusRule[], now: Date): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rules) { const end = activeUntil(r, now); if (end) for (const a of r.apps) out.set(a, Math.max(out.get(a) ?? 0, end)); }
  return out;
}
/** Phone, messages, settings and home stay reachable whatever is chosen. The native side enforces this again. */
export const NEVER_BLOCK = /^(?:ai\.wake\.app|android|com\.android\.(?:settings|systemui|phone|dialer|contacts|mms|emergency|server\.telecom|incallui|packageinstaller|permissioncontroller)|com\.google\.android\.(?:dialer|contacts|apps\.messaging|apps\.safetyhub|permissioncontroller|packageinstaller|gms)|com\.samsung\.android\.(?:dialer|incallui|messaging|app\.contacts)|com\.sec\.android\.app\.launcher|.*launcher\d*)$/;
export const APP_PACKAGES: Record<string, string[]> = {
  instagram: ['com.instagram.android'], tiktok: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'], youtube: ['com.google.android.youtube'], facebook: ['com.facebook.katana'], whatsapp: ['com.whatsapp'],
  twitter: ['com.twitter.android'], snapchat: ['com.snapchat.android'], telegram: ['org.telegram.messenger'], reddit: ['com.reddit.frontpage'], netflix: ['com.netflix.mediaclient'], discord: ['com.discord'],
};
export const SOCIAL_PACKAGES = [...Object.values(APP_PACKAGES).flat(), 'com.instagram.barcelona', 'com.facebook.orca', 'com.pinterest', 'com.linkedin.android', 'tv.twitch.android.app', 'com.bereal.ft'];
/** "block Instagram until 8", said about an alarm: from the moment it rings. */
export function focusForAlarm(alarm: { ring: number; untilHour: number; untilMinute: number }): { start: number; end: number } {
  const d = new Date(alarm.ring), same = new Date(d.getFullYear(), d.getMonth(), d.getDate(), alarm.untilHour, alarm.untilMinute).getTime();
  return { start: alarm.ring, end: same > alarm.ring ? same : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, alarm.untilHour, alarm.untilMinute).getTime() };
}
