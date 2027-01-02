"""senaryo.txt -> senaryo.json (bolumler, sureler, kural denetimi). Yerel sesle gercek sure olculur.
python tools/script_time.py stories/<ad> <kokoro.onnx> <voices.bin>"""
import json, pathlib, re, sys
from kokoro_onnx import Kokoro
D = pathlib.Path(sys.argv[1]); tts = Kokoro(sys.argv[2], sys.argv[3])
W = {'N': ('narrator', 'am_michael', .95), 'Y': ('you', 'am_liam', .95), 'M': ('maya', 'af_heart', .95), 'E': ('eli', 'am_puck', 1.0), 'X': ('stranger', 'bm_george', 1.0)}
chapters, t, bad = [], 0.0, []
CP = D / 'sure-onbellek.json'; C = json.loads(CP.read_text()) if CP.exists() else {}
for row in (D / 'senaryo.txt').read_text(encoding='utf-8').splitlines():
    if not row.strip() or row.startswith('#'): continue
    if row.startswith('=='): chapters.append(dict(title=row[2:].strip(), start=round(t, 2), beats=[])); continue
    who, text, scene, sfx = row.split('|')
    b = dict(scene=scene, sfx=sfx, start=round(t, 2))
    if who == '-': b['pause'] = float(text); dur = b['pause']
    else:
        name, voice, speed = W[who]
        k = f'{voice}|{speed}|{text}'
        if k not in C:
            audio, rate = tts.create(text, voice=voice, speed=speed, lang='en-us'); C[k] = len(audio) / rate
            CP.write_text(json.dumps(C))
        dur = C[k] * .93 + .55          # bas/son sessizligi kirpilir, plan payi eklenir
        b.update(who=name, text=text)
        bad += [s for s in re.split(r'(?<=[.!?])\s+', text) if len(s.split()) > 9]
    b['dur'] = round(dur, 2); t += dur; chapters[-1]['beats'].append(b)
B = [b for c in chapters for b in c['beats']]; talk = [b for b in B if 'text' in b]
narr = [b for b in talk if b['who'] == 'narrator']
stats = dict(dur=round(t, 1), beats=len(B), lines=len(talk), chars=sum(len(b['text']) for b in talk),
             words=sum(len(b['text'].split()) for b in talk), dialog=round(1 - len(narr) / len(talk), 2),
             silent=round(1 - len(talk) / len(B), 2), you=round(sum(bool(re.search(r'\byou(r|rs|rself)?\b', b['text'], re.I)) for b in narr) / len(narr), 2),
             closeups=sum(b['scene'].startswith('YP') for b in B))
json.dump(dict(stats=stats, chapters=chapters), open(D / 'senaryo.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(stats); print('9 kelimeyi gecen:', bad)
for c in chapters: print(f"{int(c['start'] // 60)}:{int(c['start'] % 60):02d} {c['title']}")
