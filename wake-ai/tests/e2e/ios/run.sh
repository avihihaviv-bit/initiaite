#!/bin/bash
# Usage: run.sh WAKEAI.app. Schedules an alarm in the simulator, closes the app and checks that iOS alerts by itself.
set -eo pipefail
APP=$1; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p ios-e2e
swiftc -O "$HERE/ocr.swift" -o /tmp/ocr
read_screen() { xcrun simctl io "$UDID" screenshot "ios-e2e/$1.png" >/dev/null 2>&1; echo "--- on screen: $1"; /tmp/ocr "ios-e2e/$1.png" | tee "/tmp/$1.txt"; }
expect() { grep -qE "$2" "/tmp/$1.txt" && echo "PASS $3" || { echo "FAIL $3 (expected: $2)"; exit 1; }; }
trap 'c=$?; [ $c = 0 ] || read_screen at-failure; exit $c' EXIT
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for r in sorted(d) if 'iOS' in r for x in d[r] if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
(cd ios-e2e && maestro --udid "$UDID" test "$HERE/setup.yaml")
read_screen after-onboarding
# Chosen only now: booting and onboarding take minutes on a shared Mac.
T=$(python3 -c "import time; print(time.strftime('%H:%M', time.localtime(time.time()+300)))")
(cd ios-e2e && maestro --udid "$UDID" test -e TIME="$T" "$HERE/alarm.yaml")
read_screen alarm-created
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
wait_until 8; read_screen alarm-while-closed
xcrun simctl spawn "$UDID" log show --last 1m --style compact --predicate 'process CONTAINS[c] "alarm" OR subsystem CONTAINS[c] "alarm"' 2>/dev/null | grep -iE "wake|alert|fire|sound" | cut -c1-260 | tail -25 || true
# The app icon is also labelled WAKE AI, so only text that was not there 15 seconds before the alarm counts.
count() { grep -oE "WAKE AI|Open|Stop|Time to wake up" "/tmp/$1.txt" | wc -l; }
if [ "$(count alarm-while-closed)" -gt "$(count before-alarm)" ]; then echo "PASS iOS shows the alarm while the app is closed"; else echo "FAIL nothing new appeared at the alarm time"; exit 1; fi
xcrun simctl launch "$UDID" ai.wake.app; sleep 8; read_screen after-opening
expect after-opening "[Cc]hallenge" "opening the app asks for the challenge"
(cd ios-e2e && maestro --udid "$UDID" test "$HERE/solve.yaml")
read_screen after-solving; echo "PASS challenge solved and alarm closed"
