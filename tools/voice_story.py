"""story.json -> cumle cumle yerel (ucretsiz) Kokoro sesi + timeline.json.
python tools/voice_story.py stories/<ad> <model.onnx> <voices.bin> [anlatici-sesi]
<ad>/film.json: {"story": "../<klasor>/story.json", "extra": {"<sahne no>": [["narrator","metin"]]}}
"""
import json, pathlib, subprocess, sys, wave, re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

HERE = pathlib.Path(sys.argv[1]).resolve()
film = json.load(open(HERE / 'film.json'))
story = json.load(open(HERE / film['story']))
VOICES = {'narrator': (sys.argv[4] if len(sys.argv) > 4 else 'am_michael', 1.0, .9),
          'alex': ('am_liam', 1.0, .95), 'maya': ('af_heart', 1.0, .95), 'eli': ('am_puck', 1.22, 1.0)}
norm = lambda s: re.sub(r'\W+', ' ', s.lower()).strip()
split = lambda s: [x.strip() for x in re.split(r'(?<=[.!?])\s+', s.strip()) if x.strip()]
by_id = {v['id']: v for v in story['voiceLines']}

def scene_lines(i, sc):
    lines = [('narrator', s) for s in split(sc['narration'])]
    for vid in sc.get('voiceLineIds', []):          # anlatimda gecmeyen satirlar karakter konusmasidir
        v = by_id.get(vid)
        if not v: continue
        who = str(v.get('characterId') or v.get('speaker') or '').lower()
        text = v.get('text', '')
        if norm(text) in norm(sc['narration']) or who not in VOICES: continue
        if who == 'alex' and split(text)[0] and norm(split(text)[0]) in norm(sc['narration']): continue
        pos = 1 if text.startswith('Help') else len(lines)   # ciglik tehlike aninda, diger replikler sahne sonunda
        lines.insert(pos, (who, text))
    return lines + [tuple(x) for x in film.get('extra', {}).get(str(i), [])]

tts = Kokoro(sys.argv[2], sys.argv[3])
out = HERE / 'voice/satir'; out.mkdir(parents=True, exist_ok=True)
timeline, t = [], 1.0
for i, sc in enumerate(story['scenes']):
    if i: t += 1.0
    for k, (who, text) in enumerate(scene_lines(i, sc)):
        lid = f's{i + 1:02d}_{k:02d}'
        voice, pitch, speed = VOICES[who]
        dst = out / f'{lid}.wav'
        parts, audio = (text.split(', ') if who == 'narrator' else [text]), []
        for j, part in enumerate(parts):
            chunk, rate = tts.create(part + (',' if j < len(parts) - 1 else ''), voice=voice, speed=speed, lang='en-us')
            audio += [chunk] + ([np.zeros(int(rate * .28), chunk.dtype)] if j < len(parts) - 1 else [])
        raw = out / f'{lid}.raw.wav'; sf.write(raw, np.concatenate(audio), rate)
        af = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000'
        if pitch != 1.0: af += f',asetrate={int(48000 * pitch)},aresample=48000,atempo={1 / pitch:.4f}'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', af, '-ac', '1', str(dst)], check=True); raw.unlink()
        w = wave.open(str(dst)); sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        env = [float(np.sqrt(np.mean(x[a:a + sr // 24] ** 2))) for a in range(0, len(x), sr // 24)]
        peak = max(env) or 1
        timeline.append(dict(id=lid, scene=i, who=who, start=round(t, 3), end=round(t + len(x) / sr, 3), text=text, mouth=[round(v / peak, 2) for v in env]))
        t += len(x) / sr + (.9 if who != 'narrator' else .55)
    print(sc['id'], round(t, 1), flush=True)
json.dump(dict(dur=round(t + 2.5, 2), lines=timeline), open(HERE / 'timeline.json', 'w'))
