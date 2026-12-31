from PIL import Image
from pathlib import Path
import json

root = Path("characters")
rigdir = root / "rig"
rigfile = rigdir / "rig.json"

data = json.loads(rigfile.read_text(encoding="utf-8"))
parts = {p["id"]: p for p in data["parts"]}
W = data["canvas"]["width"]

pairs = [
    ("01_back_left_leg", "02_back_right_leg"),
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

    width, height = mirrored.size

    right["x"] = W - left["x"] - width
    right["y"] = left["y"]
    right["pivot"] = {
        "x": width - left["pivot"]["x"],
        "y": left["pivot"]["y"]
    }

    print(
        f"{left_id} == {right_id}: "
        f"{width}x{height}"
    )

rigfile.write_text(
    json.dumps(data, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("Bacak ve ayak simetrisi uygulandı.")
