from PIL import Image, ImageDraw, ImageChops
from pathlib import Path
import json, math

root = Path("characters")
rig_dir = root / "rig"
src = Image.open(root / "original_reference.png").convert("RGBA")
W, H = src.size
S = 4

def smooth_mask(points):
    mask = Image.new("L", (W*S, H*S), 0)
    ImageDraw.Draw(mask).polygon(
        [(int(x*S), int(y*S)) for x,y in points], fill=255
    )
    return mask.resize((W,H), Image.Resampling.LANCZOS)

def extract(name, points, pivot):
    mask = smooth_mask(points)
    alpha = ImageChops.multiply(src.getchannel("A"), mask)
    bbox = alpha.getbbox()
    if not bbox:
        raise RuntimeError(f"Boş parça: {name}")
    part = src.crop(bbox)
    part.putalpha(alpha.crop(bbox))
    part.save(root / name)
    x,y,_,_ = bbox
    return {
        "id": name.replace(".png",""),
        "file": "../" + name,
        "x": x, "y": y,
        "pivot": {"x": pivot[0], "y": pivot[1]},
        "layer": 0
    }

# El ve ayaklar: dış siyah kontur dahil, orijinal siluet.
updates = {}

updates["07_front_left_hand.png"] = extract(
 "07_front_left_hand.png",
 [(42,584),(54,575),(76,574),(96,580),(113,593),
  (124,611),(127,633),(121,653),(107,669),(88,679),
  (67,679),(49,669),(38,652),(33,632),(35,611)],
 (48,12)
)
updates["08_front_right_hand.png"] = extract(
 "08_front_right_hand.png",
 [(293,584),(305,575),(327,574),(348,580),(365,593),
  (376,611),(379,633),(373,653),(359,669),(340,679),
  (319,679),(301,669),(290,652),(285,632),(287,611)],
 (48,12)
)
updates["09_front_left_foot.png"] = extract(
 "09_front_left_foot.png",
 [(36,930),(39,908),(49,889),(66,875),(87,867),
  (111,867),(135,875),(155,890),(169,909),
  (176,929),(176,944),(168,949),(43,950),(35,944)],
 (72,25)
)
updates["10_front_right_foot.png"] = extract(
 "10_front_right_foot.png",
 [(262,929),(270,908),(285,889),(304,875),(328,867),
  (351,868),(374,878),(391,895),(402,916),
  (405,936),(402,948),(394,951),(270,950),(261,943)],
 (72,25)
)

# Kolları da uzatılmış dosyalardan değil, orijinalden yeniden çıkar.
updates["03_back_left_arm.png"] = extract(
 "03_back_left_arm.png",
 [(111,378),(139,379),(163,391),(179,411),(178,438),
  (165,475),(150,516),(135,557),(120,589),
  (99,592),(73,580),(48,568),(42,552),(59,506),
  (76,458),(93,411)],
 (75,22)
)
updates["04_back_right_arm.png"] = extract(
 "04_back_right_arm.png",
 [(265,378),(291,379),(314,391),(331,411),(346,458),
  (363,506),(380,552),(374,568),(349,580),
  (323,592),(302,589),(287,557),(272,516),
  (257,475),(244,438),(243,411)],
 (60,22)
)

rig_path = rig_dir / "rig.json"
data = json.loads(rig_path.read_text(encoding="utf-8"))

for part in data["parts"]:
    key = Path(part["file"]).name
    if key in updates:
        old_layer = part["layer"]
        part.update(updates[key])
        part["layer"] = old_layer

rig_path.write_text(
    json.dumps(data, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("Tamamlandı: 6 parça orijinal görselden yeniden çıkarıldı.")
for name in updates:
    p = Image.open(root / name)
    print(f"{name}: {p.size}")
print("rig.json koordinatları otomatik güncellendi.")
