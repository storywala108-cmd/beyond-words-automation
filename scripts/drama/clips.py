"""One clip machine of the drama run (plain GitHub machine, no graphics card): python scripts/drama/clips.py K MACHINES MINUTES
Every K-th shot: Wan 2.2 5B Turbo moves the picture -> the speaker's lips follow the Hindi line (MuseTalk 1.5) -> sharpened to 1080p.
First of all a living still of each shot, so a shot is never missing. Results in out/."""
import json, os, subprocess, sys, time
k, n, minutes = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]); T0 = time.time(); left = lambda: minutes - (time.time() - T0) / 60
F = json.load(open('runs/farm.json', encoding='utf8')); out = os.path.abspath('out'); os.makedirs(out, exist_ok=True); py = sys.executable
still, jobs = F['still'][k - 1::n], [j for i, j in enumerate(F['cpu']) if j.get('m', i % n + 1) == k]; HOME = os.path.expanduser('~')
def run(a, t=5400, **kw):
    try: r = subprocess.run(a, capture_output=True, text=True, timeout=t, **kw); return r.returncode == 0, (r.stdout + r.stderr)[-400:]
    except subprocess.TimeoutExpired: return False, 'too long'
for j in still: j['out'] = os.path.join(out, j['out'])
json.dump(still, open('still.json', 'w', encoding='utf8')); print('living stills', run([py, '-I', 'scripts/still_anim.py', 'still.json']), round(time.time() - T0), 's', flush=True)
made = 0
for i, j in enumerate(jobs):
    name = os.path.join(out, j['out']); raw = os.path.abspath(f'raw{i}.mp4'); t = time.time()
    if made and left() < 1.15 * per: print('time is up'); break
    json.dump([{**j, 'out': raw}], open('one.json', 'w', encoding='utf8'))
    r = subprocess.run([py, 'scripts/cpu_clips.py', 'one.json', str(max(20, left())), '1'])
    if not os.path.exists(raw): print('no clip for', j['out'], flush=True); continue
    cur = raw
    if j.get('wav'):
        lip = os.path.abspath(f'lip{i}.mp4'); ok, msg = run([HOME + '/musetalk-venv/bin/python', os.path.abspath('scripts/lips.py'), raw, j['wav'], lip] + ([j['side']] if j.get('side') else []), 2400, env={**os.environ, 'MUSETALK': HOME + '/musetalk', 'CPU': '1'})
        print('lips', j['out'], ok, '' if ok else msg, round(time.time() - t), 's', flush=True)
        if ok and os.path.exists(lip): cur = lip
    ok, msg = run([py, '-I', 'scripts/upscale.py', cur, name + '.part.mp4'], 3000); print('sharp', j['out'], ok, msg.strip()[-120:], flush=True)
    if ok: os.replace(name + '.part.mp4', name)
    else: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', cur, '-an', '-c:v', 'libx264', '-crf', '15', name], check=True)
    made += 1; per = (time.time() - T0) / 60 / made; print('SHOT', j['out'], 'finished after', round(time.time() - t), 's', flush=True)
for f in os.listdir(out):
    if '.part' in f: os.remove(os.path.join(out, f))
print(made, 'of', len(jobs), 'shots moving')
if jobs and not made: sys.exit('this machine made nothing')
