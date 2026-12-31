import { STORY_PROVIDERS } from './catalog.js';

const providers = {
  ollama: {
    name: 'Ollama (yerel)',
    modelEnv: 'OLLAMA_MODEL',
    defaultModel: STORY_PROVIDERS.ollama.model,
    local: true
  },
  openai: {
    name: 'OpenAI',
    keyEnv: 'OPENAI_API_KEY',
    modelEnv: 'OPENAI_MODEL',
    defaultModel: STORY_PROVIDERS.openai.model
  },
  gemini: {
    name: 'Google Gemini',
    keyEnv: 'GEMINI_API_KEY',
    modelEnv: 'GEMINI_MODEL',
    defaultModel: STORY_PROVIDERS.gemini.model
  },
  claude: {
    name: 'Anthropic Claude',
    keyEnv: 'ANTHROPIC_API_KEY',
    modelEnv: 'CLAUDE_MODEL',
    defaultModel: STORY_PROVIDERS.claude.model
  }
};

export function getProviderConfig() {
  const selected = process.env.AI_PROVIDER || 'ollama';
  const provider = providers[selected];

  if (!provider) {
    throw new Error(`Desteklenmeyen sağlayıcı: ${selected}`);
  }

  return {
    id: selected,
    name: provider.name,
    apiKey: provider.keyEnv ? process.env[provider.keyEnv] || '' : '',
    model: process.env[provider.modelEnv] || provider.defaultModel || '',
    local: Boolean(provider.local),
    configured: provider.local
      ? Boolean(process.env[provider.modelEnv])
      : Boolean(process.env[provider.keyEnv])
  };
}

export function listProviders() {
  return Object.entries(providers).map(([id, provider]) => ({
    id,
    name: provider.name,
    configured: provider.local
      ? Boolean(process.env[provider.modelEnv])
      : Boolean(process.env[provider.keyEnv]),
    modelConfigured: Boolean(process.env[provider.modelEnv] || provider.defaultModel),
    local: Boolean(provider.local)
  }));
}
