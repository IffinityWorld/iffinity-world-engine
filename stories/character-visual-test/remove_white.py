from PIL import Image
from collections import deque
from pathlib import Path

items = [
    ("characters/references/character_001/front/reference.jpg",
     "stories/character-visual-test/assets/main-transparent.png"),
    ("characters/references/character_002/front/reference.jpg",
     "stories/character-visual-test/assets/support-transparent.png"),
]

for source, target in items:
    im = Image.open(source).convert("RGBA")
    pixels = im.load()
    w, h = im.size
    visited = bytearray(w * h)
    queue = deque()

    def is_white(x, y):
        r, g, b, _ = pixels[x, y]
        return min(r, g, b) > 235 and max(r, g, b) - min(r, g, b) < 22

    for x in range(w):
        for y in (0, h - 1):
            if is_white(x, y):
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_white(x, y):
                queue.append((x, y))

    while queue:
        x, y = queue.popleft()
        idx = y * w + x
        if visited[idx]:
            continue
        visited[idx] = 1
        r, g, b, a = pixels[x, y]
        pixels[x, y] = (r, g, b, 0)

        for nx, ny in ((x-1,y), (x+1,y), (x,y-1), (x,y+1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not visited[ni] and is_white(nx, ny):
                    queue.append((nx, ny))

    im.save(target)
    print(f"Tamam: {target} ({w}x{h})")
