# WAKE AI

A native alarm clock for Android and iOS that stops when you have finished a wake-up challenge.
React Native 0.88, Expo SDK 58 (development builds, not Expo Go), TypeScript, Kotlin and Swift.

## Run it

```bash
npm install
npx expo run:android          # Android Studio + a device or emulator
npx expo run:ios --device     # a Mac with Xcode 26
npm test && npm run typecheck
```

Without a Mac: `npx eas-cli build --profile preview --platform ios` (needs an Expo and an Apple Developer account).
Every push also builds both apps in GitHub Actions; the APK and the simulator app are attached to the run.

## Put it on the web

The browser version rings only while its page is open. In Vercel, import the repository, set **Root Directory** to `wake-ai` and deploy;
`vercel.json` holds the rest. Or build it yourself: `npm run build:web` writes a static site to `dist`.

What works on which platform, how it was tested and what is missing: [docs/STATUS.md](docs/STATUS.md).

## How it fits together

| Part | Where | Notes |
|---|---|---|
| Decisions and maths | `src/domain` | Pure TypeScript, no React or device APIs. Fully unit tested |
| Local database | `src/data` | SQLite is the source of truth. `sync.ts` is optional, last edit wins |
| App state | `src/services/store.ts` | The only place that schedules, rings or records |
| Alarm engine | `modules/wake-alarm` | Kotlin and Swift, deliberately different (below) |
| App blocker | `modules/wake-focus` | Android only: usage access and a cover drawn over chosen apps |
| Body pose | `modules/wake-pose` | MediaPipe on Android, Apple Vision on iOS, MediaPipe in the browser, one shared landmark format |
| Speech | `modules/wake-speech` | On-device first; online recognition only after the user allows it |
| Screens | `src/app`, `src/features`, `src/ui` | Expo Router. English and Hebrew, dark and light |
| Server | `supabase` | Schema with row-level security, Gemini proxy, account deletion |

### Android alarm

`AlarmManager.setAlarmClock` → `AlarmReceiver` → `RingService`, a foreground service that owns the sound. No JavaScript
is needed for any of it. Alarms are kept in device-protected storage and rebuilt after a reboot (even before first
unlock), app update, clock change or time zone change. Every event is written to a journal that the app later moves into SQLite.

The gentle sound before the alarm has its own registration, service and player. If it fails or is killed, the alarm still rings.

### iOS alarm

iOS runs no app code when an alarm fires. With AlarmKit (iOS 26+) the system rings through silent mode and Focus.
On older versions, or without that permission, the alarm is a chain of notifications inside the 64-pending limit.
The app then works out what is due when it opens, and asks for the challenge.

### What the systems do not allow

- **Android, "Force stop":** cancels every alarm until the app is opened again. Some manufacturers also kill background apps.
- **iOS, AlarmKit:** people can always stop a system alarm, so a challenge can be asked for but not enforced.
- **iOS, notifications:** silent mode and Focus can mute them, sounds last at most 30 seconds, and own audio must be WAV, AIFF or CAF.

The in-app reliability screen says the same to users.

## Cloud and Gemini (optional)

Without a server the app is complete and local: the assistant and AI challenges use an on-device parser and generator, labelled as such.

```bash
supabase link --project-ref <ref> && supabase db push
supabase secrets set GEMINI_API_KEY=...        # never in the app
supabase functions deploy ai delete-account
cp .env.example .env                           # project URL and anon key, both public by design
```

Maths answers are never taken from the model; the app computes them. Alarm changes proposed by the assistant need a tap to confirm.

## Tests

- `npm test`: scheduling including DST, challenges, rep counting on synthetic motion, history, sync, row-level security (in-process Postgres), the AI proxy.
- `:wake-alarm:testDebugUnitTest`: Kotlin scheduling against the same vectors as TypeScript.
- `tests/e2e/android_alarm.py`: installs the release build and checks that the alarm is audible with the app open, in the background, killed, screen off, in Doze, in battery saver, after a reboot, and so on.
- `tests/e2e/ios`: schedules an alarm in the simulator, closes the app and waits for it. The iOS 26.5 simulator's home screen crashes when any app's
  system alarm plays a sound file, so simulator builds use a silent default there. **The sound of the system alarm has
  therefore only been checked on paper: hear it on a real iPhone, for more than 30 seconds, before trusting it.**

Simulators cannot prove everything. Before a release, test on real phones: overnight ringing, manufacturer battery managers
(Samsung, Xiaomi), iOS silent mode and Focus, speech in both languages, and push-up and squat counting with real people.

## Before publishing

- Google Play: declare `USE_EXACT_ALARM` and `USE_FULL_SCREEN_INTENT` (core function: alarm clock) and the system-exempted foreground service.
- Apple: set your team and bundle ID; the time-sensitive notification capability must be enabled on the App ID.
- Both: privacy policy URL and data-safety forms. Your own Supabase and Gemini projects.
