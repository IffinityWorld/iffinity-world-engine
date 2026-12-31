export const IMAGE_PROVIDERS = Object.freeze({
  openai: {
    label: 'OpenAI Images',
    keyName: 'OPENAI_API_KEY',
    modelEnv: 'OPENAI_IMAGE_MODEL',
    local: false
  },
  stability: {
    label: 'Stability AI',
    keyName: 'STABILITY_API_KEY',
    modelEnv: 'STABILITY_IMAGE_MODEL',
    local: false
  },
  fal: {
    label: 'fal.ai',
    keyName: 'FAL_API_KEY',
    modelEnv: 'FAL_IMAGE_MODEL',
    local: false
  }
});

export function getImageProviderConfig() {
  const selected = process.env.IMAGE_PROVIDER || '';
  const enabled = process.env.IMAGE_GENERATION_ENABLED === 'true';
  const provider = IMAGE_PROVIDERS[selected];

  if (!enabled) {
    return {
      enabled: false,
      configured: false,
      provider: selected || null,
      reason: 'Görsel üretimi henüz etkinleştirilmedi.'
    };
  }

  if (!provider) {
    return {
      enabled: true,
      configured: false,
      provider: selected || null,
      reason: 'Geçerli bir görsel sağlayıcı seçilmedi.'
    };
  }

  const apiKey = process.env[provider.keyName] || '';
  const model = process.env[provider.modelEnv] || '';

  return {
    enabled: true,
    configured: Boolean(apiKey && model),
    provider: selected,
    label: provider.label,
    apiKey,
    model,
    local: provider.local,
    reason: apiKey && model ? null : 'API anahtarı veya model ayarı eksik.'
  };
}
