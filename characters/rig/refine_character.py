from PIL import Image, ImageDraw, ImageFilter, ImageChops
from pathlib import Path
import json

root = Path("characters")
rigdir = root / "rig"
src = Image.open(root / "original_reference.png").convert("RGBA")
W, H = src.size
S = 4

def make_mask(points=None, shapes=None):
    mask = Image.new("L", (W*S, H*S), 0)
    d = ImageDraw.Draw(mask)

    if points:
        d.polygon([(int(x*S), int(y*S)) for x,y in points], fill=255)

    if shapes:
        for kind, coords in shapes:
            coords = tuple(int(v*S) for v in coords)
            if kind == "ellipse":
                d.ellipse(coords, fill=255)
            elif kind == "rect":
                d.rectangle(coords, fill=255)

    mask = mask.resize((W,H), Image.Resampling.LANCZOS)
    # Kenarlara küçük örtüşme payı ekle.
    mask = mask.filter(ImageFilter.MaxFilter(3))
    return ImageChops.multiply(src.getchannel("A"), mask)

def extract(filename, points=None, shapes=None, layer=1):
    alpha = make_mask(points, shapes)
    bbox = alpha.getbbox()
    if not bbox:
        raise RuntimeError(f"Boş maske: {filename}")

    part = src.crop(bbox)
    part.putalpha(alpha.crop(bbox))
    part.save(root / filename)

    x1,y1,x2,y2 = bbox
    return {
        "id": filename.replace(".png",""),
        "file": "../" + filename,
        "x": x1,
        "y": y1,
        "pivot": {"x": (x2-x1)//2, "y": (y2-y1)//2},
        "layer": layer
    }

# Yeni parçalar: siyah konturları da kapsayan geniş maskeler.
new_parts = {}

# Bacaklar: dış kenarlarda kontur payı genişletildi.
new_parts["01_back_left_leg.png"] = extract(
 "01_back_left_leg.png",
 [(99,625),(194,625),(188,690),(178,760),(164,845),
  (158,897),(103,904),(111,850),(120,780),(130,710)],
 layer=1
)
new_parts["02_back_right_leg.png"] = extract(
 "02_back_right_leg.png",
 [(211,625),(279,625),(278,700),(291,780),(312,850),
  (333,904),(270,903),(254,850),(239,780),(226,700)],
 layer=2
)

# Kollar: manşet ve bilek birleşimlerinde bindirme payı.
new_parts["03_back_left_arm.png"] = extract(
 "03_back_left_arm.png",
 [(108,375),(145,377),(168,390),(183,415),(177,450),
  (162,492),(145,535),(126,579),(108,593),(78,585),
  (49,568),(42,552),(62,500),(80,450),(94,408)],
 layer=3
)
new_parts["04_back_right_arm.png"] = extract(
 "04_back_right_arm.png",
 [(260,375),(296,377),(319,390),(334,415),(347,450),
  (365,500),(384,552),(377,568),(348,585),(320,593),
  (302,579),(283,535),(266,492),(251,450),(243,415)],
 layer=4
)

# Hoodie gövdesi: iki omuz ve kapüşon kenarları korunur.
new_parts["05_torso.png"] = extract(
 "05_torso.png",
 [(108,344),(125,345),(151,350),(202,361),(254,350),
  (282,345),(303,344),(310,359),(309,389),(318,405),
  (304,424),(310,477),(315,540),(309,606),(302,645),
  (276,655),(228,658),(177,656),(137,651),(106,642),
  (100,604),(108,540),(113,477),(119,424),(105,405),
  (111,389)],
 layer=5
)

# Baş ve saç: sol sivri uçlar dahil tüm dış siluet.
new_parts["06_head.png"] = extract(
 "06_head.png",
 [(0,170),(12,145),(32,112),(41,85),(71,85),
  (110,72),(148,58),(181,58),(207,70),(202,31),
  (222,32),(250,51),(274,83),(295,103),(337,63),
  (338,96),(326,126),(359,132),(378,157),(354,170),
  (380,197),(378,230),(365,265),(376,286),(366,317),
  (349,340),(321,350),(275,351),(220,353),(166,351),
  (120,350),(88,344),(59,324),(31,303),(15,276),
  (0,248)],
 layer=6
)

# Eller: dairesel eldiven + kola bağlanan üst bölüm.
new_parts["07_front_left_hand.png"] = extract(
 "07_front_left_hand.png",
 shapes=[
  ("ellipse",(35,590,128,682)),
  ("rect",(51,570,111,627))
 ],
 layer=7
)
new_parts["08_front_right_hand.png"] = extract(
 "08_front_right_hand.png",
 shapes=[
  ("ellipse",(279,590,374,682)),
  ("rect",(296,570,356,627))
 ],
 layer=8
)

# Ayakkabılar: yuvarlak taban ve sivri olmayan üst hat.
new_parts["09_front_left_foot.png"] = extract(
 "09_front_left_foot.png",
 [(34,930),(38,906),(49,887),(66,874),(88,866),
  (111,867),(135,875),(155,890),(169,909),
  (176,929),(177,944),(169,950),(43,950),(34,944)],
 layer=9
)
new_parts["10_front_right_foot.png"] = extract(
 "10_front_right_foot.png",
 [(261,930),(269,907),(285,887),(304,874),(328,866),
  (351,867),(374,877),(392,895),(402,917),
  (405,938),(402,949),(393,951),(270,950),(261,944)],
 layer=10
)

# Rig koordinatlarını yeni kırpımlara göre güncelle.
rigfile = rigdir / "rig.json"
data = json.loads(rigfile.read_text(encoding="utf-8"))

for part in data["parts"]:
    name = Path(part["file"]).name
    if name in new_parts:
        part.update(new_parts[name])

rigfile.write_text(
    json.dumps(data, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("10 karakter parçası yeniden işlendi.")
for name in new_parts:
    im = Image.open(root / name)
    print(f"{name}: {im.size}")
print("Siyah konturlar ve koordinatlar güncellendi.")
