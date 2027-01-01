"""Yeni hikaye klasoru:  python tools/new_story.py <ad> plan.json"""
import json, pathlib, shutil, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
name, src = sys.argv[1], pathlib.Path(sys.argv[2])
dst = ROOT / 'stories' / name; dst.mkdir(parents=True, exist_ok=True)
json.load(open(src, encoding='utf-8'))
if src.resolve() != (dst / 'plan.json').resolve(): shutil.copy(src, dst / 'plan.json')
(dst / 'story.js').write_text((ROOT / 'stories/you-10x/story.js').read_text(encoding='utf-8').replace('you-10x', name), encoding='utf-8')
print('hazir:', dst)
