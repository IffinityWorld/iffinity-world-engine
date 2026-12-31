import assert from 'node:assert/strict';
import test from 'node:test';
import { generateTextWithUsage, getLocalModelStatus } from '../providers/generate.js';
import { getProviderConfig } from '../providers/config.js';

const keys = ['AI_PROVIDER', 'OLLAMA_MODEL', 'OLLAMA_BASE_URL', 'GEMINI_API_KEY'];
const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

test('default provider is local Ollama and hosted model tags are rejected', () => {
  delete process.env.AI_PROVIDER;
  delete process.env.OLLAMA_MODEL;
  assert.equal(getProviderConfig().id, 'ollama');
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'example:cloud';
  return assert.rejects(() => generateTextWithUsage('test'), /yalnızca bilgisayarda kurulu yerel Ollama/i);
});

test('Ollama requests stay on loopback and propagate local token counts', async () => {
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'tiny-test';
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    if (String(url).endsWith('/api/tags')) {
      return { ok: true, status: 200, json: async () => ({ models: [{ name: 'tiny-test' }] }) };
    }
    return { ok: true, status: 200, json: async () => ({ response: '{"ok":true}', prompt_eval_count: 21, eval_count: 9 }) };
  };
  const result = await generateTextWithUsage('write JSON');
  assert.equal(requests[0].url, 'http://127.0.0.1:11434/api/tags');
  assert.equal(requests[1].url, 'http://127.0.0.1:11434/api/generate');
  const requestBody = JSON.parse(requests[1].options.body);
  assert.equal(requestBody.stream, false);
  assert.equal(requestBody.format, 'json');
  assert.equal(result.text, '{"ok":true}');
  assert.equal(result.usage.totalTokens, 30);
});

test('remote Ollama endpoints are blocked before fetch', async () => {
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'tiny-test';
  process.env.OLLAMA_BASE_URL = 'https://ollama.com';
  let fetched = false;
  globalThis.fetch = async () => { fetched = true; throw new Error('must not fetch'); };
  await assert.rejects(() => generateTextWithUsage('test'), /yalnızca 127\.0\.0\.1/i);
  assert.equal(fetched, false);
});

test('hosted providers are blocked before any network request', async () => {
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-key';
  let fetched = false;
  globalThis.fetch = async () => { fetched = true; throw new Error('must not fetch'); };
  await assert.rejects(() => generateTextWithUsage('test'), /yalnızca yerel Ollama kullanılabilir/i);
  assert.equal(fetched, false);
});

test('missing local model is reported without sending a generation request', async () => {
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'not-installed';
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    return { ok: true, status: 200, json: async () => ({ models: [{ name: 'tiny-test' }] }) };
  };
  const status = await getLocalModelStatus();
  assert.equal(status.available, false);
  assert.match(status.reason, /kurulu yerel modeller/i);
  await assert.rejects(() => generateTextWithUsage('test'), /kurulu yerel modeller/i);
  assert.deepEqual(urls, ['http://127.0.0.1:11434/api/tags', 'http://127.0.0.1:11434/api/tags']);
});

test.after(() => {
  globalThis.fetch = originalFetch;
  for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});
