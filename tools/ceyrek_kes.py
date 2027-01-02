#!/usr/bin/env python3
"""Kullanicinin 9'lu donus sayfasindan (on, capraz, arka x 3) capraz cizimleri keser -> characters/toon/<ad>/quarter.png
Boyut, zemin ve merkez o karakterin front.png'sine gore hizalanir."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
sheet = np.array(Image.open('characters/referans/turnaround-capraz.png').convert('RGB')).astype(int)
white = sheet.min(axis=2) > 236
lab, n = ndimage.label(white)
area = ndimage.sum(white, lab, range(1, n + 1))
edge = set(lab[0]) | set(lab[-1]) | set(lab[:, 0]) | set(lab[:, -1])
# disaridaki beyaz + kol ile govde arasinda kapali kalan beyaz bosluklar
bg = np.isin(lab, [i + 1 for i in range(n) if i + 1 in edge or area[i] > 25])
fg = ~bg
flab, fn = ndimage.label(fg)
boxes = [(s, i + 1) for i, s in enumerate(ndimage.find_objects(flab)) if (flab[s] == i + 1).sum() > 5000]
boxes.sort(key=lambda b: b[0][1].start)
assert len(boxes) == 9, f'{len(boxes)} figur bulundu'
for name, k in (('alex', 1), ('maya', 4), ('eli', 7)):
    s, i = boxes[k]
    rgb = sheet[s].astype(np.uint8)
    alpha = ndimage.binary_erosion(flab[s] == i).astype(np.uint8) * 255   # beyaz hale kalmasin
    crop = Image.fromarray(np.dstack([rgb, alpha]))
    front = Image.open(f'characters/toon/{name}/front.png').convert('RGBA')
    l, t, r, b = front.split()[3].point(lambda a: 255 if a > 128 else 0).getbbox()
    crop = crop.crop(crop.split()[3].getbbox())
    f = (b - t) / crop.height
    big = crop.resize((round(crop.width * f), b - t), Image.LANCZOS)
    col = big.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.6, percent=90))
    col.putalpha(big.split()[3])
    out = Image.new('RGBA', front.size, (0, 0, 0, 0))
    out.paste(col, (round((l + r) / 2 - col.width / 2), t))
    out.save(f'characters/toon/{name}/quarter.png')
    print(name, front.size, crop.size, 'buyutme', round(f, 2), 'genislik', col.width)
