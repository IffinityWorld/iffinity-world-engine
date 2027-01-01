"""Hesabindaki ElevenLabs seslerini listeler (kredi harcamaz). python tools/eleven_voices.py"""
import json, os, pathlib, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
for env in (ROOT / '.env', ROOT / 'app/.env'):
    if env.exists():
        for row in env.read_text(encoding='utf-8').splitlines():
            k, eq, v = row.partition('=')
            if eq and k.strip() == 'ELEVENLABS_API_KEY': os.environ.setdefault('ELEVENLABS_API_KEY', v.strip().strip('"\''))
key = os.environ.get('ELEVENLABS_API_KEY') or sys.exit('.env icinde ELEVENLABS_API_KEY yok')
req = urllib.request.Request('https://api.elevenlabs.io/v1/voices', headers={'xi-api-key': key})
for v in json.load(urllib.request.urlopen(req, timeout=60))['voices']:
    lab = v.get('labels') or {}
    print(f"{v['voice_id']}  {v['name']:<28} {lab.get('gender', '')} {lab.get('age', '')} {lab.get('accent', '')}  {v.get('preview_url') or ''}")
