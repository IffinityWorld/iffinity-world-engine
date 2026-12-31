# 10x Stronger: sahne 1-2 on izlemesi

```bash
cd engine && npm install && pip install kokoro-onnx soundfile numpy pillow
python ../tools/make_cutouts.py                      # karakter katmanlari (pillow gerekir)
python ../stories/preview-10x/voice.py <kokoro-v1.0.onnx> <voices-v1.0.bin> [am_puck]
node render.mjs preview-10x --cues=1
python ../stories/preview-10x/mix.py
node render.mjs preview-10x --name=onizleme          # 1920x1080 (720p icin --scale=0.6666667)
```

Ses modeli: Kokoro-82M (Apache 2.0); dosyalar github.com/thewh1teagle/kokoro-onnx releases, model-files-v1.0.
