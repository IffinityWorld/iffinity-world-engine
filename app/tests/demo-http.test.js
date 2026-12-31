import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeValidStory, makePassingReview } from './fixtures/valid-story.js';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function localListenAvailable() {
  const server = createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    return true;
  } catch { return false; }
  finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
}

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForStudio(url, child) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error('Studio exited before startup.');
    try { if ((await fetch(`${url}/api/health`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Studio did not become ready.');
}

test('Studio uses local story generation only and never falls back to fixed demo content', {
  skip: !(await localListenAvailable()) ? 'Sandbox does not permit binding a local test server' : false
}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'ifverse-story-test-'));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(appDir, 'server.mjs')], {
    cwd: appDir,
    env: { ...process.env, PORT: String(port), STUDIO_DATA_DIR: dataDir, AI_PROVIDER: 'ollama', OLLAMA_MODEL: 'tiny-test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let serverError = '';
  child.stderr.on('data', chunk => { serverError += chunk; });
  t.after(async () => {
    const exited = new Promise(resolve => child.once('exit', resolve));
    if (child.exitCode === null) child.kill('SIGTERM');
    else return await rm(dataDir, { recursive: true, force: true });
    await exited;
    await rm(dataDir, { recursive: true, force: true });
  });

  try {
    await waitForStudio(url, child);
    const catalog = await fetch(`${url}/api/studio/settings`).then(response => response.json());
    assert.equal(catalog.mode, 'local-only');
    assert.equal(catalog.connectionsEnabled, false);

    const blockedRemote = await fetch(`${url}/api/studio/settings`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storyProvider: 'openai', apiKey: 'must-not-be-saved' })
    });
    assert.equal(blockedRemote.status, 403);
    assert.equal((await fetch(`${url}/api/providers/select`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'gemini' })
    })).status, 403);

    assert.equal((await fetch(`${url}/api/studio/setup`, { method: 'POST' })).status, 403);
    assert.equal((await fetch(`${url}/api/local-models/select`, { method: 'POST' })).status, 403);
    assert.equal((await fetch(`${url}/api/local-tts/install`, { method: 'POST' })).status, 403);

    const createdResponse = await fetch(`${url}/api/projects`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'What if the city never slept?' })
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    const id = created.job.id;
    assert.equal(created.job.demoMode, false);
    assert.equal(created.job.story.scenes.length, 0);

    assert.equal((await fetch(`${url}/api/projects/${id}/auto-produce`, { method: 'POST' })).status, 409);
    assert.equal((await fetch(`${url}/api/projects/${id}/preview`, { method: 'POST' })).status, 409);
    assert.equal((await fetch(`${url}/api/projects/${id}/approve-story`, { method: 'POST' })).status, 409);

    const startedResponse = await fetch(`${url}/api/projects/${id}/generate`, { method: 'POST' });
    assert.equal(startedResponse.status, 202);
    assert.equal((await startedResponse.json()).mode, 'local-model');

    let job;
    for (let attempt = 0; attempt < 50; attempt++) {
      job = await fetch(`${url}/api/projects/${id}`).then(response => response.json());
      if (job.status === 'failed' || job.status === 'story-ready') break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(job.status, 'failed', serverError || JSON.stringify(job));
    assert.match(job.error, /Yerel Ollama erişilemiyor/i);
    assert.equal(job.storyGeneratedAt, undefined);
    assert.equal(job.storyApproved, false);
    assert.equal(job.usageRecords[0].status, 'failed');
    assert.equal(job.usageRecords[0].actualCost, null);
    assert.equal((await fetch(`${url}/api/projects/${id}/preview`, { method: 'POST' })).status, 409);
  } catch (error) {
    error.message += `\nStudio stderr: ${serverError}`;
    throw error;
  }
});

test('Studio saves a generated story, runs quality review, and requires explicit story approval', {
  skip: !(await localListenAvailable()) ? 'Sandbox does not permit binding a local test server' : false
}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'ifverse-story-review-test-'));
  const studioPort = await freePort();
  let ollamaPort = await freePort();
  while (ollamaPort === studioPort) ollamaPort = await freePort();
  const topic = 'What if the city never slept?';
  const model = createHttpServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/tags') {
      res.end(JSON.stringify({ models: [{ name: 'tiny-test' }] }));
      return;
    }
    const prompt = JSON.parse(body).prompt || '';
    const output = prompt.includes('Act as a strict screenplay editor')
      ? makePassingReview()
      : makeValidStory(topic);
    res.end(JSON.stringify({ response: JSON.stringify(output), prompt_eval_count: 90, eval_count: 600 }));
  });
  await new Promise(resolve => model.listen(ollamaPort, '127.0.0.1', resolve));

  const studio = spawn(process.execPath, [path.join(appDir, 'server.mjs')], {
    cwd: appDir,
    env: { ...process.env, PORT: String(studioPort), STUDIO_DATA_DIR: dataDir, AI_PROVIDER: 'ollama', OLLAMA_MODEL: 'tiny-test', OLLAMA_BASE_URL: `http://127.0.0.1:${ollamaPort}` },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let serverError = '';
  studio.stderr.on('data', chunk => { serverError += chunk; });
  t.after(async () => {
    model.close();
    const exited = new Promise(resolve => studio.once('exit', resolve));
    if (studio.exitCode === null) studio.kill('SIGTERM');
    else return await rm(dataDir, { recursive: true, force: true });
    await exited;
    await rm(dataDir, { recursive: true, force: true });
  });

  const url = `http://127.0.0.1:${studioPort}`;
  await waitForStudio(url, studio);
  const created = await fetch(`${url}/api/projects`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic })
  }).then(response => response.json());
  const id = created.job.id;
  const started = await fetch(`${url}/api/projects/${id}/generate`, { method: 'POST' });
  assert.equal(started.status, 202);

  let job;
  for (let attempt = 0; attempt < 100; attempt++) {
    job = await fetch(`${url}/api/projects/${id}`).then(response => response.json());
    if (job.status === 'story-ready' || job.status === 'failed') break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(job.status, 'story-ready', job.error || serverError);
  assert.equal(job.demoMode, false);
  assert.equal(job.generationMode, 'local-model');
  assert.equal(job.qualityReport.passed, true);
  assert.equal(job.qualityReport.checks.length, 17);
  assert.equal(job.story.project.topic, topic);
  assert.equal(job.storyApproved, false);
  assert.equal((await fetch(`${url}/api/projects/${id}/preview`, { method: 'POST' })).status, 409);

  const edited = structuredClone(job.story);
  edited.story.ending += ' One final lamp remains lit above the water.';
  const save = await fetch(`${url}/api/projects/${id}/story`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ story: edited })
  });
  assert.equal(save.status, 200);
  assert.equal((await save.json()).qualityReport.passed, true);
  assert.equal((await fetch(`${url}/api/projects/${id}/approve-story`, { method: 'POST' })).status, 200);
  job = await fetch(`${url}/api/projects/${id}`).then(response => response.json());
  assert.equal(job.storyApproved, true);
  assert.equal(job.story.story.ending, edited.story.ending);
});
