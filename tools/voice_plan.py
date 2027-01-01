"""plan.json -> ses + timeline.json.
Yerel (ucretsiz) taslak ses:
  python tools/voice_plan.py stories/<ad> <kokoro.onnx> <voices.bin>
ElevenLabs (UCRETLI kredi harcar; anahtar .env icindeki ELEVENLABS_API_KEY, sesler tools/voices.elevenlabs.json):
  python tools/voice_plan.py stories/<ad> --elevenlabs --dry-run   # yalnizca kredi hesabi, baglanti yok
  python tools/voice_plan.py stories/<ad> --elevenlabs
Ayni cumle + ayni ses bir daha uretilmez (voice/eleven/ onbellegi).
Her cumle bir cekim planidir; sozsuz planlar "pause" kadar surer.
"""
import hashlib, json, os, pathlib, subprocess, sys, urllib.error, urllib.request, wave
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
ELEVEN, DRY = '--elevenlabs' in sys.argv, '--dry-run' in sys.argv
HERE = pathlib.Path(args[0]).resolve()
plan = json.load(open(HERE / 'plan.json', encoding='utf-8'))
spoken = [b for b in plan['beats'] if b.get('text')]
VOICES = {'narrator': ('am_michael', 1.0, .95), 'you': ('am_liam', 1.0, .95), 'maya': ('af_heart', 1.0, .95), 'eli': ('am_puck', 1.22, 1.0)}

if ELEVEN:
    cfg = json.load(open(ROOT / 'tools/voices.elevenlabs.json', encoding='utf-8'))
    for env in (ROOT / '.env', ROOT / 'app/.env'):
        if env.exists():
            for row in env.read_text(encoding='utf-8').splitlines():
                k, eq, v = row.partition('=')
                if eq and k.strip() == 'ELEVENLABS_API_KEY': os.environ.setdefault('ELEVENLABS_API_KEY', v.strip().strip('"\''))
    def cached(b):
        v = cfg['voices'][b['who']]
        h = hashlib.sha256(json.dumps([cfg['model'], v, b['text']]).encode()).hexdigest()[:20]
        return HERE / 'voice/eleven' / f'{h}.mp3'
    rate = .5 if ('flash' in cfg['model'] or 'turbo' in cfg['model']) else 1.0
    chars = sum(len(b['text']) for b in spoken)
    todo = sum(len(b['text']) for b in spoken if not (cfg['voices'][b['who']] and cached(b).exists()))
    print(f'metin {chars} karakter; yeni uretilecek {todo} karakter = yaklasik {todo * rate:.0f} kredi ({cfg["model"]})')
    if DRY: sys.exit(0)
    missing = sorted({b['who'] for b in spoken if not cfg['voices'].get(b['who'])})
    if missing: sys.exit('tools/voices.elevenlabs.json icinde ses secilmemis: ' + ', '.join(missing) + ' (bkz. python tools/eleven_voices.py)')
    if todo and not os.environ.get('ELEVENLABS_API_KEY'): sys.exit('.env icinde ELEVENLABS_API_KEY yok')

    def synth(b, raw):
        dst = cached(b)
        if not dst.exists():
            url = f"https://api.elevenlabs.io/v1/text-to-speech/{cfg['voices'][b['who']]}?output_format=mp3_44100_128"
            req = urllib.request.Request(url, data=json.dumps({'text': b['text'], 'model_id': cfg['model']}).encode(),
                                         headers={'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'content-type': 'application/json'})
            try:
                data = urllib.request.urlopen(req, timeout=120).read()
            except urllib.error.HTTPError as e:
                sys.exit(f'ElevenLabs hatasi {e.code}: {e.read()[:300].decode(errors="replace")}')
            dst.parent.mkdir(parents=True, exist_ok=True); dst.write_bytes(data)
        return dst, 1.0
else:
    import soundfile as sf
    from kokoro_onnx import Kokoro
    tts = Kokoro(args[1], args[2])

    def synth(b, raw):
        voice, pitch, speed = VOICES[b['who']]
        audio, rate = tts.create(b['text'], voice=voice, speed=speed, lang='en-us')
        sf.write(raw, audio, rate)
        return raw, pitch

out = HERE / 'voice/satir'; out.mkdir(parents=True, exist_ok=True)
lines, beats, t = [], [], 0.0
for b in plan['beats']:
    speech = 0
    if b.get('text'):
        dst = out / f"{b['id']}.wav"; raw = out / 'raw.tmp.wav'
        src, pitch = synth(b, raw)
        af = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000'
        if pitch != 1.0: af += f',asetrate={int(48000 * pitch)},aresample=48000,atempo={1 / pitch:.4f}'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-af', af, '-ac', '1', str(dst)], check=True); raw.unlink(missing_ok=True)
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
