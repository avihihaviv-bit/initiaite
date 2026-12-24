import { useState } from 'react';
import clsx from 'clsx';
import { RefreshCw, Download, Upload } from 'lucide-react';
import { exportBackup, importBackup } from '../lib/backup';
import { PageHeader, Card, Button, Notice, Badge } from '../components/ui';
import { useProgress, type Level } from '../store/progress';
import { BOARD_THEMES, PIECE_SETS, type PieceSet } from '../components/Board';
import { useAiStatus } from '../lib/api';

export default function Settings() {
  const s = useProgress();
  const ai = useAiStatus();
  const [confirmReset, setConfirmReset] = useState(false);
  const [name, setName] = useState(s.profile.name);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [haptics, setHaptics] = useState(() => localStorage.getItem('cm-haptics') !== '0');

  return (
    <div dir="rtl" className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="הגדרות" title="הגדרות" />
      <Card className="space-y-4">
        <div className="h-display text-white">פרופיל</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); s.setProfile({ name: name.trim() }); }}>
          <input id="profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="השם שלכם" maxLength={40} />
          <Button type="submit" variant="secondary" disabled={name.trim() === s.profile.name}>שמור</Button>
        </form>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-ink-200">דירוג אמיתי (chess.com / lichess)
            <input className="input mt-1.5" inputMode="numeric" defaultValue={s.profile.actualRating ?? ''} onBlur={(e) => s.setProfile({ actualRating: Number(e.target.value) || undefined })} />
          </label>
          <label className="text-sm text-ink-200">דירוג יעד
            <input className="input mt-1.5" inputMode="numeric" defaultValue={s.profile.targetRating ?? 1500} onBlur={(e) => s.setProfile({ targetRating: Number(e.target.value) || 1500 })} />
          </label>
        </div>
        <div>
          <div className="label mb-2">ערכת צבעים</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['dark', 'light'] as const).map((t) => <button key={t} onClick={() => s.setProfile({ uiTheme: t })} className={clsx('rounded-lg border py-2 text-sm', (s.profile.uiTheme ?? 'dark') === t ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{t === 'dark' ? '🌙 כהה' : '☀️ בהיר'}</button>)}
          </div>
        </div>
        <div>
          <div className="label mb-2">רמה (משפיעה על ההסברים בקורסים)</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['beginner', 'intermediate', 'advanced'] as Level[]).map((l) => <button key={l} onClick={() => s.setProfile({ level: l })} className={clsx('rounded-lg border py-2 text-sm capitalize', s.profile.level === l ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{({ beginner: 'מתחיל', intermediate: 'בינוני', advanced: 'מתקדם' } as const)[l]}</button>)}
          </div>
        </div>
        <div>
          <div className="label mb-2">יעד יומי</div>
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 20, 30, 60].map((m) => <button key={m} onClick={() => s.setProfile({ dailyGoalMinutes: m })} className={clsx('rounded-lg border py-2 text-sm', s.profile.dailyGoalMinutes === m ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{m} דק׳</button>)}
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="h-display text-white">לוח</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(BOARD_THEMES) as (keyof typeof BOARD_THEMES)[]).map((t) => (
            <button key={t} onClick={() => s.setProfile({ boardTheme: t })} className={clsx('rounded-xl border p-2 text-sm capitalize', s.profile.boardTheme === t ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-600 text-ink-300')}>
              <div className="mb-1.5 grid grid-cols-4 overflow-hidden rounded-md">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-square" style={{ background: (i + Math.floor(i / 4)) % 2 ? BOARD_THEMES[t].dark : BOARD_THEMES[t].light }} />)}</div>{t}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm text-ink-200"><input id="show-coords" type="checkbox" className="h-4 w-4 accent-jade-500" checked={s.profile.showCoordinates} onChange={(e) => s.setProfile({ showCoordinates: e.target.checked })} />הצג קואורדינטות</label>
          <div className="mt-4"><div className="mb-2 text-sm text-ink-300">סגנון כלים</div><div className="grid grid-cols-3 gap-2">
            {(Object.keys(PIECE_SETS) as PieceSet[]).map((ps) => (
              <button key={ps} onClick={() => s.setProfile({ pieceSet: ps })} className={clsx('rounded-xl border p-2 text-sm', (s.profile.pieceSet ?? 'staunty') === ps ? 'border-jade-500 bg-jade-500/10 text-white' : 'border-ink-600 text-ink-300')}>
                <div className="mb-1 flex justify-center gap-0.5 rounded-md bg-[#ebecd0] p-1">{ps === 'classic' ? <span className="text-2xl leading-none text-ink-950">♞♛</span> : ['wN', 'bQ'].map((c) => <img key={c} src={`pieces/${ps}/${c}.svg`} alt="" className="h-7 w-7" />)}</div>{PIECE_SETS[ps]}
              </button>
            ))}
          </div></div>
          <label htmlFor="sound-on" className="mt-2 flex items-center gap-3 text-sm text-ink-200"><input id="sound-on" type="checkbox" className="h-4 w-4 accent-jade-500" checked={s.profile.sound !== false} onChange={(e) => s.setProfile({ sound: e.target.checked })} />צלילי מהלכים</label>
          <label className="mt-2 flex items-center gap-3 text-sm text-ink-200">עוצמה
            <input type="range" min={0} max={1} step={0.05} defaultValue={Number(localStorage.getItem('cm-volume') ?? 0.55)} className="w-40 accent-jade-500" onChange={(e) => localStorage.setItem('cm-volume', e.target.value)} onPointerUp={() => import('../lib/sound').then((m) => m.playSound('move'))} />
          </label>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-display text-white">תכונות AI</div>
          <div className="flex items-center gap-2">
            <Badge tone={ai.status === 'ready' ? 'green' : ai.status === 'loading' ? 'neutral' : 'yellow'}>{ai.status === 'ready' ? `מחובר · ${ai.model}` : ai.status === 'loading' ? 'בודק…' : ai.status === 'unconfigured' ? 'חסר מפתח API' : 'השרת לא זמין'}</Badge>
            <Button size="sm" variant="ghost" onClick={() => ai.refresh()} aria-label="בדוק שוב"><RefreshCw className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
        <p className="text-sm text-ink-300">ניתוח מנוע, חידות, שיעורים, פתיחות, בוטים והתקדמות רצים כולם בדפדפן. שתי תכונות צריכות שרת: <b>זיהוי לוח מתמונה</b> ו<b>מאמן ה־AI</b>. מפתח ה־API נשאר בשרת ואף פעם לא נשלח לדפדפן.</p>
        {ai.status !== 'ready' && (
          <div className="space-y-2 rounded-xl bg-ink-850 p-4 text-sm text-ink-200">
            <div className="font-semibold text-white">כדי להפעיל את תכונות ה־AI</div>
            <ol className="list-decimal space-y-1.5 ps-5">
              <li>הורידו את הפרויקט והתקינו: <code className="rounded bg-ink-700 px-1">cd chessmind && npm install</code></li>
              <li>צרו מפתח API ב־console.anthropic.com ושימו אותו בקובץ <code className="rounded bg-ink-700 px-1">chessmind/.env</code>: <code className="rounded bg-ink-700 px-1">ANTHROPIC_API_KEY=sk-ant-…</code></li>
              <li>הריצו <code className="rounded bg-ink-700 px-1">npm run dev</code> ופתחו את http://localhost:5173 (השרת רץ בפורט 8787).</li>
              <li>לפרודקשן: <code className="rounded bg-ink-700 px-1">npm run build && npm start</code> מגיש את האפליקציה ואת ה־API יחד.</li>
            </ol>
            <p className="text-xs text-ink-400">אופציונלי: ANTHROPIC_MODEL כדי לבחור מודל Claude אחר.</p>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="h-display text-white">נתונים</div>
        <p className="text-sm text-ink-300">ההתקדמות נשמרת באחסון המקומי של הדפדפן הזה ולא נשלחת לשום מקום.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => { exportBackup(); setBackupMsg({ ok: true, text: 'קובץ הגיבוי הורד. שמרו אותו — אפשר לשחזר ממנו בכל מכשיר.' }); }}>גיבוי לקובץ</Button>
          <label className="btn-like inline-flex cursor-pointer items-center gap-2 rounded-xl border border-ink-600 px-4 py-2 text-sm text-ink-100 hover:border-ink-400">
            <Upload className="h-4 w-4" />שחזור מקובץ
            <input type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBackupMsg(await importBackup(f)); e.target.value = ''; }} />
          </label>
        </div>
        {backupMsg && <Notice tone={backupMsg.ok ? 'success' : 'error'}>{backupMsg.text}</Notice>}
        <label className="flex items-center gap-2 text-sm text-ink-200"><input type="checkbox" checked={haptics} onChange={(e) => { setHaptics(e.target.checked); localStorage.setItem('cm-haptics', e.target.checked ? '1' : '0'); }} />רטט בטלפון בהכאה, שח וטעות (באנדרואיד; באייפון הדפדפן לא תומך)</label>
        {confirmReset ? (
          <Notice tone="error" title="לאפס את כל ההתקדמות?">זה מוחק את הדירוג, היסטוריית החידות, השיעורים, המשחקים וההגדרות.
            <div className="mt-2 flex gap-2"><Button size="sm" variant="danger" onClick={() => { s.resetAll(); setConfirmReset(false); setName(''); }}>כן, לאפס הכל</Button><Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>ביטול</Button></div>
          </Notice>
        ) : <Button variant="danger" onClick={() => setConfirmReset(true)}>איפוס התקדמות</Button>}
      </Card>
    </div>
  );
}
