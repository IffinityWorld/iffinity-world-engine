# Uzun video: 20 sn'lik parcalar halinde, kaldigi yerden devam eden render.
#   python tools/render_long.py <ad> [--jobs=2] [--scale=0.6666667]
# Biten parcalar atlanir; hepsi bitince birlestirilip audio/mix.wav eklenir -> stories/<ad>/out/<ad>.mp4
import json, pathlib, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parents[1]
name = sys.argv[1]; opt = dict(a[2:].split('=') for a in sys.argv[2:])
D = ROOT / 'stories' / name; OUT = D / 'out'; (D / 'audio').mkdir(exist_ok=True); OUT.mkdir(exist_ok=True)
scale = opt.get('scale', '0.6666667'); SEG = 20
def node(*a): subprocess.run(['node', 'render.mjs', name, f'--scale={scale}', *a], cwd=ROOT / 'engine', check=True, capture_output=True)
node('--cues=1')
DUR = json.load(open(D / 'audio/cues.json'))['DUR']
if not (D / 'audio/mix.wav').exists(): subprocess.run([sys.executable, str(ROOT / 'tools/mix_story.py'), str(D)], check=True)
parts = []
k = 0
while k * SEG < DUR - .05:
    parts.append((k, k * SEG, min(DUR, (k + 1) * SEG))); k += 1
def one(p):
    i, a, b = p
    if not (OUT / f'part_{i:03d}.mp4').exists():
        node(f'--from={a}', f'--to={b}', f'--name=part_{i:03d}', '--crf=21', '--silent=1', '--jpeg=1')
    print(f'parca {i + 1}/{len(parts)} hazir', flush=True)
with ThreadPoolExecutor(int(opt.get('jobs', 2))) as ex: list(ex.map(one, parts))
lst = OUT / 'parts.txt'; lst.write_text(''.join(f"file 'part_{i:03d}.mp4'\n" for i, _, _ in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-i', str(D / 'audio/mix.wav'), '-map', '0:v', '-map', '1:a',
                '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', str(OUT / f'{name}.mp4')], check=True)
print('->', OUT / f'{name}.mp4')
