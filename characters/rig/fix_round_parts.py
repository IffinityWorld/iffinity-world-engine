from PIL import Image, ImageDraw
from pathlib import Path

root = Path("characters")
src = Image.open(root / "original_reference.png").convert("RGBA")
W, H = src.size
S = 4

def curved_mask(points, box):
    mask = Image.new("L", (W*S, H*S), 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(int(x*S), int(y*S)) for x,y in points], fill=255)
    mask = mask.resize((W,H), Image.Resampling.LANCZOS)
    return mask

def save_part(name, points):
    mask = curved_mask(points, None)
    alpha = Image.new("L", (W,H), 0)
    alpha.paste(src.getchannel("A"))
    from PIL import ImageChops
    alpha = ImageChops.multiply(alpha, mask)
    part = src.copy()
    part.putalpha(alpha)
    bbox = alpha.getbbox()
    if bbox:
        part.crop(bbox).save(root / name)

# Yuvarlak el formları; bilek kısmı yukarı doğru uzatıldı.
save_part("07_front_left_hand.png", [
    (52,574),(83,574),(108,585),(123,606),(126,632),
    (119,655),(103,672),(82,681),(59,676),(42,660),
    (34,638),(36,612),(43,590)
])
save_part("08_front_right_hand.png", [
    (298,574),(328,574),(353,585),(370,606),(377,632),
    (371,655),(355,672),(333,681),(310,676),(292,660),
    (282,638),(284,612),(289,590)
])

# Ayakkabılar: köşeli kesim yerine yuvarlak dış hat.
save_part("09_front_left_foot.png", [
    (38,914),(43,892),(57,878),(78,869),(103,868),
    (128,877),(151,891),(166,908),(174,929),
    (176,944),(166,949),(44,949),(35,944),(34,930)
])
save_part("10_front_right_foot.png", [
    (264,929),(273,905),(290,886),(314,873),(339,869),
    (365,878),(386,896),(399,919),(404,938),
    (402,948),(393,951),(271,949),(261,943)
])

# Kolları bileğe doğru uzat: el katmanı üstte kalacağı için birleşim kapanır.
def extend_arm(name, side):
    p = root / name
    im = Image.open(p).convert("RGBA")
    # Yeni tuval, orijinal parçayı yukarıdan aşağıya korur.
    canvas = Image.new("RGBA", (im.width, im.height + 30), (0,0,0,0))
    canvas.alpha_composite(im, (0,0))
    # Alt bölümdeki mevcut renkli/şeffaf pikselleri 30 px uzat.
    # Bu, bilek birleşiminde küçük bir bindirme payı oluşturur.
    for y in range(im.height, im.height+30):
        sy = im.height-1
        for x in range(im.width):
            canvas.putpixel((x,y), im.getpixel((x,sy)))
    canvas.save(p)

extend_arm("03_back_left_arm.png", "left")
extend_arm("04_back_right_arm.png", "right")

print("Tamam: el ve ayak kesimleri yuvarlatıldı; kol bilekleri uzatıldı.")
