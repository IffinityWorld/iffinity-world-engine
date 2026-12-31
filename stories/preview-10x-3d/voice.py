"""Ilk iki sahnenin seslendirmesi (yerel Kokoro-82M, Apache 2.0, ucretsiz) + zamanlama.
  python voice.py <kokoro-v1.0.onnx> <voices-v1.0.bin> [anlatici_sesi]
Cikti: voice/satir/*.wav, voice/satirlar.json, timeline.json
"""
import json, sys, wave, subprocess, pathlib
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = pathlib.Path(__file__).resolve().parent
# id, konusmaci, sonrasindaki bosluk (sn), metin  (story.json sahne 1-2 metni)
LINES = [
    ('a1', 'narrator', 0.30, 'A bus skidded toward a child.'),
    ('a2', 'narrator', 0.35, 'Alex stepped into its path, before anyone could move.'),
    ('e1', 'eli',      0.30, 'Help! Somebody, please!'),
    ('a3', 'narrator', 0.40, 'He caught the front bumper with one hand, shoes scraping across the rain-slick road.'),
    ('a4', 'narrator', 1.00, 'The bus stopped inches from the boy.'),
    ('w1', 'eli',      0.70, 'Wait... how did you do that?'),
    ('a5', 'narrator', 0.50, 'The crowd stared, and Alex stared at his own hand.'),
    ('a6', 'narrator', 0.80, 'A witness whispered that the vehicle had weighed several tons.'),
    ('n1', 'narrator', 0.90, 'This morning, he was normal. Now, he was ten times stronger.'),
    ('t1', 'narrator', 1.40, 'So what if you were ten times stronger?'),
    ('t2', 'narrator', 0.90, "Here's how it works."),
    ('b1', 'narrator', 0.45, 'At the clinic, doctors repeated the test three times.'),
    ('b2', 'narrator', 0.50, "The machine showed force far beyond an ordinary adult's limit."),
    ('b3', 'narrator', 0.60, 'Alex lifted the test rig carefully, but its support frame bent anyway.'),
    ('b4', 'narrator', 0.60, 'The doctor lowered his clipboard.'),
    ('b5', 'narrator', 1.50, 'Nobody could explain what had changed, or what it might cost.'),
]
# Kokoro ses adi, perde carpani, hiz. Eli ERKEK cocuk: erkek ses, inceltilmis.
VOICES = {'narrator': (sys.argv[3] if len(sys.argv) > 3 else 'am_michael', 1.0, 0.9), 'eli': ('am_puck', 1.22, 1.0)}
# anlatim vurgusu: satir bazinda hiz carpani (gerilim biraz hizli, aciklama ve soru agir)
PACE = {'a1': .96, 'a3': 1.05, 'a4': .93, 'a6': .94, 'n1': .93, 't1': .9, 'b4': .94, 'b5': .9}

tts = Kokoro(sys.argv[1], sys.argv[2])
out = HERE / 'voice/satir'
timeline, t = [], 1.0
for lid, who, gap, text in LINES:
    voice, pitch, speed = VOICES[who]
    raw = out / f'{lid}.raw.wav'
    parts, audio = (text.split(', ') if who == 'narrator' else [text]), []
    for i, part in enumerate(parts):              # virgulde anlatici nefesi
        chunk, rate = tts.create(part + (',' if i < len(parts) - 1 else ''), voice=voice, speed=speed * PACE.get(lid, 1), lang='en-us')
        audio += [chunk] + ([np.zeros(int(rate * .3), chunk.dtype)] if i < len(parts) - 1 else [])
    sf.write(raw, np.concatenate(audio), rate)
    af = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000'
    if pitch != 1.0:
        af += f',asetrate={int(48000*pitch)},aresample=48000,atempo={1/pitch:.4f}'
    dst = out / f'{lid}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', af, '-ac', '1', str(dst)], check=True)
    raw.unlink()
    w = wave.open(str(dst)); sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    dur = len(x) / sr
    env = [float(np.sqrt(np.mean(x[i:i + sr // 24] ** 2))) for i in range(0, len(x), sr // 24)]
    peak = max(env) or 1
    timeline.append(dict(id=lid, who=who, start=round(t, 3), end=round(t + dur, 3), text=text,
                         mouth=[round(v / peak, 2) for v in env]))
    t += dur + gap
json.dump(dict(dur=round(t + 2.5, 2), lines=timeline), open(HERE / 'timeline.json', 'w'), indent=1)
json.dump([dict(id=l['id'], kim=l['who']) for l in timeline], open(HERE / 'voice/satirlar.json', 'w'))
print('sure', round(t + 2.5, 2), [(l['id'], l['start']) for l in timeline])
