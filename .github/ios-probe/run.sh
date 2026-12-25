#!/bin/bash
# Does the simulator's own SpringBoard survive an AlarmKit alarm that has nothing to do with WAKE AI?
set -o pipefail
HERE=$(cd "$(dirname "$0")" && pwd); APP=/tmp/Probe.app; mkdir -p $APP
cat > $APP/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>test.probe</string><key>CFBundleExecutable</key><string>Probe</string><key>CFBundleName</key><string>Probe</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string>
<key>MinimumOSVersion</key><string>26.0</string><key>UILaunchScreen</key><dict/><key>NSAlarmKitUsageDescription</key><string>Test</string></dict></plist>
P
xcrun -sdk iphonesimulator swiftc -parse-as-library -target arm64-apple-ios26.0-simulator "$HERE/Probe.swift" -o $APP/Probe || exit 1
cp "$HERE/../../wake-ai/modules/wake-alarm/ios/Sounds/wake_aurora.wav" $APP/; codesign -s - -f $APP
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for r in sorted(d) if 'iOS' in r for x in d[r] if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b >/dev/null; xcrun simctl install $UDID $APP
swiftc -O "$HERE/../../wake-ai/tests/e2e/ios/ocr.swift" -o /tmp/ocr
screen() { xcrun simctl io $UDID screenshot /tmp/$1.png >/dev/null 2>&1; echo "--- screen $1"; /tmp/ocr /tmp/$1.png | head -14; }
cat > /tmp/allow.yaml <<Y
appId: test.probe
---
- launchApp
- extendedWaitUntil: { visible: "Allow", timeout: 60000, optional: true }
- tapOn: { text: "Allow", optional: true }
- extendedWaitUntil: { visible: "scheduled", timeout: 20000 }
Y
maestro --udid $UDID test /tmp/allow.yaml
for sound in default wake_aurora.wav; do
  xcrun simctl terminate $UDID test.probe; xcrun simctl launch $UDID test.probe -sound $sound
  sleep 12; screen "$sound-scheduled"; xcrun simctl terminate $UDID test.probe
  before=$(pgrep -x SpringBoard); sleep 31; screen "$sound-alerting"; sleep 25; after=$(pgrep -x SpringBoard); screen "$sound-later"
  [ "$before" = "$after" ] && echo "RESULT $sound: SpringBoard survived ($after)" || echo "RESULT $sound: SpringBoard restarted ($before -> $after)"
done
sleep 20
echo "--- reports"; find ~/Library/Logs/DiagnosticReports /Library/Logs/DiagnosticReports -name '*.ips' -mmin -20 2>/dev/null
python3 "$HERE/../../wake-ai/tests/e2e/ios/crashes.py"
echo "--- why it exited"; xcrun simctl spawn $UDID log show --last 4m --style compact --predicate 'eventMessage CONTAINS "SpringBoard" AND (eventMessage CONTAINS[c] "exited" OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "abort")' 2>/dev/null | cut -c1-350 | awk 'NR<=25'
xcrun simctl spawn $UDID log show --last 4m --style compact --predicate 'process == "SpringBoard" AND (messageType == fault OR eventMessage CONTAINS[c] "exception" OR eventMessage CONTAINS[c] "assert")' 2>/dev/null | cut -c1-400 | awk 'NR<=25'
exit 0
