# 10x Stronger: sahne 1-2 on izlemesi

```bash
cd engine && npm install && pip install piper-tts numpy
python ../tools/make_cutouts.py                      # karakter katmanlari (pillow gerekir)
python ../stories/preview-10x/voice.py <en-us-libritts-high.onnx>
node render.mjs preview-10x --cues=1
python ../stories/preview-10x/mix.py
node render.mjs preview-10x --name=onizleme          # 1920x1080 (720p icin --scale=0.6666667)
```

Ses modeli: Piper `voice-en-us-libritts-high` (github.com/rhasspy/piper, v0.0.2).
LibriTTS veri seti CC BY 4.0: videoyu yayinlarken atif ver (http://www.openslr.org/60/).
