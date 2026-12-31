import { getImageProviderConfig } from './image-config.js';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export async function generateImage(prompt, options = {}) {
  const config = getImageProviderConfig();

  if (!config.enabled) {
    throw new Error(config.reason);
  }

  if (!config.configured) {
    throw new Error(config.reason || 'Görsel sağlayıcı yapılandırılmamış.');
  }

  if (config.provider !== 'openai') {
    throw new Error(`Henüz desteklenmeyen görsel sağlayıcı: ${config.provider}`);
  }

  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error('Görsel üretim açıklaması boş olamaz.');
  }

  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: config.model,
      prompt: prompt.trim(),
      n: 1,
      size: options.size || '1536x1024',
      quality: options.quality || 'medium',
      output_format: 'png'
    }),
    signal: AbortSignal.timeout(180000)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || `Görsel API hatası: ${response.status}`);
  }

  const encoded = data.data?.[0]?.b64_json;

  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error('Sağlayıcı geçerli bir görsel döndürmedi.');
  }

  const image = Buffer.from(encoded, 'base64');

  if (!image.length || image.length > MAX_IMAGE_BYTES) {
    throw new Error('Görsel boyutu geçersiz veya izin verilen sınırı aşıyor.');
  }

  const isPng = image.subarray(0, 8).equals(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  );

  if (!isPng) {
    throw new Error('Sağlayıcı PNG biçiminde geçerli bir dosya döndürmedi.');
  }

  return {
    buffer: image,
    mimeType: 'image/png',
    model: config.model,
    revisedPrompt: data.data?.[0]?.revised_prompt || null
  };
}
