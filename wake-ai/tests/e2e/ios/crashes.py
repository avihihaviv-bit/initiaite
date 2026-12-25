"""Prints the essentials of crash reports from the last ten minutes."""
import glob, json, os, time
for path in glob.glob(os.path.expanduser('~/Library/Logs/DiagnosticReports/**/*.ips'), recursive=True):
    if time.time() - os.path.getmtime(path) > 600: continue
    head, _, body = open(path, errors='replace').read().partition('\n')
    try: r = json.loads(body)
    except ValueError: continue
    print(os.path.basename(path), r.get('captureTime'), r.get('exception'), r.get('termination'), str(r.get('asi'))[:900])
    images = r.get('usedImages', [])
    def show(frames):
        for f in frames[:22]:
            i = f.get('imageIndex', -1)
            print('   ', images[i].get('name') if 0 <= i < len(images) else '?', f.get('symbol'))
    if r.get('lastExceptionBacktrace'): print('  exception:'); show(r['lastExceptionBacktrace'])
    if 'faultingThread' in r: print('  crashed thread:'); show(r['threads'][r['faultingThread']]['frames'])
