# Studio local models

Studio generation is locked to the local Ollama endpoint at `127.0.0.1:11434`.
The one-click production flow can install the official Ollama Linux x64/ARM64
archive into ignored `app/data/ollama-runtime/`, start it on loopback with cloud
features disabled, and pull `llama3.2:3b` into `app/data/ollama-models/`. The
model is about 2.0 GB in the Ollama catalogue. Other platforms can use a local
Ollama installation; unsupported runtime installation is shown as a dependency
blocker. Cloud tags and non-loopback hosts are rejected by Studio.

For narration, Studio can install Piper 1.9.2 and the `en_US-hifi_tts_92-medium`
voice from its UI. Runtime and voice files stay under ignored `app/data/tts*`
folders. The runtime is GPL-3.0-or-later. Piper documents the Hi-Fi TTS Reader
92 dataset as CC BY 4.0, so Studio writes a local attribution note alongside the
voice files. Voice files are not included in this repository.

Piper's former `rhasspy/piper` repository is archived; development moved to
`OHF-Voice/piper1-gpl`. Review the voice model card when choosing a different
voice because voice data terms vary. Kokoro is another offline option with
Apache-2.0 weights, but its model and voice packs are separate downloads and
the smallest documented ONNX model is about 92 MB. The current Studio adapter
uses Piper because its CLI can create one WAV per screenplay line.

Before audio and video rendering, the automatic flow renders a scene contact
sheet and waits for review. Narration corrections invalidate that preview and
require a new one. After the scene review, Studio creates local Piper WAVs,
mixes them with the project score using FFmpeg, and renders a video preview.
The final video remains pending until the user explicitly approves it.
