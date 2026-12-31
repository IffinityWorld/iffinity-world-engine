import { getProviderConfig } from './config.js';

function localOllamaBase() {
  const base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
  if (!['localhost', '127.0.0.1', '::1'].includes(base.hostname)) {
    throw new Error('Yalnızca 127.0.0.1 üzerinde çalışan yerel Ollama kullanılabilir.');
  }
  return base;
}

export async function getLocalModelStatus() {
  const config = getProviderConfig();
  if (!config.local) return { available: false, provider: config.id, reason: 'Uzak sağlayıcı bağlantıları bu aşamada kapalı.' };
  try {
    const response = await fetch(new URL('/api/tags', localOllamaBase()), { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return { available: false, provider: 'ollama', reason: `Yerel Ollama yanıtı: ${response.status}` };
    const data = await response.json();
    const models = (data.models || []).map(model => String(model.name || '')).filter(name => name && !name.endsWith(':cloud'));
    const installed = models.some(name => name === config.model);
    return {
      available: installed,
      provider: 'ollama',
      model: config.model,
      installedModels: models,
      reason: installed ? 'Yerel model hazır.' : models.length ? `Model kurulu değil. Kurulu yerel modeller: ${models.join(', ')}` : 'Ollama çalışıyor ancak yerel model kurulu değil.'
    };
  } catch (error) {
    return { available: false, provider: 'ollama', model: config.model, installedModels: [], reason: `Yerel Ollama erişilemiyor: ${error.message}` };
  }
}

function normalizeUsage(provider, data) {
  if (provider === 'ollama') {
    return {
      inputTokens: data.prompt_eval_count ?? null,
      outputTokens: data.eval_count ?? null,
      totalTokens: (data.prompt_eval_count != null && data.eval_count != null)
        ? data.prompt_eval_count + data.eval_count : null,
      raw: { prompt_eval_count: data.prompt_eval_count, eval_count: data.eval_count }
    };
  }
  const u = provider === 'gemini' ? data.usageMetadata
    : provider === 'openai' ? data.usage
    : data.usage;

  if (!u) return null;

  if (provider === 'gemini') {
    return {
      inputTokens: u.promptTokenCount ?? null,
      outputTokens: u.candidatesTokenCount ?? null,
      totalTokens: u.totalTokenCount ?? null,
      raw: u
    };
  }

  if (provider === 'openai') {
    return {
      inputTokens: u.input_tokens ?? null,
      outputTokens: u.output_tokens ?? null,
      totalTokens: u.total_tokens ?? null,
      raw: u
    };
  }

  return {
    inputTokens: u.input_tokens ?? null,
    outputTokens: u.output_tokens ?? null,
    totalTokens: (u.input_tokens != null && u.output_tokens != null)
      ? u.input_tokens + u.output_tokens : null,
    raw: u
  };
}

export async function generateTextWithUsage(prompt) {
  const config = getProviderConfig();

  // Remote provider adapters remain in the catalog for a future, explicitly
  // approved phase. Story generation in this release is local Ollama only.
  if (!config.local) {
    throw new Error(`${config.name} bağlantısı kapalı. Bu aşamada yalnızca yerel Ollama kullanılabilir.`);
  }

  if (!config.local && !config.apiKey) {
    throw new Error(`${config.name} API anahtarı tanımlanmamış.`);
  }

  if (!config.model || config.model.endsWith('-model')) {
    throw new Error(`${config.name} için geçerli model adı tanımlanmamış.`);
  }
  if (config.id === 'ollama' && config.model.endsWith(':cloud')) {
    throw new Error('Yalnızca bilgisayarda kurulu yerel Ollama modellerine izin verilir.');
  }

  const localStatus = await getLocalModelStatus();
  if (!localStatus.available) throw new Error(localStatus.reason);

  let url;
  let headers = { 'Content-Type': 'application/json' };
  let body;

  if (config.id === 'ollama') {
    const base = localOllamaBase();
    url = new URL('/api/generate', base).toString();
    body = {
      model: config.model,
      prompt,
      stream: false,
      format: 'json',
      options: { num_ctx: 32768, num_predict: 16384 }
    };
  } else if (config.id === 'openai') {
    url = 'https://api.openai.com/v1/responses';
    headers.Authorization = `Bearer ${config.apiKey}`;
    body = {
      model: config.model,
      input: prompt
    };
  } else if (config.id === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`;
    headers['x-goog-api-key'] = config.apiKey;
    body = {
      contents: [{ parts: [{ text: prompt }] }]
    };
  } else if (config.id === 'claude') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = config.apiKey;
    headers['anthropic-version'] = '2026-10-21';
    body = {
      model: config.model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }]
    };
  } else {
    throw new Error('Desteklenmeyen sağlayıcı.');
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.id === 'ollama' ? 900000 : 120000)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || data.message || `API hatası: ${response.status}`);
  }

  let text = '';

  if (config.id === 'ollama') {
    text = data.response || '';
  } else if (config.id === 'openai') {
    text = data.output_text || '';
  } else if (config.id === 'gemini') {
    text = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || '')
      .join('') || '';
  } else if (config.id === 'claude') {
    text = data.content
      ?.filter(part => part.type === 'text')
      .map(part => part.text)
      .join('') || '';
  }

  if (!text) {
    throw new Error('Yapay zekâdan metin yanıtı alınamadı.');
  }

  return {
    text,
    usage: normalizeUsage(config.id, data)
  };
}

export async function generateText(prompt) {
  const result = await generateTextWithUsage(prompt);
  return result.text;
}
