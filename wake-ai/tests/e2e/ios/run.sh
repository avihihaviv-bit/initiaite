#!/bin/bash
# Usage: run.sh WAKEAI.app. Schedules an alarm in the simulator, closes the app and checks that iOS alerts by itself.
set -eo pipefail
APP=$1; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p ios-e2e
swiftc -O "$HERE/ocr.swift" -o /tmp/ocr
read_screen() { xcrun simctl io "$UDID" screenshot "ios-e2e/$1.png" >/dev/null 2>&1; echo "--- on screen: $1"; /tmp/ocr "ios-e2e/$1.png" | tee "/tmp/$1.txt"; }
trap 'c=$?; [ $c = 0 ] || { read_screen at-failure; type app_log >/dev/null 2>&1 && app_log; }; exit $c' EXIT
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for r in sorted(d) if 'iOS' in r for x in d[r] if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
(cd ios-e2e && maestro --udid "$UDID" test "$HERE/setup.yaml")
read_screen after-onboarding
# Chosen only now: booting and onboarding take minutes on a shared Mac.
T=$(python3 -c "import time; print(time.strftime('%H:%M', time.localtime(time.time()+540)))")
(cd ios-e2e && maestro --udid "$UDID" test -e TIME="$T" "$HERE/alarm.yaml")
read_screen alarm-created
grep -q "Once" /tmp/alarm-created.txt && grep -q "$T" /tmp/alarm-created.txt || { echo "FAIL the alarm was not created for $T"; exit 1; }
xcrun simctl terminate "$UDID" ai.wake.app
echo "app closed at $(date +%T), alarm at $T"
wait_until() { python3 - "$T" "$1" <<'PY'
import sys, time
h, m = map(int, sys.argv[1].split(':')); n = time.localtime()
left = (h - n.tm_hour) * 3600 + (m - n.tm_min) * 60 - n.tm_sec + int(sys.argv[2])
if left < 0 and int(sys.argv[2]) < 0: sys.exit('setup took too long, the alarm time has passed')
time.sleep(max(0, left))
PY
}
wait_until -15; read_screen before-alarm
FAILED=0
fail() { echo "FAIL $1"; FAILED=1; }
count() { grep -oE "WAKE A[Il]|Open|Stop|Time to wake up" "/tmp/$1.txt" | wc -l; }
# The app icon is also labelled WAKE AI, so only text that was not there 15 seconds before the alarm counts.
SHOWN=0
for s in 3 10 20 35; do wait_until $s; read_screen "alarm-while-closed-$s"; [ "$(count "alarm-while-closed-$s")" -gt "$(count before-alarm)" ] && SHOWN=1; done
xcrun simctl spawn "$UDID" log show --last 90s --style compact --predicate 'process IN {"mobiletimerd", "SpringBoard", "mediaserverd", "audiomxd", "liveactivitiesd", "chronod"}' 2>/dev/null > /tmp/system.log || true
echo "--- system log"; grep -E "Firing event|state alerting|fired alarmkit|type = alarm|_startPlayback|_didBeginPlaying|Failed to (begin|play)|rate" /tmp/system.log > /tmp/short.log || true
cut -c1-420 /tmp/short.log | sed -n '1,30p'
echo "--- SpringBoard processes seen"; grep -oE "SpringBoard\[[0-9]+" /tmp/system.log | sort | uniq -c || true
echo "--- crash reports"; python3 "$HERE/crashes.py" || true
# The operating system's own record that it raised the alarm, with our process gone.
xcrun simctl spawn "$UDID" launchctl list | grep "ai.wake.app" && echo "note: the app process exists" || echo "the app process is not running"
grep -q "alarm with state alerting" /tmp/system.log && echo "PASS iOS raises the alarm on time with the app closed" || fail "iOS did not raise the alarm"
echo "NOT TESTED: the sound of the system alert, the simulator cannot play it (see SystemAlarms.swift)"
[ $SHOWN = 1 ] && echo "PASS the alarm is visible with the app closed" || fail "no alarm seen on the screen"
xcrun simctl launch "$UDID" ai.wake.app; sleep 8; read_screen after-opening
app_log() { xcrun simctl spawn "$UDID" log show --last 8m --style compact --predicate 'eventMessage CONTAINS "WakeAlarm:"' 2>/dev/null | cut -c1-300 | sed -n '1,20p' || true; }
echo "--- app log"; app_log
[ "$(count after-opening)" -le 1 ] && echo "PASS opening the app replaces the system alarm" || fail "the system alarm is still showing over the app"
grep -q "[Cc]hallenge" /tmp/after-opening.txt && grep -q "Start" /tmp/after-opening.txt && echo "PASS opening the app asks for the challenge" || fail "no challenge after opening"
(cd ios-e2e && maestro --udid "$UDID" test "$HERE/solve.yaml")
read_screen after-solving; app_log | tee /tmp/app.log
[ "$(grep -c "system alarm stopped" /tmp/app.log)" -le 1 ] && echo "PASS nothing rang over the challenge" || fail "the back-up alarm rang while the challenge was being solved"
echo "PASS challenge solved and alarm closed"
exit $FAILED
