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
(cd "$HERE/../../wake-ai" && node scripts/generate-assets.mjs >/dev/null)
cp "$HERE/../../wake-ai/modules/wake-alarm/ios/Sounds/wake_aurora.wav" $APP/ || exit 1; codesign -s - -f $APP; ls -la $APP
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for r in sorted(d) if 'iOS' in r for x in d[r] if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b >/dev/null; xcrun simctl install $UDID $APP
swiftc -O "$HERE/../../wake-ai/tests/e2e/ios/ocr.swift" -o /tmp/ocr
screen() { xcrun simctl io $UDID screenshot /tmp/$1.png >/dev/null 2>&1; echo "--- screen $1"; /tmp/ocr /tmp/$1.png | head -14; }
cat > /tmp/allow.yaml <<Y
appId: test.probe
---
- launchApp
- extendedWaitUntil: { visible: "Allow", timeout: 120000, optional: true }
- tapOn: { text: "Allow", optional: true }
- extendedWaitUntil: { visible: "scheduled.*", timeout: 60000 }
Y
maestro --udid $UDID test /tmp/allow.yaml || maestro --udid $UDID test /tmp/allow.yaml || exit 1
sed 's/^- launchApp$/- launchApp: { arguments: { notify: "YES" } }/' /tmp/allow.yaml > /tmp/notify.yaml
n=0
while read -r name args; do
  [ "$name" != grant ] || { xcrun simctl terminate $UDID test.probe; maestro --udid $UDID test /tmp/notify.yaml </dev/null; continue; }
  n=$((n+1)); xcrun simctl terminate $UDID test.probe 2>/dev/null; xcrun simctl launch $UDID test.probe $args </dev/null
  sleep 12; screen "$n-scheduled"; xcrun simctl terminate $UDID test.probe
  start=$(date '+%Y-%m-%d %H:%M:%S'); before=$(pgrep -x SpringBoard); sleep 31; screen "$n-alerting"; sleep 25; after=$(pgrep -x SpringBoard); screen "$n-later"
  [ "$before" = "$after" ] && echo "RESULT $name: SpringBoard survived ($after)" || echo "RESULT $name: SpringBoard restarted ($before -> $after)"
  xcrun simctl spawn $UDID log show --start "$start" --style compact --predicate 'process == "SpringBoard" AND (subsystem == "com.apple.ToneLibrary" OR eventMessage CONTAINS "unrecognized selector")' </dev/null 2>/dev/null > /tmp/tone.log
  echo "RESULT $name: alarm sound played by iOS: $(grep -c 'type = alarm' /tmp/tone.log) lines; $(grep -o -- '-\[[A-Za-z_]* [^]]*\]: unrecognized selector' /tmp/tone.log | sort -u | head -2)"
  grep -oE "externalToneFileURL[^;>]*" /tmp/tone.log | head -1; grep -E "Successfully|didBegin|Failed|unrecognized|volume" /tmp/tone.log | sed -E 's/<TLAlert[^>]*>//g' | cut -c1-260 | awk 'NR<=10'
done <<V
bundle-file -sound wake_aurora.wav
library-file -sound copied.wav
V
exit 0
