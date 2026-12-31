from PIL import Image, ImageFilter
from pathlib import Path
import json

root = Path("characters")
rigdir = root / "rig"
rigfile = rigdir / "rig.json"

data = json.loads(rigfile.read_text(encoding="utf-8"))
parts = {p["id"]: p for p in data["parts"]}
W = data["canvas"]["width"]

# Sağ parçalar sol parçaların tam aynası olacak.
pairs = [
    ("01_back_left_leg", "02_back_right_leg"),
    ("07_front_left_hand", "08_front_right_hand"),
    ("09_front_left_foot", "10_front_right_foot"),
]

for left_id, right_id in pairs:
    left = parts[left_id]
    right = parts[right_id]

    left_path = (rigdir / left["file"]).resolve()
    right_path = (rigdir / right["file"]).resolve()

    img = Image.open(left_path).convert("RGBA")
    mirrored = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    mirrored.save(right_path)

    w, h = mirrored.size
    right["x"] = W - left["x"] - w
    right["y"] = left["y"]
    right["pivot"] = {
        "x": w - left["pivot"]["x"],
        "y": left["pivot"]["y"]
    }

    print(f"Simetrik: {left_id} / {right_id} ({w}x{h})")


# Dış kenarlardaki küçük maske pürüzlerini temizle.
# Yalnızca alfa kanalına uygulanır; karakterin renkleri korunur.
for p in data["parts"]:
    path = (rigdir / p["file"]).resolve()
    img = Image.open(path).convert("RGBA")

    r, g, b, a = img.split()

    # Tek piksellik çıkıntı ve girintileri yumuşat.
    clean_alpha = a.filter(ImageFilter.MedianFilter(3))

    img.putalpha(clean_alpha)
    img.save(path)

# Hoodie gövdesinde de küçük kenar pürüzlerini temizle.
torso = parts["05_torso"]
torso_path = (rigdir / torso["file"]).resolve()
img = Image.open(torso_path).convert("RGBA")
r, g, b, a = img.split()
img.putalpha(a.filter(ImageFilter.MedianFilter(3)))
img.save(torso_path)

rigfile.write_text(
    json.dumps(data, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("Eller, bacaklar ve ayaklar eşitlendi.")
print("Dış konturların küçük kesim pürüzleri temizlendi.")
print("Rig koordinatları güncellendi.")
