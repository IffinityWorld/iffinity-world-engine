"""Onayli karakter cizimlerinden animasyon katmanlari uretir. Kaynak dosyalar DEGISTIRILMEZ.
Cikti: characters/toon/<id>/{body,arm,foot,front,back}.png + characters/toon/rig.json
"""
import json, pathlib
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIB, OUT = ROOT / 'characters/library', ROOT / 'characters/toon'

# Koordinatlar side.png pikselleri
SPEC = {
    'alex': dict(lib='character_001', hem=645, hip=(212, 625), shoulder=(200, 425), ankle=(188, 872), ground=945,
                 foot=(120, 852, 306, 950), mouth=(262, 322), height=1.0,
                 face=dict(eye=(267, 260, 10, 22), patch=3, patchRy=3, patchUp=0, browMin=240, eyeBg=(245, 262), mouth=(265, 322, 19, 12), skin=(234, 322)),
                 arm=[(176,404),(222,400),(246,432),(256,540),(264,578),(250,604),(260,655),(236,692),(188,695),(162,660),(166,606),(146,590),(156,516),(164,440)]),
    'maya': dict(lib='character_002', hem=645, hip=(167, 625), shoulder=(160, 420), ankle=(147, 872), ground=945,
                 foot=(70, 846, 268, 950), mouth=(226, 320), height=0.98,
                 face=dict(eye=(226, 266, 11, 27), patch=5, patchRy=6, browAlways=True, browMin=232, eyeBg=(205, 268), mouth=(226, 318, 14, 11), skin=(194, 300)),
                 arm=[(148,400),(188,396),(202,432),(208,540),(214,578),(204,602),(218,652),(192,690),(144,692),(116,660),(122,606),(100,590),(112,480),(126,430)]),
    'eli':  dict(lib='character_003', hem=648, hip=(276, 640), shoulder=(248, 440), ankle=(254, 915), ground=993,
                 foot=(174, 896, 378, 998), mouth=(338, 316), height=0.74,
                 face=dict(eye=(353, 272, 10, 30), patch=17, browAlways=True, eyeBg=(328, 282), mouth=(334, 318, 17, 11), skin=(320, 318)),
                 arm=[(226,410),(282,412),(304,470),(322,603),(292,612),(292,650),(300,680),(270,716),(222,712),(204,672),(200,612),(196,470)]),
}

def cut_background(path):
    """Beyaz zemini kenarlardan tasirarak siler (yuzdeki beyazlara dokunmaz)."""
    im = Image.open(path).convert('RGBA')
    if im.getpixel((2, 2))[3] == 0:
        return im
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    q = deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y * w + x]:
            continue
        seen[y * w + x] = 1
        if min(px[x, y][:3]) < 200:
            continue
        px[x, y] = (0, 0, 0, 0)
        q.extend(((x+1, y), (x-1, y), (x, y+1), (x, y-1)))
    a = im.getchannel('A').filter(ImageFilter.MinFilter(3))   # beyaz hale temizligi
    im.putalpha(a)
    return im

def masked(im, mask):
    out = Image.new('RGBA', im.size)
    out.paste(im, (0, 0), mask)
    return out

rig = {}
for name, s in SPEC.items():
    d = OUT / name
    d.mkdir(parents=True, exist_ok=True)
    side = cut_background(LIB / s['lib'] / 'side.png')
    for v in ('front', 'back'):
        cut_background(LIB / s['lib'] / f'{v}.png').save(d / f'{v}.png')
    w, h = side.size
    arm_mask = Image.new('L', side.size, 0)
    ImageDraw.Draw(arm_mask).polygon(s['arm'], fill=255)
    masked(side, arm_mask).save(d / 'arm.png')

    body = side.copy()
    bd = ImageDraw.Draw(body)
    bd.rectangle([0, s['hem'], w, h], fill=(0, 0, 0, 0))
    # kolun altinda kalan yeri govde rengiyle doldur (yalnizca govde sinirlari icinde)
    sx, sy = s['shoulder']
    xs = [p[0] for p in s['arm']]
    base = side.getpixel((min(xs) + 22, sy + 105))[:3]
    hole = Image.new('L', side.size, 0)
    hd = ImageDraw.Draw(hole)
    hd.polygon(s['arm'], fill=255)
    hd.rectangle([0, s['hem'] - 8, w, h], fill=0)
    body.paste(Image.new('RGBA', side.size, base + (255,)), (0, 0), hole)
    bd.line([(min(xs) + 6, s['hem'] - 6), (max(xs) - 6, s['hem'] - 6)], fill=(8, 4, 12, 255), width=9)
    body.save(d / 'body.png')

    fx0, fy0, fx1, fy1 = s['foot']
    side.crop((fx0, fy0, min(fx1, w), min(fy1, h))).save(d / 'foot.png')
    ax, ay = s['ankle']
    leg = side.getpixel((ax + 6, ay - 60))[:3]
    face = s.get('face')
    if face:
        col = lambda p: '#%02x%02x%02x' % side.getpixel(p)[:3]
        face = dict(face, eyeColor=col(face['eyeBg']), skinColor=col(face['skin']))
    rig[name] = dict(face=face, size=[w, h], hip=s['hip'], shoulder=s['shoulder'], ankle=s['ankle'], ground=s['ground'],
                     footOrigin=[fx0, fy0], mouth=s['mouth'], height=s['height'], legColor='#%02x%02x%02x' % leg)

(OUT / 'rig.json').write_text(json.dumps(rig, indent=1))
print(json.dumps({k: v['legColor'] for k, v in rig.items()}))
