# Sentezlenmis muzik + efekt + anlatim sesi (ornek kayit kullanilmaz).  python tools/mix_story.py stories/<ad>
import json, pathlib, subprocess, re, sys
import numpy as np
SR = 48000; D = pathlib.Path(sys.argv[1]).resolve()
cfg = json.load(open(D / 'audio/cues.json')); TL = json.load(open(D / 'timeline.json'))
DUR = cfg['DUR']; N = int(DUR * SR); rng = np.random.default_rng(7)
def tt(d): return np.arange(int(d * SR)) / SR
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4), len(x))
def noise(d): return rng.standard_normal(int(d * SR))
def fade(x, a=.3, b=.3):
    t = np.arange(len(x)) / SR; return x * np.clip(np.minimum(t / a, (len(x) / SR - t) / b), 0, 1)
def put(buf, t, x, g=1.0):
    i = max(0, int(t * SR)); j = min(len(buf), i + len(x))
    if j > i: buf[i:j] += x[:j - i] * g

voice = np.zeros(N)
for l in TL['lines']:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(D / f"voice/satir/{l['id']}.wav"), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    w = band(np.frombuffer(raw, np.float32).astype(float), 90, 11000); w = w + .35 * band(w, 2500, 6000)
    put(voice, l['start'], w * .14 / max(1e-6, np.sqrt(np.mean(w ** 2))))

sfx = np.zeros(N)
for c in cfg['cues']:
    t, s = c['t'], c['s']; d = c.get('end', t + 1) - t
    if s == 'city':
        put(sfx, t, fade(band(noise(d), 500, 3000) * .006 + band(noise(d), 60, 300) * .035, .8, .5))
    elif s == 'rain':
        put(sfx, t, fade(band(noise(d), 900, 7000) * .014 + band(noise(d), 200, 900) * .01, 1.0, 1.0))
    elif s == 'brake':      # yaklasan motor + fren civiltisi
        x = tt(d); put(sfx, t, band(noise(d), 40, 220) * np.linspace(.02, .3, len(x)))
        sq = np.sin(2 * np.pi * np.cumsum(2100 + 250 * np.sin(x * 31)) / SR) * np.clip((x - d * .45) / (d * .5), 0, 1) * .05
        put(sfx, t, fade(sq, .05, .05))
    elif s == 'impact':
        x = tt(1.8); boom = np.sin(2 * np.pi * np.cumsum(32 + 70 * np.exp(-x * 9)) / SR) * np.exp(-x * 3)
        put(sfx, t, boom * .75 + band(noise(1.8), 200, 4000) * np.exp(-x * 9) * .25)
    elif s == 'dar':        # bant kapanirken alttan gelen yumusak kabarma
        x = tt(1.6); put(sfx, t, fade(np.sin(2 * np.pi * np.cumsum(38 + 18 * x) / SR) * .34 + band(noise(1.6), 40, 150) * .09, .55, .8))
    elif s == 'ac':
        put(sfx, t, fade(band(noise(.7), 700, 3500) * .025, .3, .35))
    elif s == 'boom':
        x = tt(2.2); put(sfx, t, np.sin(2 * np.pi * np.cumsum(30 + 60 * np.exp(-x * 7)) / SR) * np.exp(-x * 1.9) * .5 + band(noise(2.2), 1500, 8000) * np.exp(-x * 4) * .05)
    elif s == 'skid':
        x = tt(1.3); sq = np.sin(2 * np.pi * np.cumsum(1700 - 300 * x + 180 * np.sin(x * 47)) / SR)
        put(sfx, t, fade(sq * .07 + band(noise(1.3), 1200, 6000) * .07 + band(noise(1.3), 40, 200) * .25, .02, .3))
    elif s == 'whoosh':
        x = tt(.5); put(sfx, t, band(noise(.5), 300, 3500) * np.sin(np.pi * x / .5) ** 3 * .16)
    elif s == 'heart':
        for k in (0, .32, 1.1, 1.42):
            x = tt(.25); put(sfx, t + k, np.sin(2 * np.pi * np.cumsum(48 + 30 * np.exp(-x * 25)) / SR) * np.exp(-x * 16) * .5)
    elif s == 'scrape':
        put(sfx, t, fade(band(noise(1.3), 900, 5200) * (.7 + .3 * np.sin(tt(1.3) * 90)) * .11, .04, .4))
    elif s == 'crunch':
        x = tt(.5); put(sfx, t, band(noise(.5), 700, 7000) * np.exp(-x * 9) * (rng.random(len(x)) > .6) * .45 + band(noise(.5), 80, 400) * np.exp(-x * 14) * .2)
    elif s == 'gasp':
        x = tt(.9); put(sfx, t, band(noise(.9), 500, 2200) * np.sin(np.pi * np.clip(x / .9, 0, 1)) ** 2 * np.exp(-x * 2) * .12)
    elif s == 'rumble':
        x = tt(2.4); put(sfx, t, fade(np.sin(2 * np.pi * (34 + 5 * np.sin(x * 13)) * x) * .28 + band(noise(2.4), 30, 160) * .22 + band(noise(2.4), 900, 4000) * (rng.random(len(x)) > .995) * .6, .08, .9))
    elif s == 'screech':
        put(sfx, t, fade(band(noise(d), 1800, 5000) * np.linspace(.16, 0, int(d * SR)), .02, .2))
    elif s == 'murmur':
        x = tt(d); put(sfx, t, fade(band(noise(d), 180, 900) * (.6 + .4 * np.sin(x * 11) * np.sin(x * 3.7)) * .06, .6, .6))
    elif s == 'room':
        x = tt(d); put(sfx, t, fade(np.sin(2 * np.pi * 120 * x) * .006 + band(noise(d), 100, 700) * .012, .5, .8))
    elif s == 'beeps':
        k = t
        while k < c['end']:
            x = tt(.09); put(sfx, k, fade(np.sin(2 * np.pi * (880 + (k - t) * 180) * x), .005, .02) * .09); k += max(.14, .5 - (k - t) * .1)
    elif s == 'buzz':                                   # sinek
        d = c.get('end', t + 1.5) - t; x = tt(d); f = 190 + 35 * np.sin(x * 9) + 20 * np.sin(x * 23)
        saw = (np.cumsum(f) / SR) % 1 * 2 - 1
        put(sfx, t, fade(band(saw, 150, 3500) * (.6 + .4 * np.sin(x * 5.3) ** 2), .08, .15) * .09)
    elif s == 'creak':
        x = tt(1.0); f = 150 + 60 * np.sin(x * 17) + 90 * x
        saw = (np.cumsum(f) / SR) % 1 * 2 - 1
        put(sfx, t, fade(band(saw * (1 + .6 * noise(1.0)), 300, 2600), .03, .3) * .14)

def hz(n):
    m = re.match(r'([A-G])(b?)(\d)', n); k = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[m[1]] - (1 if m[2] else 0)
    return 440 * 2 ** ((k + 12 * (int(m[3]) + 1) - 69) / 12)
mus = np.zeros(N)
def pad(t, notes, d, g):
    x = tt(d); y = sum(np.sin(2 * np.pi * hz(n) * m * x) / m ** 2 for n in notes for m in (1, 1.003, 2))
    put(mus, t, fade(y / len(notes), 1.2, 1.2) * g)
chords = [['D3', 'F3', 'A3'], ['Bb2', 'D3', 'F3'], ['G2', 'Bb2', 'D3'], ['A2', 'C3', 'E3']]
k, i = 0.0, 0
while k < DUR: pad(k, chords[i % 4], 5.2, .035); k += 4.2; i += 1
B = 60 / 108; k, j = TL['lines'][0]['start'], 0
while k < DUR - 1:
    x = tt(.16); put(mus, k, np.sin(2 * np.pi * np.cumsum(55 + 90 * np.exp(-x * 30)) / SR) * np.exp(-x * 20) * (.11 if j % 2 == 0 else .05))
    n = chords[int(k / 4.2) % 4][j % 3]; x = tt(.4); put(mus, k + B / 2, np.sin(2 * np.pi * hz(n) * 2 * x) * np.exp(-x * 9) * .045)
    k += B; j += 1
hit = next((c['t'] for c in cfg['cues'] if c['s'] == 'impact'), 0); k = TL['lines'][0]['start']
while k < hit - .4:                                  # gerilim nabzi
    x = tt(.3); put(mus, k, np.sin(2 * np.pi * hz('D2') * x) * np.exp(-x * 12) * .16); k += .42

duck = np.convolve((np.abs(voice) > .01).astype(float), np.ones(SR // 4) / (SR // 4), 'same')
mix = voice + (mus + sfx) * (1 - .45 * np.clip(duck * 2, 0, 1))
mix = fade(mix, .2, 1.0); mix /= max(1.0, np.abs(mix).max() / .95)
st = np.stack([mix, mix], 1).astype(np.float32).tobytes()
pre = D / 'audio/premix.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', str(pre)], input=st, check=True)
T = 'loudnorm=I=-15:TP=-1.5:LRA=11'
m = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(pre), '-af', T + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
j = json.loads(m[m.rindex('{'):])
af = f"{T}:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(pre), '-af', af, '-ar', str(SR), str(D / 'audio/mix.wav')], check=True)
pre.unlink()
