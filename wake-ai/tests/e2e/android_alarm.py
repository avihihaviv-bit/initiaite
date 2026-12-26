#!/usr/bin/env python3
"""End-to-end alarm reliability test on a rooted emulator (google_apis image).

Uses the release build exactly as a user would: the alarm is made through onboarding,
then the device clock is moved to just before 07:00 and the phone is put in each state.
A scenario passes only if Android reports our process PLAYING on the ALARM stream.
"""
import datetime as dt, json, os, re, subprocess, sys, time, traceback
import xml.etree.ElementTree as ET

PKG, OUT = 'ai.wake.app', 'e2e-output'
os.makedirs(OUT, exist_ok=True)
results = []

def adb(*a, check=False, timeout=60):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode: raise RuntimeError(f'adb {a}: {r.stdout}{r.stderr}')
    return r.stdout
def sh(c, **k): return adb('shell', c, **k)
def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f: subprocess.run(['adb', 'exec-out', 'screencap', '-p'], stdout=f, timeout=30)

def wait(what, fn, seconds, every=1.0):
    end = time.time() + seconds
    while time.time() < end:
        v = fn()
        if v is not None and v is not False and v != '': return v
        time.sleep(every)
    raise AssertionError(f'timed out: {what}')

dump_error = ''
def nodes():
    global dump_error
    said = sh('uiautomator dump /sdcard/ui.xml 2>&1')
    if 'dumped' not in said: dump_error = said.strip(); return []
    try: return list(ET.fromstring(sh('cat /sdcard/ui.xml')).iter('node'))
    except ET.ParseError: return []
def find(ident):
    seen = nodes()
    # A slow emulator's own apps can hang and cover the screen. The same dialog about our app must fail the test.
    hung = next((n.get('text') for n in seen if "isn't responding" in n.get('text', '')), None)
    if hung and 'WAKE' not in hung:
        print('dismissed:', hung, flush=True)
        for n in seen:
            if n.get('text') == 'Wait': press(n)
        return None
    return next((n for n in seen if n.get('resource-id', '').split('/')[-1] == ident), None)
def press(n):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
    sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}')
def question():
    n = find('math-prompt')
    return None if n is None else n.get('text')
def diagnose():
    """Artifacts are not always reachable, so put what matters in the job log too."""
    print('screen:', [n.get('text') or n.get('resource-id') for n in nodes() if n.get('text') or n.get('resource-id')][:60], '| dump error:', dump_error)
    keep = re.compile(r' [EF] AndroidRuntime|WakePose|WakeAlarm|WakeFocus|ReactNativeJS|UnsatisfiedLink|mediapipe|CameraX|tflite| native +:')
    print('\n'.join([l[:240] for l in sh('logcat -d').splitlines() if keep.search(l)][-40:]))
    print('\n'.join([l[:200] for l in sh('logcat -d -b events').splitlines() if PKG in l and re.search(r'wm_(relaunch|destroy|create|finish|new_intent)|am_(proc|kill|crash|anr)', l)][-25:]), flush=True)
def tap(ident, seconds=25):
    press(wait(f'element {ident}', lambda: find(ident), seconds, 0.4))
    time.sleep(0.5)

def pid(): return sh(f'pidof {PKG}').strip()
def playing():
    """True when an active player of ours has USAGE_ALARM, according to the audio server."""
    uid = re.search(r'userId=(\d+)|uid[:=](\d+)', sh(f'dumpsys package {PKG}'))
    uid = next(g for g in uid.groups() if g)
    return any(f'/{uid}/' in l or f'u/pid:{uid}/' in l for l in sh('dumpsys audio').splitlines() if 'USAGE_ALARM' in l and 'state:started' in l)
def registered(): return PKG in ''.join(l for l in sh('dumpsys alarm').splitlines() if 'RTC_WAKEUP' in l)

DAY = dt.date(2027, 1, 3)  # a Sunday; alarms run Sunday to Thursday
def set_clock(clock): sh(f'date {DAY:%m%d}{clock[:4]}{DAY:%Y}.{clock[4:]}')
def next_morning(clock='065935'):
    """Moves to the next alarm day, shortly before 07:00. The system broadcasts the change and we reschedule."""
    global DAY
    DAY += dt.timedelta(days=1)
    while DAY.isoweekday() in (5, 6): DAY += dt.timedelta(days=1)
    sh(f'date {DAY:%m%d}{clock[:4]}{DAY:%Y}.{clock[4:]}')
    time.sleep(2)

def expect_ring(seconds=60):
    sh('logcat -c')
    wait('alarm audio', playing, seconds)
    late = re.search(r'fired \S+ (-?\d+)ms', sh('logcat -d -s WakeAlarm:I'))
    ms = int(late.group(1)) if late else None
    assert ms is None or ms < 5000, f'rang, but {ms} ms late'
    return ms

def answer_one():
    """Answers the question on screen. Returns False if there is none, because the alarm has ended."""
    q = wait('question', lambda: question() or (find('awake-close') is not None and 'done'), 25)
    if q == 'done': return False
    for ch in str(eval(re.sub(r'[^\d+\-*/ ()]', '', q.replace('−', '-').replace('×', '*').replace('÷', '/')))):
        tap('key-minus' if ch == '-' else f'key-{ch}')
    tap('math-submit')
    return True
def solve(left=3):
    """Stops the alarm the way a person does: three maths problems."""
    if question() is None: tap('ring-start')
    for _ in range(left): assert answer_one()
    wait('silence', lambda: not playing(), 15)
    tap('awake-close')
    wait('home', lambda: find('home-clock') is not None, 20)

def open_app():
    sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard')
    sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1')
def home(): sh('input keyevent KEYCODE_HOME'); time.sleep(2)
def kill():
    home(); time.sleep(3)
    sh(f'am kill {PKG}')
    time.sleep(1)
    if pid(): sh(f'kill -9 {pid()}')  # root: like the system reclaiming memory. Not "force stop".
    wait('process gone', lambda: not pid(), 10)

def scenario(name):
    def wrap(fn):
        only = os.environ.get('E2E_ONLY')
        if only and not re.match(only, name): return fn
        print(f'--- {name}', flush=True)
        started = time.time()
        try:
            detail, ok = fn(), True
        except Exception as e:
            traceback.print_exc()
            detail, ok = str(e), False
            diagnose()
            open(f'{OUT}/{name}.log', 'w').write(sh('logcat -d -t 1500'))
        shot(name)
        results.append({'scenario': name, 'ok': ok, 'detail': detail, 'seconds': round(time.time() - started)})
        print(f'{"PASS" if ok else "FAIL"} {name}: {detail}', flush=True)
        # Leave a clean state, whatever happened.
        sh('dumpsys battery reset; settings put global low_power 0; dumpsys deviceidle unforce')
        if not ok:
            sh(f'am force-stop {PKG}')
            open_app(); time.sleep(6)
            try:
                if find('ring-start') is not None: solve()
            except Exception: traceback.print_exc()
        return fn
    return wrap

def boot_wait():
    adb('wait-for-device', timeout=180)
    wait('boot', lambda: sh('getprop sys.boot_completed').strip() == '1', 240, 2)
    adb('root'); time.sleep(3); adb('wait-for-device')

adb('root'); time.sleep(3); adb('wait-for-device')
sh('settings put global auto_time 0; settings put global auto_time_zone 0; settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0')
sh('cmd alarm set-timezone UTC; settings put system screen_off_timeout 1800000; cmd media_session volume --stream 4 --set 5')
adb('install', '-r', sys.argv[1], check=True, timeout=180)
sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS')
sh('date 010312002027.00')
print(subprocess.run(f"unzip -l {sys.argv[1]} | grep -iE 'mediapipe|pose_landmarker'", shell=True, capture_output=True, text=True).stdout)

@scenario('01-onboarding-creates-alarm')
def _():
    open_app()
    for _ in range(7): tap('onboard-next', 60); time.sleep(0.6)
    if find('home-clock') is None: tap('onboard-next')
    wait('home', lambda: find('home-clock') is not None, 20)
    wait('registered with AlarmManager', registered, 15)
    return 'alarm registered'

@scenario('02-app-open')
def _():
    next_morning(); ms = expect_ring(); solve(); return f'{ms} ms after due'

@scenario('03-app-in-background')
def _():
    home(); next_morning(); ms = expect_ring(); open_app(); solve(); return f'{ms} ms after due'

@scenario('04-app-killed')
def _():
    kill(); next_morning(); kill_again = pid()
    if kill_again: kill()  # the clock change woke us; make sure we are dead when 07:00 arrives
    ms = expect_ring(); open_app(); solve(); return f'{ms} ms after due'

@scenario('05-screen-off-opens-over-lock-screen')
def _():
    home(); next_morning(); sh('input keyevent KEYCODE_SLEEP'); ms = expect_ring()
    wait('screen on', lambda: 'mWakefulness=Awake' in sh('dumpsys power'), 15)
    wait('ring screen', lambda: find('ring-screen') is not None, 30)
    solve(); return f'{ms} ms after due, screen turned on by itself'

@scenario('06-doze')
def _():
    # Android refuses deep idle when an alarm clock is near, so fall asleep at 01:00 and let the night pass.
    kill(); next_morning('010000'); kill(); sh('dumpsys battery unplug; input keyevent KEYCODE_SLEEP'); time.sleep(3)
    print(sh('dumpsys deviceidle force-idle').strip())
    state = sh('dumpsys deviceidle get deep').strip()
    assert state == 'IDLE', state
    set_clock('065925'); state = sh('dumpsys deviceidle get deep').strip(); ms = expect_ring(); sh('dumpsys deviceidle unforce'); open_app(); solve(); return f'{ms} ms after due, asleep since 01:00, deep idle state just before: {state}'

@scenario('07-battery-saver')
def _():
    sh('dumpsys battery unplug; settings put global low_power 1'); kill(); next_morning()
    if pid(): kill()
    assert 'mBatterySaverEnabled=true' in sh('dumpsys power') or sh('settings get global low_power').strip() == '1'
    ms = expect_ring(); open_app(); solve(); return f'{ms} ms after due'

@scenario('08-notifications-denied-still-sounds')
def _():
    sh(f'pm revoke {PKG} android.permission.POST_NOTIFICATIONS'); home(); next_morning(); ms = expect_ring()
    sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS'); open_app(); solve(); return f'{ms} ms after due'

@scenario('09-timezone-change-keeps-wall-time')
def _():
    home(); next_morning('045935'); sh('cmd alarm set-timezone Asia/Jerusalem'); time.sleep(2)
    try: ms = expect_ring()
    finally: sh('cmd alarm set-timezone UTC')
    open_app(); solve(); return f'rang at 07:00 local after moving zone, {ms} ms after due'

@scenario('10-snooze-rings-again')
def _():
    next_morning(); expect_ring(); open_app(); tap('ring-snooze')
    wait('silence', lambda: not playing(), 10)
    now = sh('date +%H%M').strip()
    sh(f'date {DAY:%m%d}0704{DAY:%Y}.50'); kill()
    wait('alarm audio after snooze', playing, 60); open_app(); solve(); return f'snoozed at {now}, rang again'

@scenario('11-leaving-the-app-does-not-stop-it')
def _():
    next_morning(); expect_ring(); open_app(); tap('ring-start'); home(); time.sleep(3)
    assert playing(), 'went silent after pressing Home'
    sh('input keyevent KEYCODE_BACK'); time.sleep(1); assert playing(), 'went silent after pressing Back'
    open_app(); time.sleep(2)
    solve()
    return 'kept ringing'

@scenario('11a-window-rebuilt-mid-challenge-keeps-progress')
def _():
    next_morning(); expect_ring(); open_app(); tap('ring-start'); answer_one()
    sh('settings put system font_scale 1.15'); time.sleep(4)  # Android recreates the activity for this
    try:
        texts = [n.get('text') for n in nodes()]
        assert any('2 of 3' in x for x in texts), f'progress lost: {texts}'
        solve(left=2)
    finally: sh('settings put system font_scale 1.0'); time.sleep(3)
    return 'still on question 2 of 3'

@scenario('11b-clock-jumps-over-the-alarm')
def _():
    home(); next_morning('065000'); sh('logcat -c'); set_clock('070100')
    wait('alarm audio', playing, 30); open_app(); solve(); return 'clock moved from 06:50 to 07:01, rang at once'

@scenario('12-reboot-locked-before-first-unlock')
def _():
    sh('locksettings set-pin 1234')
    adb('reboot'); time.sleep(10); boot_wait()
    try:
        assert 'RUNNING_LOCKED' in sh('dumpsys activity users') or 'state=RUNNING_LOCKED' in sh('dumpsys user'), 'device was already unlocked'
        wait('alarm restored without opening the app', registered, 60)
        sh('settings put global auto_time 0'); next_morning(); ms = expect_ring(75)
        return f'restored and rang before unlock, {ms} ms after due'
    finally:
        sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard'); time.sleep(2)
        sh('input text 1234; input keyevent KEYCODE_ENTER'); time.sleep(5)
        sh('locksettings clear --old 1234'); open_app(); time.sleep(8)
        if find('ring-start') is not None: solve()

@scenario('13-camera-pose-screen-runs')
def _():
    sh(f'pm grant {PKG} android.permission.CAMERA'); open_app(); tap('tab-challenges')
    for _ in range(6):
        n = find('practice-pushups')
        if n is not None: break
        sh('input swipe 500 1500 500 700 300'); time.sleep(0.6)
    sh('logcat -c'); tap('practice-pushups'); tap('pose-start'); before = pid(); time.sleep(8)
    log = sh('logcat -d'); print('\n'.join([l[:300] for l in log.splitlines() if re.search(r'WakePose|mediapipe| native +:|CameraX', l)][-60:]), flush=True)
    assert 'FATAL EXCEPTION' not in log and before and pid() == before, 'the app crashed'
    print(sh('dumpsys media.camera | head -12'))
    wait('rep counter', lambda: find('reps') is not None, 40)
    assert 'WakePose' not in log and find('pose-failed') is None, 'pose detection did not start'
    return 'camera and MediaPipe started, no person in the emulator scene'

def open_link(path): open_app(); sh(f'am start -a android.intent.action.VIEW -d wakeai:///{path} {PKG}'); time.sleep(2)
def gentle(): return 'ai.wake.alarm.PreService' in sh(f'dumpsys activity services {PKG}')
def swipe_to(ident, tries=8):
    for _ in range(tries):
        n = find(ident)
        if n is not None: return n
        sh('input swipe 500 1500 500 800 300'); time.sleep(0.6)
    raise AssertionError(f'{ident} not found')

@scenario('14-alarm-made-from-a-sentence')
def _():
    # Once with animations on, as on most phones; everything else runs with them off.
    sh('settings put global animator_duration_scale 1'); kill(); open_link('voice'); tap('voice-example-0')
    wait('draft with animations on', lambda: find('draft-time') is not None, 15)
    sh('settings put global animator_duration_scale 0'); kill()
    open_link('voice'); tap('voice-text')
    sh("input text 'every%sday%sat%s9%swith%sgentle%smusic%s2%sminutes%sbefore%sno%schallenge'"); time.sleep(1)
    sh('input keyevent KEYCODE_BACK'); tap('voice-send')  # Back closes the keyboard
    text = wait('draft', lambda: find('draft-time') is not None and find('draft-time').get('text'), 15)
    assert text == '09:00', text
    tap('draft-save'); time.sleep(3)
    return f'read as {text}, saved only after confirmation'

@scenario('15-gentle-sound-then-the-alarm')
def _():
    kill(); next_morning('085735'); sh('logcat -c')
    wait('gentle sound', lambda: playing() and gentle(), 60)
    set_clock('085940'); ms = expect_ring()
    wait('main alarm took over', lambda: 'ai.wake.alarm.RingService' in sh(f'dumpsys activity services {PKG}') and not gentle(), 60)
    open_app(); tap('ring-stop'); wait('silence', lambda: not playing(), 15); tap('awake-close')
    return 'music from 08:58, alarm at 09:00'

@scenario('16-alarm-rings-although-the-gentle-sound-was-killed')
def _():
    home(); next_morning('085735'); wait('gentle sound', lambda: playing() and gentle(), 60)
    kill(); assert not playing(), 'still playing after being killed'
    set_clock('085940'); wait('main alarm', lambda: playing() and 'ai.wake.alarm.RingService' in sh(f'dumpsys activity services {PKG}'), 60)
    open_app(); tap('ring-stop'); wait('silence', lambda: not playing(), 15); tap('awake-close')
    return 'process killed at 08:58, main alarm rang at 09:00'

@scenario('17-timer-rings-with-the-app-closed')
def _():
    open_link('clock'); tap('timer-1'); time.sleep(1.5)
    swipe_to('timer-start'); tap('timer-start'); time.sleep(2); started = time.time(); kill()
    wait('timer', playing, 90); after = round(time.time() - started)
    assert 40 <= after <= 75, f'after {after} s'
    open_app(); tap('ring-stop'); wait('silence', lambda: not playing(), 15)
    return f'one-minute timer, {after} s after closing the app'

@scenario('18-skip-the-next-one')
def _():
    open_app(); set_clock('120000'); time.sleep(2); tap('tab-alarms'); swipe_to('skip-next'); tap('skip-next'); time.sleep(3)
    next_morning(); time.sleep(50); quiet = not playing()
    if not quiet: open_app(); solve()
    assert quiet, 'rang although skipped'
    home(); set_clock('120000'); time.sleep(2); next_morning(); ms = expect_ring(); open_app(); solve()
    return 'silent on the skipped day, rang on the following one'

@scenario('19-blocked-app-is-covered')
def _():
    sh(f'appops set {PKG} GET_USAGE_STATS allow; appops set {PKG} SYSTEM_ALERT_WINDOW allow')
    installed = sh('pm list packages')
    target = next(x for x in ('com.google.android.youtube', 'com.android.chrome', 'com.google.android.deskclock') if f'package:{x}\n' in installed)
    open_link('focus')
    tap('focus-choose'); n = swipe_to(f'app-{target}', 25)
    if n.get('checked') != 'true' and target != 'com.google.android.youtube': press(n)
    tap('focus-choose') if find('focus-choose') is not None else None
    swipe_to('focus-start', 40); tap('focus-start')
    wait('running', lambda: find('focus-running') is not None, 15)
    sh('logcat -c'); home(); sh(f'monkey -p {target} -c android.intent.category.LAUNCHER 1')
    wait('cover', lambda: f'covered {target}' in sh('logcat -d -s WakeFocus:I'), 20); shot('19-covered')
    home(); wait('uncovered', lambda: f'uncovered {target}' in sh('logcat -d -s WakeFocus:I'), 20)
    open_link('focus'); tap('focus-end'); time.sleep(2); sh('logcat -c'); home(); sh(f'monkey -p {target} -c android.intent.category.LAUNCHER 1'); time.sleep(5)
    assert 'covered' not in sh('logcat -d -s WakeFocus:I'), 'covered after the block ended'
    home(); return f'{target} covered while blocked, free afterwards'

json.dump(results, open(f'{OUT}/results.json', 'w'), indent=2)
table = '| Scenario | Result | Detail |\n|---|---|---|\n' + '\n'.join(f"| {r['scenario']} | {'pass' if r['ok'] else '**FAIL**'} | {r['detail']} |" for r in results)
print(table)
if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(f"## Android {sh('getprop ro.build.version.release').strip()}\n{table}\n")
sys.exit(any(not r['ok'] for r in results))
