#!/usr/bin/env bash
# Tek komutla video:  bash tools/uret.sh <ad> --elevenlabs
#                     bash tools/uret.sh <ad> <kokoro.onnx> <voices.bin>   (ucretsiz taslak ses)
set -euo pipefail
cd "$(dirname "$0")/.."
name="$1"; shift
python3 tools/voice_plan.py "stories/$name" "$@"
[ -d engine/node_modules ] || (cd engine && npm install)
python3 tools/render_long.py "$name"
