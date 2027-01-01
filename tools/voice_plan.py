"""plan.json -> ses + timeline.json (yerel, ucretsiz Kokoro).
python tools/voice_plan.py stories/<ad> <model.onnx> <voices.bin>
Her cumle bir cekim planidir; sozsuz planlar "pause" kadar surer.
"""
import json, pathlib, subprocess, sys, wave
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

HERE = pathlib.Path(sys.argv[1]).resolve()
plan = json.load(open(HERE / 'plan.json'))
VOICES = {'narrator': ('am_michael', 1.0, .95), 'you': ('am_liam', 1.0, .95), 'maya': ('af_heart', 1.0, .95), 'eli': ('am_puck', 1.22, 1.0)}
tts = Kokoro(sys.argv[2], sys.argv[3])
out = HERE / 'voice/satir'; out.mkdir(parents=True, exist_ok=True)
lines, beats, t = [], [], 0.0
for b in plan['beats']:
    speech = 0
    if b.get('text'):
        voice, pitch, speed = VOICES[b['who']]
        dst = out / f"{b['id']}.wav"; raw = out / 'raw.tmp.wav'
        audio, rate = tts.create(b['text'], voice=voice, speed=speed, lang='en-us')
        sf.write(raw, audio, rate)
        af = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000'
        if pitch != 1.0: af += f',asetrate={int(48000 * pitch)},aresample=48000,atempo={1 / pitch:.4f}'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', af, '-ac', '1', str(dst)], check=True); raw.unlink()
        w = wave.open(str(dst)); sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        env = [float(np.sqrt(np.mean(x[a:a + sr // 24] ** 2))) for a in range(0, len(x), sr // 24)]
        peak = max(env) or 1; speech = len(x) / sr
        start = t + b.get('lead', .15)
        lines.append(dict(id=b['id'], who=b['who'], start=round(start, 3), end=round(start + speech, 3), text=b['text'], mouth=[round(v / peak, 2) for v in env]))
    dur = max(b.get('pause', 0), speech + b.get('lead', .15) + b.get('tail', .35) if speech else 0, b.get('min', 0))
    dur = round(dur * 24) / 24
    beats.append(dict(id=b['id'], start=round(t, 4), dur=round(dur, 4))); t += dur
json.dump(dict(dur=round(t, 4), lines=lines, beats=beats), open(HERE / 'timeline.json', 'w'))
print('sure', round(t, 1), 'sn,', len(beats), 'plan,', len(lines), 'replik')
