// Model IDs were checked against provider documentation on 2026-12-25.
// Cloud provider adapters stay catalogued for a future, explicitly approved phase.
export const STORY_PROVIDERS = Object.freeze({
  claude: { label: 'Claude (Anthropic)', model: 'claude-sonnet-5-6', keyName: 'ANTHROPIC_API_KEY', local: false },
  openai: { label: 'OpenAI', model: 'gpt-6.3-astra', keyName: 'OPENAI_API_KEY', local: false },
  gemini: { label: 'Gemini', model: 'gemini-4-carbon', keyName: 'GEMINI_API_KEY', local: false },
  ollama: { label: 'Ollama (yerel)', model: 'qwen3.5:9b', keyName: null, local: true }
});

export const VOICE_PROVIDERS = Object.freeze({
  elevenlabs: { label: 'ElevenLabs', model: 'eleven_v4', keyName: 'ELEVENLABS_API_KEY', local: false },
  gemini: { label: 'Gemini TTS', model: 'gemini-3.8-flash-tts', keyName: 'GEMINI_API_KEY', local: false },
  piper: { label: 'Piper (yerel)', model: 'en_US-hifi_tts_92-medium', keyName: null, local: true }
});

export const VOICE_PROFILE = Object.freeze({
  id: 'young-adult-male-cinematic-en',
  language: 'en-US',
  presentation: 'young adult male',
  direction: 'Natural, warm, emotionally expressive, cinematic and professional English narration; conversational pacing, clear diction, varied but restrained prosody; avoid robotic or monotone delivery.',
  consistency: 'Reuse the selected provider voice identity for every narration line; do not clone or imitate a real person.'
});

export const PROVIDER_CONNECTIONS_ENABLED = false;

export function getCatalogStatus({ selectedStory = 'ollama', selectedVoice = 'piper', configuredKeys = {} } = {}) {
  return {
    mode: 'local-only',
    connectionsEnabled: PROVIDER_CONNECTIONS_ENABLED,
    story: Object.entries(STORY_PROVIDERS).map(([id, provider]) => ({
      id, label: provider.label, model: provider.model, local: provider.local,
      selected: selectedStory === id, keyConfigured: Boolean(provider.keyName && configuredKeys[provider.keyName])
    })),
    voice: Object.entries(VOICE_PROVIDERS).map(([id, provider]) => ({
      id, label: provider.label, model: provider.model, local: provider.local,
      selected: selectedVoice === id, keyConfigured: Boolean(provider.keyName && configuredKeys[provider.keyName])
    })),
    voiceProfile: VOICE_PROFILE
  };
}
