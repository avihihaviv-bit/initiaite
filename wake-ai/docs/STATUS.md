# What works where

"Tested" says how: **unit** = automated logic tests, **emulator** = the release build on Android 12 and 15 emulators in CI,
**browser** = a scripted walkthrough of the web build in Chromium, **sim** = iOS simulator. Nothing here has been tested overnight or on people's own phones.

| Feature | Android | iPhone | Browser | Permission | Tested |
|---|---|---|---|---|---|
| Alarm with the app closed or screen locked | Yes, native | iOS 26+: system alarm. Older: notifications | No. Page must stay open | Notifications, exact alarms / AlarmKit | emulator, sim, browser (page open) |
| Gentle sound before the alarm, registered apart from it | Yes, volume rises | Rises only while open; otherwise soft notifications, muted by silent mode | While the page is open | – | unit, emulator, browser |
| Alarm from a spoken or typed sentence, he/en, with confirmation | Yes | Yes | Chrome, Edge, Safari | Microphone, speech | unit, emulator (typed), browser (typed) |
| Talking assistant, on the device | Yes | Yes | Yes | Microphone | unit, browser |
| Free conversation with Gemini | Needs your Supabase project | same | same | Consent in Settings | unit with a fake Gemini |
| Push-ups, pull-ups, sit-ups, squats, jumping jacks, plank | Yes | Yes | Yes | Camera | unit on synthetic motion; camera engine starts |
| Technique feedback | An estimate from joint angles | same | same | Camera | unit on synthetic motion |
| Photo challenge | Yes | Yes | Yes | Camera | unit, 15 real pictures, browser |
| QR and barcode | Yes | Yes | Yes | Camera | browser |
| Steps, shaking | Yes | Yes | Phones only | Motion (Safari) | unit |
| Maths, operator, series, logic, memory, typing, puzzle, reaction, colours | Yes | Yes | Yes | – | unit, browser |
| Up to five challenges in one alarm | Yes | Yes | Yes | – | browser |
| Wallpapers (16 and your own), clock style | Yes | Yes | Yes | Photo picker | browser |
| Sounds (16 and your own files) | Yes | Notification sounds: WAV, AIFF, CAF | Yes | – | browser |
| Blocking apps | Yes | No, needs Apple's Family Controls approval | No | Usage access, display over apps | unit, emulator |
| Timer, nap, wake-up checks | Yes | Yes | While open | – | unit, emulator (timer), browser |
| Stopwatch, world clock, bedtime | Yes | Yes | Yes (no closed-page reminder) | Notifications | browser |
| Skip once, holiday | Yes | Yes | Yes | – | unit, emulator (skip) |

## Limits that no app can remove

- Android "Force stop" cancels alarms until the app is opened. Some manufacturers close background apps.
- On iPhone anyone can stop a system alarm, so the challenge can be asked for but not enforced.
- Spotify and Apple Music do not let another app use their songs as an alarm sound. Files you own work offline.
- The app blocker covers a chosen app. Its permissions can be withdrawn in Settings, and phone, messages and settings are never blocked.
- Sleep is not measured, and smart wake does not know sleep stages.

## Not built

Widgets, Live Activities and Dynamic Island, Siri and Shortcuts, friend competitions, sleep tracking, Health Connect and Apple Health, iPhone app blocking.
Next in that order of use: a home-screen widget, Siri/Shortcuts, then iPhone blocking once Apple has approved the developer account.
