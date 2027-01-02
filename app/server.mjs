import { matchBackgroundsToScenes } from './core/background-matcher.js';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, readdir, stat, rm, rename, chmod } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getProviderConfig } from './providers/config.js';
import { getLocalModelStatus } from './providers/generate.js';
import { createStoryPlan } from './core/story-plan.js';
import { validateStory } from './core/validate-story.js';
import { generateStoryWithUsage, reviewStoryQuality, reviewImportedStoryQuality } from './providers/generate-story.js';
import { addRevision, updateRevision, approveVideo } from './core/revision-manager.js';
import { getBackground, getBackgroundLibrary } from '../engine/src/background-service.js';
import { startUsageRecord, finishUsageRecord, failUsageRecord } from './core/usage-tracker.js';
import { validateCharacterManifest } from './core/validate-character-manifest.js';
import { importCharacterLayers } from '../engine/src/character-layer-import.js';
import { getVoiceLines, previewTimes, studioPaths, voiceManifest } from './core/preview-pipeline.js';
import { getPiperConfig, piperBatchCommand, piperCommand } from './core/local-tts.js';
import { DEFAULT_LOCAL_MODEL, isLocalModelInstalled, parsePullRecord, validateArchiveListing } from './core/local-runtime.js';
import { STORY_PROVIDERS, VOICE_PROVIDERS, VOICE_PROFILE, PROVIDER_CONNECTIONS_ENABLED, getCatalogStatus } from './providers/catalog.js';

import { handleYayin } from './youtube/routes.js';

const PORT = Number(process.env.PORT || 3000);
const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(APP_DIR, 'public');

const jobs = new Map();
const DATA_DIR = process.env.STUDIO_DATA_DIR || path.join(APP_DIR, 'data');
const JOBS_FILE = path.join(DATA_DIR, 'projects.json');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const ENGINE_DIR = path.join(REPO_ROOT, 'engine');
const LOCAL_OLLAMA_URL = 'http://127.0.0.1:11434';
const localSetup = { status: 'idle', stage: 'idle', progress: null, message: '', error: null };
let bundledOllamaProcess = null;
let localSetupTask = null;
// The UI and server stay in technical-demo mode until real-provider activation is
// implemented and explicitly enabled in a later change. Secrets are RAM-only.
let selectedStoryProvider = 'ollama';
let selectedVoiceProvider = 'piper';
const configuredRuntimeKeys = Object.create(null);
const selectedModels = Object.fromEntries(Object.entries(STORY_PROVIDERS).map(([id, provider]) => [id, provider.model]));
const selectedVoiceModels = Object.fromEntries(Object.entries(VOICE_PROVIDERS).map(([id, provider]) => [id, provider.model]));
process.env.AI_PROVIDER = selectedStoryProvider;

async function createDemoPreview(job) {
  const version = (job.previewCounter || 0) + 1;
  job.previewCounter = version;
  const root = path.join(DATA_DIR, 'demo-media', job.id);
  await mkdir(root, { recursive: true });
  const preview = {
    version, status: 'review', demo: true,
    type: 'animated-scene-preview',
    file: `/studio/animated-preview.html?project=${encodeURIComponent(job.id)}&version=${version}`,
    sceneCount: job.story.scenes.length, createdAt: new Date().toISOString()
  };
  job.previews = [...(job.previews || []), preview];
  job.autoPreviewVersion = version;
  job.autoStage = 'scene-review';
  job.status = 'story-ready';
  job.autoMessage = 'Oynatılabilir animasyon önizlemesini inceleyin. Referanslar sahne kartına basılmaz; rig ve sahne çizimi için kullanılır.';
  await saveJobs();
  return preview;
}

async function runStoryGeneration(job) {
  const provider = getProviderConfig();
  const usageRecord = startUsageRecord(job, 'story-generation', provider.id, provider.model);
  try {
    job.demoMode = false;
    job.generationMode = 'local-model';
    job.status = 'generating';
    job.autoStage = 'story';
    job.autoMessage = 'Yerel Ollama modeli özgün İngilizce hikâyeyi yazıyor ve kalite kontrollerinden geçiriyor.';
    job.error = null;
    await saveJobs();
    const generated = await generateStoryWithUsage(job.topic);
    job.story = generated.story;
    job.qualityReport = generated.qualityReport;
    job.generationAttempts = generated.attempts;
    job.storyApproved = false;
    job.review = { status: 'pending', approved: false, notes: [] };
    job.storyGeneratedAt = new Date().toISOString();
    finishUsageRecord(usageRecord, {
      usage: generated.usage,
      note: `Yerel Ollama üretimi (${provider.model}); ücretli API çağrısı yapılmadı. ${generated.attempts} deneme.`
    });
    job.status = 'story-ready';
    job.autoStage = 'story-review';
    job.autoMessage = 'Hikâye kalite kontrollerinden geçti. Düzenleyin ve açıkça onaylayın; onay öncesi sahne üretimi kapalıdır.';
    await saveJobs();
  } catch (error) {
    failUsageRecord(usageRecord, error);
    job.status = 'failed';
    job.storyApproved = false;
    job.error = error.message || 'Yerel hikâye üretimi başarısız.';
    job.qualityReport = error.qualityReport || null;
    if (error.storyDraft) {
      job.story = error.storyDraft;
      job.storyGeneratedAt = new Date().toISOString();
      job.autoStage = 'story-review';
      job.autoMessage = 'Taslak kalite kontrolünden geçmedi. JSON senaryoyu düzenleyip kalite kontrollerinden yeniden geçirin.';
    }
    job.failedAt = new Date().toISOString();
    await saveJobs();
  }
}

async function continueDemoProject(job) {
  job.status = 'story-ready';
  job.autoStage = 'voice';
  job.autoMessage = 'Sahne animasyonu hazır. Gerçek İngilizce ses için Piper gerekir; demo sentetik test tonu üretmez.';
  job.voiceTracks = {};
  job.voiceDemo = { profile: VOICE_PROFILE.id, provider: selectedVoiceProvider, synthetic: false, note: 'No speech file exists until local Piper successfully generates it.' };
  job.audioMix = null;
  await saveJobs();
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env || process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', code => code === 0
      ? resolve({ stdout, stderr })
      : reject(new Error(`${path.basename(command)} başarısız oldu (${code}): ${stderr.slice(-1600)}`)));
    let timeout;
    if (options.timeoutMs) {
      timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`${path.basename(command)} zaman sınırını aştı.`));
      }, options.timeoutMs);
      child.once('close', () => clearTimeout(timeout));
    }
    if (options.input != null) child.stdin.end(options.input);
    else child.stdin.end();
  });
}

async function prepareStudioStory(job) {
  const paths = studioPaths(REPO_ROOT, job.id);
  await mkdir(paths.root, { recursive: true });
  await mkdir(paths.audio, { recursive: true });
  await mkdir(paths.voiceLines, { recursive: true });
  await mkdir(paths.imageDrafts, { recursive: true });
  await mkdir(paths.out, { recursive: true });
  const existing = await readFile(paths.story, 'utf8').then(JSON.parse).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existing && existing.project?.topic !== job.topic) {
    throw new Error('Bu önizleme klasörü başka bir projeye ait; dosyalar korunmak için değiştirilmedi.');
  }
  const exportedStory = structuredClone(job.story);
  const assignments = await matchBackgroundsToScenes(exportedStory.scenes || []);
  for (let i = 0; i < (exportedStory.scenes || []).length; i++) {
    const scene = exportedStory.scenes[i];
    scene.backgroundAssignment = assignments[i];
    const description = [
      scene.location, scene.description, scene.visual?.prompt,
      scene.visual?.background, scene.title
    ].filter(Boolean).join(' ').toLowerCase();
    const current = scene.environment || {};
    let setting = current.setting;
    if (!setting) {
      setting = /rooftop|roof|terrace/.test(description) ? 'rooftop'
        : /interior|inside|room|house|office|hall/.test(description) ? 'interior'
        : /street|city|urban|road|intersection|downtown|bus/.test(description) ? 'street'
        : 'street';
    }
    scene.environment = { ...current, setting };
  }
  exportedStory.voiceLines = getVoiceLines(job.story).map(line => ({
    id: line.id, start: line.start, end: line.end || line.start + 1,
    text: line.text, speaker: line.speaker || 'narrator', sceneId: line.sceneId || job.story.scenes?.[0]?.id
  }));
  const temporary = `${paths.story}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(exportedStory, null, 2) + '\n', { flag: 'wx' });
  const { rename } = await import('node:fs/promises');
  await rename(temporary, paths.story);
  await writeFile(path.join(paths.voice, 'satirlar.json'), JSON.stringify(voiceManifest(job.story), null, 2) + '\n');
  job.engineStoryId = paths.id;
  return paths;
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(REPO_ROOT, 'chrome/linux-159.0.8154.112/chrome-linux64/chrome'),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
  ].filter(Boolean);
  return candidates.find(candidate => existsSync(candidate));
}

async function localOllamaModels() {
  const base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
  if (!['localhost', '127.0.0.1', '::1'].includes(base.hostname)) {
    throw new Error('Studio yalnızca yerel Ollama bağlantısına izin verir.');
  }
  const response = await fetch(new URL('/api/tags', base), { signal: AbortSignal.timeout(1800) });
  if (!response.ok) throw new Error(`Yerel Ollama yanıtı: ${response.status}`);
  const data = await response.json();
  return (data.models || []).filter(model => !String(model.name).endsWith(':cloud'));
}

function executableOnPath(name) {
  const suffixes = process.platform === 'win32' ? ['', '.exe', '.cmd'] : [''];
  for (const folder of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    for (const suffix of suffixes) {
      const candidate = path.join(folder, name + suffix);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function localDependencyStatus() {
  const piper = getPiperConfig({ appDir: APP_DIR });
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const numpy = spawnSync(python, ['-c', 'import numpy'], { stdio: 'ignore', timeout: 5000 }).status === 0;
  const chrome = chromePath();
  return {
    platform: `${process.platform}-${process.arch}`,
    ollama: { ready: false, installableHere: process.platform === 'linux' && ['x64', 'arm64'].includes(process.arch), detail: 'Yerel sunucu denetleniyor.' },
    model: { ready: false, name: process.env.OLLAMA_MODEL || DEFAULT_LOCAL_MODEL, detail: 'Model denetleniyor.' },
    piper: { ready: piper.available, detail: piper.available ? `Hazır: ${piper.modelName}` : 'Piper runtime veya İngilizce ses modeli eksik.' },
    ffmpeg: { ready: Boolean(executableOnPath('ffmpeg')), detail: executableOnPath('ffmpeg') || 'PATH içinde ffmpeg bulunamadı.' },
    chrome: { ready: Boolean(chrome), detail: chrome || 'Google Chrome/Chromium bulunamadı.' },
    pythonNumpy: { ready: numpy, detail: numpy ? `${python} + numpy hazır.` : `${python} içinde numpy eksik.` }
  };
}

async function downloadAndInstallBundledOllama() {
  if (process.platform !== 'linux' || !['x64', 'arm64'].includes(process.arch)) {
    throw new Error('Studio içi Ollama kurulumu şu anda Linux x64/ARM64 için hazır; bu sistemde Ollama kurulumu desteklenmiyor.');
  }
  const runtimeDir = path.join(DATA_DIR, 'ollama-runtime');
  const binary = path.join(runtimeDir, 'bin', 'ollama');
  if (existsSync(binary)) return binary;

  await mkdir(runtimeDir, { recursive: true });
  const archive = path.join(DATA_DIR, `ollama-linux-amd64-${randomUUID()}.tar.zst`);
  try {
    localSetup.stage = 'ollama-download';
    localSetup.message = 'Resmî Ollama Linux x64 paketini indiriyor…';
    const packageName = process.arch === 'arm64' ? 'ollama-linux-arm64.tar.zst' : 'ollama-linux-amd64.tar.zst';
    const response = await fetch(`https://ollama.com/download/${packageName}`, { signal: AbortSignal.timeout(900000) });
    if (!response.ok || !response.body) throw new Error(`Ollama indirme yanıtı: ${response.status}`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(archive, { flags: 'wx' }));

    localSetup.stage = 'ollama-extract';
    localSetup.message = 'Ollama dosyaları Studio veri klasörüne açılıyor…';
    const listing = await runProcess('tar', ['--zstd', '-tf', archive], { cwd: APP_DIR, timeoutMs: 120000 });
    validateArchiveListing(listing.stdout);
    await runProcess('tar', ['--zstd', '-xf', archive, '-C', runtimeDir], { cwd: APP_DIR, timeoutMs: 600000 });
    if (!existsSync(binary)) throw new Error('Ollama paketi açıldı ancak çalıştırıcı bulunamadı.');
    await chmod(binary, 0o755);
    return binary;
  } finally {
    await rm(archive, { force: true });
  }
}

async function startBundledOllama(binary) {
  const base = new URL(process.env.OLLAMA_BASE_URL || LOCAL_OLLAMA_URL);
  if (!['localhost', '127.0.0.1', '::1'].includes(base.hostname)) throw new Error('Ollama yalnızca loopback üzerinde başlatılabilir.');
  process.env.OLLAMA_BASE_URL = base.origin;
  try { await localOllamaModels(); return; } catch {}

  const env = {
    ...process.env,
    OLLAMA_HOST: `${base.hostname.includes(':') ? `[${base.hostname}]` : base.hostname}:${base.port || '11434'}`,
    OLLAMA_MODELS: path.join(DATA_DIR, 'ollama-models'),
    OLLAMA_NO_CLOUD: '1'
  };
  await mkdir(env.OLLAMA_MODELS, { recursive: true });
  bundledOllamaProcess = spawn(binary, ['serve'], { cwd: APP_DIR, env, stdio: 'ignore' });
  bundledOllamaProcess.unref();
  bundledOllamaProcess.once('exit', code => {
    if (localSetup.status === 'running' && code !== 0) {
      localSetup.status = 'error';
      localSetup.error = `Yerel Ollama beklenmedik biçimde kapandı (${code}).`;
    }
  });

  for (let attempt = 0; attempt < 40; attempt++) {
    try { await localOllamaModels(); return; }
    catch { await new Promise(resolve => setTimeout(resolve, 500)); }
  }
  throw new Error('Yerel Ollama 20 saniye içinde başlamadı.');
}

async function pullLocalModel(model = DEFAULT_LOCAL_MODEL) {
  if (model.endsWith(':cloud')) throw new Error('Bulut model indirmek engellendi.');
  localSetup.stage = 'model-download';
  localSetup.progress = null;
  localSetup.message = `${model} yerel modele indiriliyor (Ollama kataloğunda yaklaşık 2.0 GB)…`;
  const response = await fetch(new URL('/api/pull', process.env.OLLAMA_BASE_URL || LOCAL_OLLAMA_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: model, stream: true }),
    signal: AbortSignal.timeout(3600000)
  });
  if (!response.ok || !response.body) throw new Error(`Yerel model indirme yanıtı: ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let complete = false;
  while (true) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value || new Uint8Array(), { stream: !done });
    const records = pending.split('\n');
    pending = records.pop() || '';
    for (const record of records) {
      if (!record.trim()) continue;
      const item = parsePullRecord(record);
      localSetup.message = item.status || localSetup.message;
      if (item.progress !== null) localSetup.progress = item.progress;
      if (item.complete) complete = true;
    }
    if (done) break;
  }
  if (!complete) throw new Error('Ollama model akışında tamamlandı yanıtı gelmedi.');
  process.env.OLLAMA_MODEL = model;
}

async function setupLocalDependencies() {
  if (localSetupTask) return localSetupTask;
  localSetupTask = setupLocalDependenciesWork();
  try { return await localSetupTask; }
  finally { localSetupTask = null; }
}

async function setupLocalDependenciesWork() {
  localSetup.status = 'running';
  localSetup.stage = 'ollama-check';
  localSetup.error = null;
  localSetup.progress = null;
  try {
    let models = [];
    let serverReachable = false;
    try { models = await localOllamaModels(); serverReachable = true; } catch {}
    if (!serverReachable) {
      const bundled = path.join(DATA_DIR, 'ollama-runtime', 'bin', 'ollama');
      const binary = existsSync(bundled) ? bundled : executableOnPath('ollama') || await downloadAndInstallBundledOllama();
      localSetup.stage = 'ollama-start';
      localSetup.message = 'Yerel Ollama başlatılıyor (yalnızca 127.0.0.1)…';
      await startBundledOllama(binary);
      models = await localOllamaModels();
    }
    if (!isLocalModelInstalled(models)) {
      await pullLocalModel(DEFAULT_LOCAL_MODEL);
    } else process.env.OLLAMA_MODEL = DEFAULT_LOCAL_MODEL;

    await installLocalPiper();
    const dependencies = localDependencyStatus();
    const modelsNow = await localOllamaModels();
    dependencies.ollama = { ready: true, installableHere: true, detail: 'Loopback yerel sunucu çalışıyor.' };
    dependencies.model = {
      ready: isLocalModelInstalled(modelsNow),
      name: DEFAULT_LOCAL_MODEL,
      detail: `Kurulu: ${DEFAULT_LOCAL_MODEL}`
    };
    const missing = Object.entries(dependencies).filter(([key, value]) => key !== 'platform' && !value.ready);
    if (missing.length) throw new Error(`Eksik yerel bağımlılıklar: ${missing.map(([key, value]) => `${key}: ${value.detail}`).join('; ')}`);
    localSetup.status = 'ready';
    localSetup.stage = 'ready';
    localSetup.progress = 100;
    localSetup.message = 'Ollama, İngilizce model, Piper, FFmpeg ve Chrome hazır.';
  } catch (error) {
    localSetup.status = 'error';
    localSetup.stage = 'error';
    localSetup.error = error.message || 'Yerel kurulum başarısız.';
    localSetup.message = localSetup.error;
  }
}

async function createScenePreview(job) {
  const chrome = chromePath();
  if (!chrome) throw new Error('Eksik bağımlılık: yerel Chrome/Chromium. Render başlamadı.');
  const version = (job.previewCounter || 0) + 1;
  job.previewCounter = version;
  const paths = await prepareStudioStory(job);
  const times = previewTimes(job.story);
  await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id,
    `--stills=${times.join(',')}`, '--scale=0.5', `--name=preview-v${version}.jpg`], {
    cwd: ENGINE_DIR, env: { ...process.env, CHROME_PATH: chrome }
  });
  const preview = {
    version,
    status: 'review',
    file: `/api/projects/${job.id}/previews/${version}/stills`,
    sceneCount: job.story.scenes.length,
    createdAt: new Date().toISOString()
  };
  job.previews = [...(job.previews || []), preview];
  job.status = 'story-ready';
  job.error = null;
  return preview;
}

async function synthesizeJobVoice(job) {
  const config = await installLocalPiper();
  const lines = getVoiceLines(job.story);
  if (!lines.length) throw new Error('Hikâyede seslendirilecek satır yok.');
  const paths = studioPaths(REPO_ROOT, job.id);
  await mkdir(paths.voiceLines, { recursive: true });
  if (config.mode === 'python') {
    const staging = path.join(paths.voiceLines, `.piper-${randomUUID()}`);
    const outputDir = path.join(staging, 'wav');
    await mkdir(outputDir, { recursive: true });
    try {
      const inputPath = path.join(staging, 'lines.txt');
      await writeFile(inputPath, lines.map(line => line.text.replace(/[\r\n]+/g, ' ')).join('\n') + '\n', { flag: 'wx' });
      const command = piperBatchCommand(config, inputPath, outputDir);
      await runProcess(command.command, command.args, { cwd: APP_DIR, timeoutMs: 1800000 });
      const generated = (await readdir(outputDir)).filter(file => file.toLowerCase().endsWith('.wav'))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (generated.length !== lines.length) throw new Error(`Piper ${lines.length} satır beklerken ${generated.length} WAV üretti.`);
      for (let index = 0; index < lines.length; index++) {
        const output = path.join(paths.voiceLines, `${lines[index].id}.wav`);
        const temporary = `${output}.${randomUUID()}.tmp.wav`;
        await rename(path.join(outputDir, generated[index]), temporary);
        await rename(temporary, output);
      }
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  } else {
    for (const line of lines) {
      const output = path.join(paths.voiceLines, `${line.id}.wav`);
      const temporary = `${output}.${randomUUID()}.tmp.wav`;
      const command = piperCommand(config, temporary, line.text);
      await runProcess(command.command, command.args, { cwd: APP_DIR, input: command.input, timeoutMs: 300000 });
      await rename(temporary, output);
    }
  }
  job.voiceTracks = Object.fromEntries(lines.map(line => [line.id, true]));
  job.audioMix = null;
}

async function mixAndRenderVideoPreview(job) {
  const chrome = chromePath();
  if (!chrome) throw new Error('Eksik bağımlılık: yerel Chrome/Chromium.');
  const paths = await prepareStudioStory(job);
  await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id, '--cues'], {
    cwd: ENGINE_DIR, env: { ...process.env, CHROME_PATH: chrome }
  });
  await runProcess(process.env.PYTHON || 'python3', [path.join(ENGINE_DIR, 'audio/mix.py'), paths.root], { cwd: ENGINE_DIR });
  job.audioMix = { ready: true, createdAt: new Date().toISOString() };
  const version = (job.videoCounter || 0) + 1;
  job.videoCounter = version;
  const name = `film-v${version}`;
  await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id, `--name=${name}`], {
    cwd: ENGINE_DIR, env: { ...process.env, CHROME_PATH: chrome }
  });
  const video = { version, status: 'preview', file: `/api/projects/${job.id}/videos/${version}`, createdAt: new Date().toISOString() };
  job.videoVersions = [...(job.videoVersions || []), video];
  return video;
}

async function runAutomaticProject(job) {
  try {
    localSetup.stage = 'dependencies';
    await setupLocalDependencies();
    if (localSetup.status !== 'ready') throw new Error(localSetup.error || 'Yerel bağımlılıklar hazır değil.');
    await runStoryGeneration(job);
    if (job.status !== 'story-ready') throw new Error(job.error || 'Yerel hikâye üretilemedi.');
    job.status = 'previewing';
    await saveJobs();
    const preview = await createScenePreview(job);
    job.autoStage = 'scene-review';
    job.autoMessage = 'Sahne önizlemesini kontrol edin. İsterseniz anlatımı düzeltip yeni önizleme oluşturun; devam etmeden video render edilmez.';
    job.autoPreviewVersion = preview.version;
    await saveJobs();
    await continueAutomaticProject(job);
  } catch (error) {
    job.status = 'failed';
    job.error = error.message || 'Otomatik Studio akışı başarısız.';
    job.failedAt = new Date().toISOString();
    await saveJobs();
  }
}

async function continueAutomaticProject(job) {
  try {
    if (!job.previews?.some(preview => preview.status === 'review')) {
      throw new Error('Güncel sahne önizlemesi gerekli. Metni düzelttiyseniz yeni önizleme oluşturun.');
    }
    job.status = 'synthesizing';
    job.autoStage = 'voice';
    job.autoMessage = 'Piper İngilizce seslendirme üretiyor…';
    await saveJobs();
    await synthesizeJobVoice(job);
    job.status = 'mixing';
    job.autoStage = 'mix';
    job.autoMessage = 'Ses ve film müziği yerel olarak miks ediliyor…';
    await saveJobs();
    job.status = 'rendering';
    job.autoStage = 'video-preview';
    job.autoMessage = 'FFmpeg video önizlemesini hazırlıyor…';
    await saveJobs();
    const video = await mixAndRenderVideoPreview(job);
    job.status = 'story-ready';
    job.autoStage = 'video-review';
    job.autoMessage = `Video önizlemesi v${video.version} hazır. Nihai kabul için ayrıca sizin onayınız gerekir.`;
    job.error = null;
    await saveJobs();
  } catch (error) {
    job.status = 'failed';
    job.error = error.message || 'Otomatik render akışı başarısız.';
    job.failedAt = new Date().toISOString();
    await saveJobs();
  }
}

async function installLocalPiper() {
  const current = getPiperConfig({ appDir: APP_DIR });
  if (current.available) {
    if (current.mode === 'python') process.env.PYTHON = current.python;
    return current;
  }
  const runtimeDir = path.join(DATA_DIR, 'tts-runtime');
  const ttsDir = path.join(DATA_DIR, 'tts');
  const python = process.platform === 'win32'
    ? path.join(runtimeDir, 'Scripts', 'python.exe')
    : path.join(runtimeDir, 'bin', 'python');
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(ttsDir, { recursive: true });
  if (!existsSync(python)) {
    await runProcess(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), ['-m', 'venv', runtimeDir], { cwd: APP_DIR, timeoutMs: 120000 });
  }
  localSetup.stage = 'piper-install';
  localSetup.message = 'Ücretsiz Piper runtime kuruluyor…';
  await runProcess(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-input', 'piper-tts==1.9.2', 'numpy'], { cwd: APP_DIR, timeoutMs: 900000 });
  localSetup.stage = 'piper-model';
  localSetup.message = 'İngilizce Piper ses modeli indiriliyor…';
  await runProcess(python, ['-m', 'piper_tts.download_voices', '--data-dir', ttsDir, 'en_US-hifi_tts_92-medium'], { cwd: APP_DIR, timeoutMs: 900000 });
  process.env.PIPER_PYTHON = python;
  process.env.PIPER_MODEL = path.join(ttsDir, 'en_US-hifi_tts_92-medium.onnx');
  process.env.PYTHON = python;
  const config = getPiperConfig({ appDir: APP_DIR });
  if (!config.available) throw new Error('Piper kuruldu ancak İngilizce ses modeli doğrulanamadı.');
  await writeFile(path.join(ttsDir, 'VOICE_ATTRIBUTION.md'),
    '# Piper voice attribution\n\nVoice: en_US-hifi_tts_92-medium.\nPiper runtime: GPL-3.0-or-later.\nVoice dataset base: Hi-Fi TTS, Reader 92, CC BY 4.0.\nLicensing notes: https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md\n');
  return config;
}

async function loadJobs() {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const saved = JSON.parse(await readFile(JOBS_FILE, 'utf8'));
    for (const job of saved) jobs.set(job.id, job);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function saveJobs() {
  await mkdir(DATA_DIR, { recursive: true });
  const tempFile = `${JOBS_FILE}.tmp`;
  await writeFile(tempFile, JSON.stringify([...jobs.values()], null, 2));
  const { rename } = await import('node:fs/promises');
  await rename(tempFile, JOBS_FILE);
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 5_000_000) throw new Error('İstek çok büyük.');
  }
  return JSON.parse(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  if (await handleYayin(req, res, pathname)) return;
  const draftListMatch = pathname.match(/^\/api\/projects\/([^/]+)\/image-drafts$/);
  if (req.method === 'GET' && draftListMatch) {
    try {
      const job = jobs.get(draftListMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const paths = studioPaths(REPO_ROOT, job.id);
      await mkdir(paths.imageDrafts, { recursive: true });
      const entries = await readdir(paths.imageDrafts, { withFileTypes: true });
      const drafts = [];

      for (const entry of entries) {
        if (!entry.isFile() || !/^[a-zA-Z0-9_-]{1,100}\.(png|jpe?g|webp)$/i.test(entry.name)) continue;
        const info = await stat(path.join(paths.imageDrafts, entry.name));
        drafts.push({
          filename: entry.name,
          type: /^character[-_]/i.test(entry.name) ? 'character'
            : /^scene[-_]/i.test(entry.name) ? 'scene' : 'other',
          size: info.size,
          updatedAt: info.mtime.toISOString(),
          url: `/api/projects/${encodeURIComponent(job.id)}/image-drafts/${encodeURIComponent(entry.name)}`
        });
      }

      drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return send(res, 200, { projectId: job.id, drafts });
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  }

  const draftImageMatch = pathname.match(/^\/api\/projects\/([^/]+)\/image-drafts\/([^/]+)$/);
  if (req.method === 'GET' && draftImageMatch) {
    try {
      const job = jobs.get(draftImageMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const filename = decodeURIComponent(draftImageMatch[2]);
      if (!/^[a-zA-Z0-9_-]{1,100}\.(png|jpe?g|webp)$/i.test(filename)) {
        return send(res, 400, { error: 'Geçersiz taslak görsel adı.' });
      }

      const paths = studioPaths(REPO_ROOT, job.id);
      const imagePath = path.resolve(paths.imageDrafts, filename);
      if (!imagePath.startsWith(path.resolve(paths.imageDrafts) + path.sep)) {
        return send(res, 400, { error: 'Geçersiz taslak görsel yolu.' });
      }

      const image = await readFile(imagePath);
      const extension = filename.split('.').pop().toLowerCase();
      const contentType = extension === 'png' ? 'image/png'
        : extension === 'webp' ? 'image/webp' : 'image/jpeg';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(image);
    } catch (error) {
      return send(res, 404, { error: 'Taslak görsel bulunamadı.' });
    }
  }


  if (req.method === 'PUT' && draftImageMatch) {
    try {
      const job = jobs.get(draftImageMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const filename = decodeURIComponent(draftImageMatch[2]);
      if (!/^[a-zA-Z0-9_-]{1,100}\\.png$/i.test(filename)) {
        return send(res, 400, { error: 'Taslak adı PNG formatında olmalı.' });
      }

      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 12_000_000) return send(res, 413, { error: 'Görsel 12 MB sınırını aşıyor.' });
        chunks.push(chunk);
      }

      const image = Buffer.concat(chunks);
      const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      if (image.length < 8 || !image.subarray(0, 8).equals(signature)) {
        return send(res, 400, { error: 'Yalnızca geçerli PNG görselleri kaydedilebilir.' });
      }

      const paths = studioPaths(REPO_ROOT, job.id);
      await mkdir(paths.imageDrafts, { recursive: true });
      await writeFile(path.join(paths.imageDrafts, filename), image);
      return send(res, 200, { message: 'Taslak görsel kaydedildi.', filename });
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  }

  if (req.method === 'GET' && pathname === '/api/characters') {
    try {
      const manifestDir = path.resolve(APP_DIR, '../characters/manifests');
      const libraryDir = path.resolve(APP_DIR, '../characters/library');
      const referencesDir = path.resolve(APP_DIR, '../characters/references');
      const files = (await readdir(manifestDir)).filter(name => name.endsWith('.json') && name !== 'character-template.json').sort();
      const characters = [];

      for (const file of files) {
        try {
          const manifest = JSON.parse(await readFile(path.join(manifestDir, file), 'utf8'));
          const validation = validateCharacterManifest(manifest);
          const characterPath = path.resolve(libraryDir, manifest.id);
          const insideLibrary = characterPath.startsWith(libraryDir + path.sep);
          let libraryExists = false;

          if (insideLibrary) {
            try {
              libraryExists = (await stat(characterPath)).isDirectory();
            } catch {}
          }

          characters.push({
            id: manifest.id,
            name: manifest.name,
            version: manifest.version,
            status: manifest.status,
            valid: validation.valid,
            errors: validation.errors || [],
            libraryExists,
            references: await Promise.all((manifest.references || []).map(async ref => {
              const allowedViews = new Set(['front', 'side', 'back']);
              const referencePath = allowedViews.has(ref.view)
                ? path.resolve(referencesDir, manifest.id, ref.view, 'reference.jpg')
                : null;
              const libraryImagePath = allowedViews.has(ref.view)
                ? path.resolve(libraryDir, manifest.id, `${ref.view}.png`)
                : null;
              let available = false;
              let src = null;

              if (referencePath && referencePath.startsWith(referencesDir + path.sep)) {
                try {
                  available = (await stat(referencePath)).isFile();
                  if (available) src = `/api/characters/${manifest.id}/references/${ref.view}/image`;
                } catch {}
              }
              if (!available && libraryImagePath && libraryImagePath.startsWith(libraryDir + path.sep)) {
                try {
                  available = (await stat(libraryImagePath)).isFile();
                  if (available) src = `/api/characters/${manifest.id}/library/${ref.view}.png`;
                } catch {}
              }

              return { id: ref.id, view: ref.view, available, approved: ref.approved, src };
            })),
            palette: manifest.identity?.palette || {},
            rigStatus: manifest.rig?.status || 'unknown'
          });
        } catch (error) {
          characters.push({ file, valid: false, errors: [error.message] });
        }
      }

      return send(res, 200, { count: characters.length, characters });
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  }

  const characterUpdateMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})$/);
  if (req.method === 'PUT' && characterUpdateMatch) {
    try {
      const manifestDir = path.resolve(APP_DIR, '../characters/manifests');
      const manifestPath = path.resolve(manifestDir, `${characterUpdateMatch[1]}.json`);

      if (!manifestPath.startsWith(manifestDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz karakter yolu.' });
      }

      const current = JSON.parse(await readFile(manifestPath, 'utf8'));
      const body = await readBody(req);

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return send(res, 400, { error: 'Güncelleme verisi nesne olmalı.' });
      }

      const allowed = [
        'name', 'identity', 'rig', 'canvas',
        'layers', 'animations', 'attachments', 'metadata', 'status', 'revisionRequest'
      ];

      const unknown = Object.keys(body).filter(key => !allowed.includes(key));
      if (unknown.length) {
        return send(res, 400, {
          error: 'Bu alanlar güncellenemez.',
          fields: unknown
        });
      }

      const updated = structuredClone(current);

      if (body.name !== undefined) updated.name = body.name;
      if (body.status !== undefined) {
        if (!['pending-reference-import', 'pending-approval', 'approved', 'rejected'].includes(body.status)) {
          return send(res, 400, { error: 'Geçersiz karakter onay durumu.' });
        }
        updated.status = body.status;
      }
      if (body.revisionRequest !== undefined) {
        if (typeof body.revisionRequest !== 'string' || !body.revisionRequest.trim() || body.revisionRequest.length > 2000) {
          return send(res, 400, { error: 'Revizyon talebi 1-2000 karakter olmalı.' });
        }
        updated.metadata = updated.metadata || {};
        updated.metadata.revisionRequests = [
          ...(Array.isArray(updated.metadata.revisionRequests) ? updated.metadata.revisionRequests : []),
          { text: body.revisionRequest.trim(), createdAt: new Date().toISOString(), status: 'pending' }
        ];
        updated.status = 'pending-approval';
      }

      if (body.identity !== undefined) {
        if (!body.identity || typeof body.identity !== 'object' || Array.isArray(body.identity)) {
          return send(res, 400, { error: 'identity nesne olmalı.' });
        }
        updated.identity = {
          ...current.identity,
          ...body.identity,
          palette: body.identity.palette === undefined
            ? current.identity.palette
            : { ...current.identity.palette, ...body.identity.palette }
        };
      }

      for (const key of ['rig', 'canvas', 'layers', 'animations', 'attachments']) {
        if (body[key] !== undefined) updated[key] = body[key];
      }
      if (body.metadata !== undefined) {
        if (!body.metadata || typeof body.metadata !== 'object' || Array.isArray(body.metadata)) {
          return send(res, 400, { error: 'metadata nesne olmalı.' });
        }
        updated.metadata = { ...(updated.metadata || {}), ...body.metadata };
      }

      updated.version = current.version + 1;

      const validation = validateCharacterManifest(updated);
      if (!validation.valid) {
        return send(res, 400, {
          error: 'Karakter güncellemesi doğrulanamadı.',
          details: validation.errors
        });
      }

      await writeFile(manifestPath, JSON.stringify(updated, null, 2) + '\n');

      return send(res, 200, {
        message: 'Karakter başarıyla güncellendi.',
        character: updated
      });
    } catch (error) {
      if (error.code === 'ENOENT') {
        return send(res, 404, { error: 'Karakter bulunamadı.' });
      }
      return send(res, 500, { error: error.message });
    }
  }

  const characterMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})$/);
  if (req.method === 'GET' && characterMatch) {
    try {
      const manifestDir = path.resolve(APP_DIR, '../characters/manifests');
      const manifestPath = path.resolve(manifestDir, `${characterMatch[1]}.json`);

      if (!manifestPath.startsWith(manifestDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz karakter yolu.' });
      }

      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      const validation = validateCharacterManifest(manifest);

      return send(res, 200, {
        character: manifest,
        valid: validation.valid,
        errors: validation.errors || []
      });
    } catch (error) {
      if (error.code === 'ENOENT') {
        return send(res, 404, { error: 'Karakter bulunamadı.' });
      }
      return send(res, 500, { error: error.message });
    }
  }

  const characterImageMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})\/references\/(front|side|back)\/image$/);
  if (req.method === 'GET' && characterImageMatch) {
    try {
      const [, characterId, view] = characterImageMatch;
      const referencesDir = path.resolve(APP_DIR, '../characters/references');
      const imagePath = path.resolve(referencesDir, characterId, view, 'reference.jpg');

      if (!imagePath.startsWith(referencesDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz referans yolu.' });
      }

      const image = await readFile(imagePath);
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(image);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return send(res, 404, { error: 'Karakter referans görseli bulunamadı.' });
      }
      return send(res, 500, { error: 'Karakter görseli okunamadı.' });
    }
  }



  const bulkLayerMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})\/layers\/import$/);
  if (req.method === 'POST' && bulkLayerMatch) {
    try {
      const body = await readBody(req);
      const result = await importCharacterLayers(bulkLayerMatch[1], body.layers);
      return send(res, 200, {
        message: '16 karakter katmanı kütüphaneye kaydedildi.',
        ...result
      });
    } catch (error) {
      const status = /bulunamadı|ENOENT/i.test(error.message) ? 404 : 400;
      return send(res, status, { error: error.message });
    }
  }

  const libraryManifestMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})\/manifest$/);
  if (req.method === 'GET' && libraryManifestMatch) {
    try {
      const characterId = libraryManifestMatch[1];
      const libraryDir = path.resolve(APP_DIR, '../characters/library');
      const characterDir = path.resolve(libraryDir, characterId);
      const manifestPath = path.resolve(characterDir, 'manifest.json');
      if (!characterDir.startsWith(libraryDir + path.sep) ||
          !manifestPath.startsWith(characterDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz karakter yolu.' });
      }
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (manifest.id !== characterId) {
        return send(res, 400, { error: 'Karakter kimliği eşleşmiyor.' });
      }
      return send(res, 200, manifest);
    } catch (error) {
      if (error.code === 'ENOENT') return send(res, 404, { error: 'Karakter manifesti bulunamadı.' });
      return send(res, 500, { error: error.message });
    }
  }

  const characterLayerMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})\/layers\/separated\/([a-zA-Z0-9_-]+)\.png$/);
  if (req.method === 'GET' && characterLayerMatch) {
    try {
      const [, characterId, filename] = characterLayerMatch;
      const libraryDir = path.resolve(APP_DIR, '../characters/library');
      const characterDir = path.resolve(libraryDir, characterId);
      const imagePath = path.resolve(characterDir, 'layers', 'separated', `${filename}.png`);
      if (!characterDir.startsWith(libraryDir + path.sep) ||
          !imagePath.startsWith(characterDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz katman yolu.' });
      }
      const image = await readFile(imagePath);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(image);
    } catch (error) {
      if (error.code === 'ENOENT') return send(res, 404, { error: 'Karakter katmanı bulunamadı.' });
      return send(res, 500, { error: 'Katman görseli okunamadı.' });
    }
  }

  const libraryAssetMatch = pathname.match(/^\/api\/characters\/([a-z0-9][a-z0-9_-]{1,63})\/library\/(front|side|back|sprite)\.png$/);
  if (libraryAssetMatch && ['GET', 'PUT'].includes(req.method)) {
    try {
      const [, characterId, assetName] = libraryAssetMatch;
      const manifestDir = path.resolve(APP_DIR, '../characters/manifests');
      const libraryDir = path.resolve(APP_DIR, '../characters/library');
      const manifestPath = path.resolve(manifestDir, `${characterId}.json`);
      const characterDir = path.resolve(libraryDir, characterId);
      const imagePath = path.resolve(characterDir, `${assetName}.png`);

      if (!characterDir.startsWith(libraryDir + path.sep) ||
          !imagePath.startsWith(characterDir + path.sep)) {
        return send(res, 400, { error: 'Geçersiz kütüphane yolu.' });
      }

      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (manifest.id !== characterId) {
        return send(res, 400, { error: 'Karakter kimliği eşleşmiyor.' });
      }

      if (req.method === 'PUT') {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 12_000_000) {
            return send(res, 413, { error: 'Görsel 12 MB sınırını aşıyor.' });
          }
          chunks.push(chunk);
        }
        const image = Buffer.concat(chunks);
        const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
        if (image.length < 8 || !image.subarray(0, 8).equals(pngSignature)) {
          return send(res, 400, { error: 'Yalnızca geçerli PNG görselleri yüklenebilir.' });
        }

        await mkdir(characterDir, { recursive: true });
        await writeFile(imagePath, image);
        await writeFile(
          path.join(characterDir, 'manifest.json'),
          JSON.stringify(manifest, null, 2) + '\n'
        );
        return send(res, 200, {
          message: 'Görsel karakter kütüphanesine kaydedildi.',
          characterId,
          asset: assetName,
          url: `/api/characters/${characterId}/library/${assetName}.png`
        });
      }

      const image = await readFile(imagePath);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(image);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return send(res, 404, { error: 'Karakter veya kütüphane görseli bulunamadı.' });
      }
      return send(res, 500, { error: 'Karakter kütüphanesi işlemi başarısız: ' + error.message });
    }
  }

  if (req.method === 'GET' && pathname === '/api/backgrounds') {
    try {
      const items = await getBackgroundLibrary();
      const backgrounds = await Promise.all(items.map(async item => {
        const manifest = await getBackground(item.id);
        return {
          id: manifest.id,
          name: manifest.name,
          version: manifest.version,
          width: manifest.canvas.width,
          height: manifest.canvas.height,
          aspectRatio: manifest.canvas.aspectRatio,
          image: `/api/backgrounds/${manifest.id}/image`
        };
      }));
      return send(res, 200, { backgrounds });
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  }

  const backgroundImageMatch = pathname.match(/^\/api\/backgrounds\/([a-z0-9][a-z0-9-]{1,63})\/image$/);
  if (req.method === 'GET' && backgroundImageMatch) {
    try {
      const manifest = await getBackground(backgroundImageMatch[1]);
      const imagePath = path.resolve(APP_DIR, '../backgrounds/library', manifest.id, manifest.image.src);
      const image = await readFile(imagePath);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600'
      });
      return res.end(image);
    } catch {
      return send(res, 404, { error: 'Arka plan görseli bulunamadı.' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/providers/select') {
    try {
      const body = await readBody(req);
      if (!Object.hasOwn(STORY_PROVIDERS, body.provider)) return send(res, 400, { error: 'Bilinmeyen hikâye sağlayıcısı.' });
      if (!STORY_PROVIDERS[body.provider].local) return send(res, 403, { error: 'Uzak/ücretli sağlayıcılar bu aşamada kapalıdır.' });
      selectedStoryProvider = body.provider;
      process.env.AI_PROVIDER = body.provider;
      return send(res, 200, {
        message: 'Sağlayıcı seçimi kaydedildi. Gerçek bağlantılar demo modunda kapalı.',
        active: body.provider, model: selectedModels[body.provider], connectionsEnabled: PROVIDER_CONNECTIONS_ENABLED
      });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (req.method === 'GET' && pathname === '/api/providers') {
    return send(res, 200, { active: selectedStoryProvider, providers: getCatalogStatus({ selectedStory: selectedStoryProvider, selectedVoice: selectedVoiceProvider, configuredKeys: configuredRuntimeKeys }).story, connectionsEnabled: PROVIDER_CONNECTIONS_ENABLED, mode: 'local-only' });
  }

  if (req.method === 'GET' && pathname === '/api/studio/settings') {
    return send(res, 200, getCatalogStatus({ selectedStory: selectedStoryProvider, selectedVoice: selectedVoiceProvider, configuredKeys: configuredRuntimeKeys }));
  }

  if (req.method === 'POST' && pathname === '/api/studio/settings') {
    try {
      const body = await readBody(req);
      if (body.storyProvider !== undefined) {
        if (!Object.hasOwn(STORY_PROVIDERS, body.storyProvider)) return send(res, 400, { error: 'Bilinmeyen hikâye sağlayıcısı.' });
        if (!STORY_PROVIDERS[body.storyProvider].local) return send(res, 403, { error: 'Uzak/ücretli sağlayıcılar bu aşamada kapalıdır.' });
        selectedStoryProvider = body.storyProvider;
        process.env.AI_PROVIDER = body.storyProvider;
      }
      if (body.voiceProvider !== undefined) {
        if (!Object.hasOwn(VOICE_PROVIDERS, body.voiceProvider)) return send(res, 400, { error: 'Bilinmeyen ses sağlayıcısı.' });
        selectedVoiceProvider = body.voiceProvider;
      }
      if (body.storyModel !== undefined) {
        const catalogModel = STORY_PROVIDERS[selectedStoryProvider].model;
        if (body.storyModel !== catalogModel) return send(res, 400, { error: `Bu aşamada yalnızca resmî katalog kimliği ${catalogModel} kabul ediliyor.` });
        selectedModels[selectedStoryProvider] = body.storyModel;
      }
      if (body.voiceModel !== undefined) {
        const catalogModel = VOICE_PROVIDERS[selectedVoiceProvider].model;
        if (body.voiceModel !== catalogModel) return send(res, 400, { error: `Bu aşamada yalnızca resmî katalog kimliği ${catalogModel} kabul ediliyor.` });
        selectedVoiceModels[selectedVoiceProvider] = body.voiceModel;
      }
      if (body.apiKey !== undefined) {
        return send(res, 403, { error: 'Bu aşamada API anahtarı kaydedilmiyor veya kullanılmıyor.' });
      }
      return send(res, 200, { message: 'Tercihler güncellendi. Hikâye üretimi yalnızca yerel Ollama kullanır; API anahtarı kaydedilmez.', ...getCatalogStatus({ selectedStory: selectedStoryProvider, selectedVoice: selectedVoiceProvider, configuredKeys: configuredRuntimeKeys }) });
    } catch (error) { return send(res, 400, { error: error.message }); }
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    return send(res, 200, { status: 'ok', app: 'ifverse-automation' });
  }

  if (req.method === 'GET' && pathname === '/api/ai-status') {
    const localStatus = await getLocalModelStatus();
    return send(res, 200, {
      mode: localStatus.available ? 'local' : 'unavailable', provider: selectedStoryProvider,
      name: STORY_PROVIDERS[selectedStoryProvider].label,
      configured: localStatus.available, modelConfigured: Boolean(selectedModels[selectedStoryProvider]),
      model: selectedModels[selectedStoryProvider], local: STORY_PROVIDERS[selectedStoryProvider].local,
      connectionsEnabled: false, localStatus
    });
  }

  if (req.method === 'GET' && pathname === '/api/dependencies') {
    const dependencies = localDependencyStatus();
    const localStatus = await getLocalModelStatus();
    dependencies.ollama = {
      ready: Boolean(localStatus.available),
      installableHere: process.platform === 'linux' && ['x64', 'arm64'].includes(process.arch),
      detail: localStatus.reason
    };
    dependencies.model = {
      ready: Boolean(localStatus.available),
      name: selectedModels.ollama,
      detail: localStatus.reason
    };
    dependencies.piper = {
      ...dependencies.piper,
      detail: dependencies.piper.ready ? dependencies.piper.detail : 'Piper yerel TTS kurulumu mevcut değil; bu aşamada indirme başlatılmaz.'
    };
    return send(res, 200, { dependencies, setup: { ...localSetup }, modelDownload: null, downloadsEnabled: false, connectionsEnabled: PROVIDER_CONNECTIONS_ENABLED });
  }

  if (req.method === 'POST' && pathname === '/api/studio/setup') {
    return send(res, 403, { error: 'Demo modunda kurulum ve indirme kapalı. Bağımlılık kurulumu başlatılmadı.' });
  }

  if (req.method === 'GET' && pathname === '/api/studio/setup') {
    return send(res, 200, { ...localSetup });
  }

  if (req.method === 'GET' && pathname === '/api/local-models') {
    return send(res, 200, { provider: 'ollama', active: selectedModels.ollama, models: [], connectionsEnabled: false, note: 'Demo modunda Ollama bağlantısı kontrol edilmedi.' });
  }

  if (req.method === 'POST' && pathname === '/api/local-models/select') {
    return send(res, 403, { error: 'Demo modunda Ollama bağlantısı kapalı; model kontrolü veya indirmesi yapılmadı.' });
  }

  if (req.method === 'GET' && pathname === '/api/local-tts') {
    const config = getPiperConfig({ appDir: APP_DIR });
    return send(res, 200, {
      available: config.available,
      installed: config.installed,
      modelReady: config.modelReady,
      modelName: config.modelName,
      engine: 'Piper'
    });
  }

  if (req.method === 'POST' && pathname === '/api/local-tts/install') {
    return send(res, 403, { error: 'Demo modunda Piper kurulumu/indirmesi kapalı. İndirme başlatılmadı.' });
  }

  if (req.method === 'GET' && pathname === '/api/projects') {
    const projects = [...jobs.values()].sort((a, b) =>
      new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
    return send(res, 200, { projects });
  }

  if (req.method === 'POST' && pathname === '/api/projects') {
    try {
      const body = await readBody(req);
      const topic = typeof body.topic === 'string' ? body.topic.trim() : '';

      if (topic.length < 10) {
        return send(res, 400, { error: 'Hikâye konusu en az 10 karakter olmalı.' });
      }

      const story = createStoryPlan(topic);
      const validation = validateStory(story);

      if (!validation.valid) {
        return send(res, 400, { error: 'Taslak doğrulanamadı.', details: validation.errors });
      }

      const job = {
        id: randomUUID(),
        topic,
        status: 'draft',
        demoMode: false,
        generationMode: 'chatgpt-import',
        storyApproved: false,
        story,
        revisions: [],
        review: { status: 'pending', approved: false, notes: [] },
        videoVersions: [],
        createdAt: new Date().toISOString()
      };

      jobs.set(job.id, job);
      await saveJobs();

      return send(res, 201, {
        message: 'Proje oluşturuldu. ChatGPT tarafından hazırlanan İngilizce hikâye JSON paketini içe aktarabilirsiniz. Henüz model veya API çağrısı yapılmadı.',
        job
      });
    } catch (error) {
      return send(res, 400, { error: error.message || 'Geçersiz istek.' });
    }
  }




  const importStoryMatch = pathname.match(/^\/api\/projects\/([^/]+)\/import-story$/);
  if (req.method === 'POST' && importStoryMatch) {
    const job = jobs.get(importStoryMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (['queued', 'generating', 'previewing', 'synthesizing', 'mixing', 'rendering'].includes(job.status)) {
      return send(res, 409, { error: 'Üretim devam ederken hikâye değiştirilemez.' });
    }

    try {
      const body = await readBody(req);
      const story = body.story;
      const validation = validateStory(story);
      if (!validation.valid) {
        return send(res, 400, { error: 'Senaryo yapısal doğrulamadan geçmedi:\n' + validation.errors.join('\n') });
      }
      if (story.project.topic?.trim() !== job.topic.trim()) {
        return send(res, 400, { error: 'Hikâyenin project.topic alanı, proje konusuyla aynı olmalı.' });
      }

      const qualityReport = reviewImportedStoryQuality(story, job.topic, body.editorialReview);
      job.story = story;
      job.qualityReport = qualityReport;
      job.editorialReview = body.editorialReview;
      job.storyGeneratedAt = new Date().toISOString();
      job.storyApproved = false;
      job.storyApprovedAt = null;
      job.generationMode = 'chatgpt-import';
      job.demoMode = false;
      job.status = qualityReport.passed ? 'story-ready' : 'failed';
      job.error = qualityReport.passed ? null : qualityReport.errors.join('\n');
      job.review = { status: 'pending', approved: false, notes: [] };
      job.autoStage = 'story-review';
      job.previews = (job.previews || []).map(item => ({ ...item, status: 'stale' }));
      job.videoVersions = (job.videoVersions || []).map(item => ({ ...item, status: 'stale' }));
      job.updatedAt = new Date().toISOString();
      await saveJobs();

      return send(res, 200, {
        message: qualityReport.passed
          ? 'Hikâye aktarıldı. 17 kalite kontrolü geçti; şimdi inceleyip onaylayabilirsiniz.'
          : 'Hikâye aktarıldı ancak kalite kontrolleri başarısız. Düzeltip yeni paket olarak tekrar aktarın.',
        qualityReport
      });
    } catch (error) {
      return send(res, 400, { error: error.message || 'Hikâye paketi okunamadı.' });
    }
  }

  const generateMatch = pathname.match(/^\/api\/projects\/([^/]+)\/generate$/);
  const automaticMatch = pathname.match(/^\/api\/projects\/([^/]+)\/auto-produce$/);
  if (req.method === 'POST' && generateMatch) {
    const job = jobs.get(generateMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (['queued', 'generating', 'previewing', 'synthesizing', 'mixing', 'rendering'].includes(job.status)) {
      return send(res, 409, { error: 'Bu proje için başka bir üretim adımı çalışıyor.' });
    }
    let provider;
    try { provider = getProviderConfig(); }
    catch (error) { return send(res, 400, { error: error.message }); }
    if (!provider.local) {
      return send(res, 403, { error: 'Uzak/ücretli sağlayıcılar kapalı. Bu aşamada sadece kurulu yerel Ollama modeli kullanılabilir.' });
    }
    job.status = 'queued';
    job.demoMode = false;
    job.storyApproved = false;
    job.qualityReport = null;
    job.autoStage = 'story';
    job.error = null;
    await saveJobs();
    void runStoryGeneration(job);
    return send(res, 202, {
      message: `Yerel hikâye üretimi başladı (${provider.model}). Ücretli API çağrısı, model indirme veya bulut bağlantısı yapılmaz.`,
      mode: 'local-model', provider: provider.id, model: provider.model
    });
  }

  if (req.method === 'POST' && automaticMatch) {
    if (!jobs.has(automaticMatch[1])) return send(res, 404, { error: 'Proje bulunamadı.' });
    return send(res, 409, { error: 'Sabit demo hikâyesi üretimi kapatıldı. Yerel hikâye motoru için /generate rotasını kullanın.' });
  }

  const automaticContinueMatch = pathname.match(/^\/api\/projects\/([^/]+)\/auto-continue$/);
  if (req.method === 'POST' && automaticContinueMatch) {
    const job = jobs.get(automaticContinueMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (job.autoStage !== 'scene-review' || !job.previews?.some(preview => preview.version === job.autoPreviewVersion && preview.status === 'review')) {
      return send(res, 409, { error: 'Önce güncel sahne önizlemesini inceleyin; değişiklik yaptıysanız önizlemeyi yenileyin.' });
    }
    if (!job.demoMode) return send(res, 403, { error: 'Gerçek sağlayıcı bağlantıları kapalı.' });
    job.status = 'synthesizing';
    job.autoStage = 'voice';
    await saveJobs();
    void continueDemoProject(job);
    return send(res, 202, { message: 'Demo WAV test tonları ve 1080p demo video önizlemesi hazırlanıyor.', demo: true });
  }

  const storyEditMatch = pathname.match(/^\/api\/projects\/([^/]+)\/story$/);
  if (req.method === 'PATCH' && storyEditMatch) {
    const job = jobs.get(storyEditMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.storyGeneratedAt || job.status === 'generating') return send(res, 409, { error: 'Önce yerel hikâye üretimi tamamlanmalı.' });
    try {
      const body = await readBody(req);
      const story = body.story;
      const validation = validateStory(story);
      if (!validation.valid) return send(res, 400, { error: 'Senaryo yapısal doğrulamadan geçmedi:\n' + validation.errors.join('\n') });
      if (story.project.topic?.trim() !== job.topic.trim()) return send(res, 400, { error: 'project.topic, kullanıcının girdiği konuyla aynı olmalı.' });
      job.story = story;
      if (job.generationMode === 'chatgpt-import') {
        if (!body.editorialReview) {
          return send(res, 400, { error: 'ChatGPT ile aktarılan hikâyeyi düzenledikten sonra güncel editorialReview değerlendirmesini de içeren paketi yeniden içe aktarın.' });
        }
        job.qualityReport = reviewImportedStoryQuality(story, job.topic, body.editorialReview);
        job.editorialReview = body.editorialReview;
      } else {
        const reviewed = await reviewStoryQuality(story);
        job.qualityReport = reviewed.qualityReport;
      }
      job.storyApproved = false;
      job.status = job.qualityReport.passed ? 'story-ready' : 'failed';
      job.error = job.qualityReport.passed ? null : job.qualityReport.errors.join('\n');
      job.review = { status: 'pending', approved: false, notes: [] };
      job.autoStage = 'story-review';
      job.previews = (job.previews || []).map(preview => ({ ...preview, status: 'stale' }));
      job.videoVersions = (job.videoVersions || []).map(video => ({ ...video, status: 'stale' }));
      job.updatedAt = new Date().toISOString();
      await saveJobs();
      return send(res, 200, {
        message: job.qualityReport.passed
          ? 'Düzenleme kaydedildi; kalite kontrolleri geçti. Hikâye yeniden onay bekliyor.'
          : 'Düzenleme kaydedildi ancak kalite kontrolleri başarısız; onay verilemez.',
        qualityReport: job.qualityReport
      });
    } catch (error) {
      return send(res, 400, { error: error.message, qualityReport: error.qualityReport || null });
    }
  }

  const storyApprovalMatch = pathname.match(/^\/api\/projects\/([^/]+)\/approve-story$/);
  if (req.method === 'POST' && storyApprovalMatch) {
    const job = jobs.get(storyApprovalMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.qualityReport?.passed || !job.storyGeneratedAt) {
      return send(res, 409, { error: 'Kalite kontrolünden geçmiş bir hikâye olmadan onay verilemez.' });
    }
    job.storyApproved = true;
    job.storyApprovedAt = new Date().toISOString();
    job.review = { status: 'approved', approved: true, notes: [] };
    job.autoStage = 'story-approved';
    job.autoMessage = 'Hikâye onaylandı. Sonraki sahne üretim aşaması artık açılabilir.';
    await saveJobs();
    return send(res, 200, { message: job.autoMessage, storyApproved: true });
  }

  const confirmMatch = pathname.match(/^\/api\/projects\/([^/]+)\/confirm-generation$/);
  if (req.method === 'POST' && confirmMatch) {
    if (!jobs.has(confirmMatch[1])) return send(res, 404, { error: 'Proje bulunamadı.' });
    return send(res, 403, { error: 'Studio ücretli veya uzak üretim başlatmaz. Yalnızca yerel üretim akışını kullanın.' });
  }

  // Sahneye düzeltme ekle
  const revisionCreateMatch = pathname.match(/^\/api\/projects\/([^/]+)\/revisions$/);
  if (req.method === 'POST' && revisionCreateMatch) {
    try {
      const job = jobs.get(revisionCreateMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const body = await readBody(req);
      const sceneExists = job.story?.scenes?.some(scene => scene.id === body.sceneId);
      if (!sceneExists) return send(res, 404, { error: 'Sahne bulunamadı.' });

      const revision = addRevision(job, body.sceneId, body.description);
      await saveJobs();
      return send(res, 201, { message: 'Düzeltme kaydedildi.', revision, review: job.review });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  // Düzeltme durumunu güncelle
  const revisionUpdateMatch = pathname.match(/^\/api\/projects\/([^/]+)\/revisions\/([^/]+)$/);
  if (req.method === 'PATCH' && revisionUpdateMatch) {
    try {
      const job = jobs.get(revisionUpdateMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const body = await readBody(req);
      const revision = updateRevision(job, revisionUpdateMatch[2], body.status);
      await saveJobs();
      return send(res, 200, { message: 'Düzeltme durumu güncellendi.', revision });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  // Ön izleme videosunu onayla
  const approvalMatch = pathname.match(/^\/api\/projects\/([^/]+)\/approve$/);
  if (req.method === 'POST' && approvalMatch) {
    try {
      const job = jobs.get(approvalMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
      if (job.demoMode) return send(res, 403, { error: 'Demo video kalite onayı veya nihai kabul alamaz.' });

      const body = await readBody(req);
      const video = approveVideo(job, body.version);
      await saveJobs();
      return send(res, 200, { message: 'Video onaylandı.', video });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  const sceneEditMatch = pathname.match(/^\/api\/projects\/([^/]+)\/scenes\/([a-zA-Z0-9_-]+)$/);
  if (req.method === 'PATCH' && sceneEditMatch) {
    try {
      const job = jobs.get(sceneEditMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
      const scene = job.story?.scenes?.find(item => item.id === sceneEditMatch[2]);
      if (!scene) return send(res, 404, { error: 'Sahne bulunamadı.' });
      const body = await readBody(req);
      if (typeof body.narration !== 'string' || body.narration.trim().length < 1 || body.narration.length > 12000) {
        return send(res, 400, { error: 'Anlatım 1–12.000 karakter arasında olmalı.' });
      }
      scene.narration = body.narration.trim();
      job.qualityReport = (await reviewStoryQuality(job.story)).qualityReport;
      job.storyApproved = false;
      job.review = { status: 'pending', approved: false, notes: [] };
      job.voiceTracks = {};
      job.audioMix = null;
      job.review = { status: 'pending', approved: false, notes: [] };
      job.previews = (job.previews || []).map(preview => ({ ...preview, status: 'stale' }));
      job.videoVersions = (job.videoVersions || []).map(video => ({ ...video, status: 'stale' }));
      if (job.autoStage === 'scene-review') job.autoStage = 'scene-preview-needed';
      job.updatedAt = new Date().toISOString();
      await saveJobs();
      return send(res, 200, { message: 'Sahne anlatımı kaydedildi. Eski önizleme artık güncel değil.', scene });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  const voiceLineEditMatch = pathname.match(/^\/api\/projects\/([^/]+)\/voice-lines\/([a-zA-Z0-9_-]{2,64})$/);
  if (req.method === 'PATCH' && voiceLineEditMatch) {
    try {
      const job = jobs.get(voiceLineEditMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
      const body = await readBody(req);
      if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 2000) {
        return send(res, 400, { error: 'Ses satırı 1–2.000 karakter arasında olmalı.' });
      }
      const lines = getVoiceLines(job.story);
      const index = lines.findIndex(line => line.id === voiceLineEditMatch[2]);
      if (index < 0) return send(res, 404, { error: 'Ses satırı bulunamadı.' });
      job.story.voiceLines = lines.map((line, lineIndex) => ({
        id: line.id,
        start: line.start,
        end: line.end || line.start + Math.max(1, line.text.trim().split(/\s+/).length / 2.2),
        text: lineIndex === index ? body.text.trim() : line.text,
        speaker: line.speaker || 'narrator',
        sceneId: line.sceneId || job.story.scenes.find(scene => {
          let start = 0;
          for (const candidate of job.story.scenes) {
            if (candidate.id === scene.id) break;
            start += Number(candidate.duration) || 0;
          }
          return line.start >= start && line.start < start + Number(scene.duration || 0);
        })?.id || job.story.scenes[0]?.id
      }));
      job.qualityReport = (await reviewStoryQuality(job.story)).qualityReport;
      job.storyApproved = false;
      job.review = { status: 'pending', approved: false, notes: [] };
      job.voiceTracks = {};
      job.audioMix = null;
      job.videoVersions = (job.videoVersions || []).map(video => ({ ...video, status: 'stale' }));
      if (job.autoStage === 'scene-review') job.autoStage = 'scene-preview-needed';
      await saveJobs();
      return send(res, 200, { message: 'Ses satırı güncellendi; ilgili kayıtlar yeniden alınmalı.' });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  const previewMatch = pathname.match(/^\/api\/projects\/([^/]+)\/preview$/);
  if (req.method === 'POST' && previewMatch) {
    const job = jobs.get(previewMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.storyApproved) return send(res, 409, { error: 'Sahne önizlemesi için hikâye kalite kontrolünden geçip kullanıcı tarafından onaylanmalı.' });
    if (!Array.isArray(job.story?.scenes) || !job.story.scenes.length) {
      return send(res, 409, { error: 'Önizleme için önce sahneleri olan bir hikâye gerekli.' });
    }
    if (['previewing', 'mixing', 'rendering'].includes(job.status)) {
      return send(res, 409, { error: 'Proje için başka bir yerel üretim adımı çalışıyor.' });
    }
    if (job.demoMode) {
      try {
        const preview = await createDemoPreview(job);
        return send(res, 201, { message: 'Örnek sahne kartları hazır; görsel kalite değerlendirmesi değildir.', preview, voiceLines: getVoiceLines(job.story), demo: true });
      } catch (error) { return send(res, 500, { error: `Demo sahne önizlemesi üretilemedi: ${error.message}` }); }
    }
    const chrome = chromePath();
    if (!chrome) return send(res, 503, { error: 'Yerel Chrome/Chromium bulunamadı. Render başlamadı.' });
    const version = (job.previewCounter || 0) + 1;
    job.previewCounter = version;
    job.status = 'previewing';
    await saveJobs();
    try {
      const paths = await prepareStudioStory(job);
      const times = previewTimes(job.story);
      const env = { ...process.env, CHROME_PATH: chrome };
      await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id,
        `--stills=${times.join(',')}`, '--scale=0.5', `--name=preview-v${version}.jpg`], { cwd: ENGINE_DIR, env });
      const preview = {
        version,
        status: 'review',
        file: `/api/projects/${job.id}/previews/${version}/stills`,
        sceneCount: job.story.scenes.length,
        createdAt: new Date().toISOString()
      };
      job.previews = [...(job.previews || []), preview];
      if (job.autoStage === 'scene-preview-needed') {
        job.autoPreviewVersion = version;
        job.autoStage = 'scene-review';
      }
      job.status = 'story-ready';
      job.error = null;
      await saveJobs();
      return send(res, 201, { message: 'Ücretsiz yerel sahne önizlemesi hazır.', preview, voiceLines: getVoiceLines(job.story) });
    } catch (error) {
      job.status = 'story-ready';
      job.error = error.message;
      await saveJobs();
      return send(res, 500, { error: `Önizleme üretilemedi: ${error.message}` });
    }
  }

  const stillMatch = pathname.match(/^\/api\/projects\/([^/]+)\/previews\/(\d+)\/stills$/);
  if (req.method === 'GET' && stillMatch) {
    try {
      const job = jobs.get(stillMatch[1]);
      const preview = job?.previews?.find(item => item.version === Number(stillMatch[2]));
      if (!job || !preview) return send(res, 404, { error: 'Önizleme bulunamadı.' });
      if (preview.demo) {
        return send(res, 410, { error: 'Statik demo kontak sayfaları kaldırıldı. Animasyonlu önizleme bağlantısını kullanın.', preview: `/studio/animated-preview.html?project=${encodeURIComponent(job.id)}&version=${preview.version}` });
      }
      const paths = studioPaths(REPO_ROOT, job.id);
      const imagePath = path.join(paths.out, `preview-v${preview.version}.jpg`);
      const file = await readFile(imagePath);
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(file);
    } catch (error) {
      return send(res, 404, { error: error.message });
    }
  }

  const voiceMatch = pathname.match(/^\/api\/projects\/([^/]+)\/voice\/([a-zA-Z0-9_-]{2,64})$/);
  const ttsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/voice\/generate$/);
  if (req.method === 'POST' && ttsMatch) {
    const job = jobs.get(ttsMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.demoMode) return send(res, 403, { error: 'Gerçek TTS sağlayıcı bağlantıları kapalı.' });
    if (selectedVoiceProvider !== 'piper') return send(res, 403, { error: 'Demo modunda yalnızca yerel Piper denenebilir; çevrimiçi sağlayıcı bağlantıları kapalı.' });
    const config = getPiperConfig({ appDir: APP_DIR });
    if (!config.available) {
      return send(res, 503, {
        error: 'Gerçek İngilizce ses üretilemedi: yerel Piper çalıştırıcısı veya İngilizce model eksik. Test tonu üretilmedi; dış API kullanılmadı.',
        installed: config.installed,
        modelReady: config.modelReady
      });
    }
    try {
      const lines = getVoiceLines(job.story);
      if (!lines.length) return send(res, 409, { error: 'Hikâyede seslendirilecek satır yok.' });
      const voiceDir = job.demoMode
        ? path.join(DATA_DIR, 'demo-media', job.id, 'piper-voice')
        : studioPaths(REPO_ROOT, job.id).voiceLines;
      await mkdir(voiceDir, { recursive: true });
      job.status = 'synthesizing';
      await saveJobs();
      const { rename, rm } = await import('node:fs/promises');
      if (config.mode === 'python') {
        const staging = path.join(voiceDir, `.piper-${randomUUID()}`);
        const outputDir = path.join(staging, 'wav');
        await mkdir(outputDir, { recursive: true });
        try {
          const inputPath = path.join(staging, 'lines.txt');
          await writeFile(inputPath, lines.map(line => line.text.replace(/[\r\n]+/g, ' ')).join('\n') + '\n', { flag: 'wx' });
          const command = piperBatchCommand(config, inputPath, outputDir);
          await runProcess(command.command, command.args, { cwd: APP_DIR });
          const generated = (await readdir(outputDir)).filter(file => file.toLowerCase().endsWith('.wav'))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          if (generated.length !== lines.length) throw new Error(`Piper ${lines.length} satır beklenirken ${generated.length} WAV üretti.`);
          for (let index = 0; index < lines.length; index++) {
            const output = path.join(voiceDir, `${lines[index].id}.wav`);
            const temporary = `${output}.${randomUUID()}.tmp.wav`;
            await rename(path.join(outputDir, generated[index]), temporary);
            await rename(temporary, output);
          }
        } finally {
          await rm(staging, { recursive: true, force: true });
        }
      } else {
        for (const line of lines) {
          const output = path.join(voiceDir, `${line.id}.wav`);
          const temporary = `${output}.${randomUUID()}.tmp.wav`;
          const command = piperCommand(config, temporary, line.text);
          await runProcess(command.command, command.args, { cwd: APP_DIR, input: command.input });
          await rename(temporary, output);
        }
      }
      job.voiceTracks = Object.fromEntries(lines.map(line => [line.id, true]));
      job.voiceDemo = { profile: VOICE_PROFILE.id, provider: 'piper', synthetic: false, note: `Real local Piper speech (${config.modelName}).` };
      job.audioMix = null;
      job.status = 'story-ready';
      job.error = null;
      await saveJobs();
      return send(res, 200, { message: `Yerel Piper ${lines.length} ses satırını üretti.`, lineCount: lines.length, model: config.modelName });
    } catch (error) {
      job.status = 'story-ready';
      job.error = error.message;
      await saveJobs();
      return send(res, 500, { error: `Yerel TTS başarısız: ${error.message}` });
    }
  }

  if (req.method === 'GET' && voiceMatch) {
    const job = jobs.get(voiceMatch[1]);
    const lineId = voiceMatch[2];
    if (!job || !job.voiceTracks?.[lineId] || job.voiceDemo?.synthetic || !getVoiceLines(job.story).some(line => line.id === lineId)) {
      return send(res, 404, { error: 'Gerçek seslendirme dosyası bulunamadı.' });
    }
    try {
      const filePath = job.demoMode
        ? path.join(DATA_DIR, 'demo-media', job.id, 'piper-voice', `${lineId}.wav`)
        : path.join(studioPaths(REPO_ROOT, job.id).voiceLines, `${lineId}.wav`);
      const info = await stat(filePath);
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': info.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      createReadStream(filePath).pipe(res);
      return;
    } catch { return send(res, 404, { error: 'Gerçek seslendirme dosyası diskte bulunamadı.' }); }
  }

  if (req.method === 'POST' && voiceMatch) {
    try {
      const job = jobs.get(voiceMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
      if (!getVoiceLines(job.story).some(line => line.id === voiceMatch[2])) {
        return send(res, 404, { error: 'Ses satırı bulunamadı.' });
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 50 * 1024 * 1024) return send(res, 413, { error: 'Ses kaydı 50 MB sınırını aşıyor.' });
        chunks.push(chunk);
      }
      if (!size) return send(res, 400, { error: 'Ses kaydı boş.' });
      const paths = studioPaths(REPO_ROOT, job.id);
      await mkdir(paths.voiceLines, { recursive: true });
      const output = path.join(paths.voiceLines, `${voiceMatch[2]}.wav`);
      const temporary = `${output}.${randomUUID()}.tmp.wav`;
      await new Promise((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', ['-y', '-v', 'error', '-i', 'pipe:0', '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', temporary], { stdio: ['pipe', 'ignore', 'pipe'] });
        let stderr = '';
        ffmpeg.stderr.on('data', chunk => { stderr += chunk; });
        ffmpeg.once('error', reject);
        ffmpeg.once('close', code => code === 0 ? resolve() : reject(new Error(stderr || `ffmpeg çıkış kodu ${code}`)));
        ffmpeg.stdin.end(Buffer.concat(chunks));
      });
      const { rename } = await import('node:fs/promises');
      await rename(temporary, output);
      job.voiceTracks = { ...(job.voiceTracks || {}), [voiceMatch[2]]: true };
      job.audioMix = null;
      job.videoVersions = (job.videoVersions || []).map(video => ({ ...video, status: 'stale' }));
      await saveJobs();
      return send(res, 201, { message: 'Ses yerel olarak WAV biçimine dönüştürüldü.', lineId: voiceMatch[2] });
    } catch (error) {
      return send(res, 500, { error: `Ses kaydedilemedi: ${error.message}` });
    }
  }

  const mixMatch = pathname.match(/^\/api\/projects\/([^/]+)\/audio\/mix$/);
  if (req.method === 'POST' && mixMatch) {
    const job = jobs.get(mixMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.previews?.some(preview => preview.status === 'review')) return send(res, 409, { error: 'Metin değişikliklerinden sonra güncel sahne önizlemesi oluşturun.' });
    if (job.demoMode) {
      const lines = getVoiceLines(job.story);
      if (job.voiceDemo?.synthetic !== false || !lines.every(line => job.voiceTracks?.[line.id])) {
        return send(res, 409, { error: 'Gerçek Piper WAV satırları olmadan ses miksi yapılamaz. Sentetik test tonu üretilmedi.' });
      }
      const root = path.join(DATA_DIR, 'demo-media', job.id, 'piper-voice');
      const output = path.join(root, 'voice-mix.wav');
      const inputs = lines.flatMap(line => ['-i', path.join(root, `${line.id}.wav`)]);
      const concat = lines.map((_, index) => `[${index}:a]`).join('') + `concat=n=${lines.length}:v=0:a=1[out]`;
      try {
        await runProcess('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-nostdin', ...inputs, '-filter_complex', concat, '-map', '[out]', '-c:a', 'pcm_s16le', output], { cwd: APP_DIR, timeoutMs: 120000 });
      } catch (error) { return send(res, 500, { error: `Gerçek Piper ses miksi başarısız: ${error.message}` }); }
      job.audioMix = { ready: true, demo: false, createdAt: new Date().toISOString(), source: 'local-piper' };
      await saveJobs();
      return send(res, 200, { message: 'Gerçek Piper WAV satırları yerel olarak birleştirildi.', demo: true, synthetic: false });
    }
    const chrome = chromePath();
    if (!chrome) return send(res, 503, { error: 'Yerel video araçları bulunamadı.' });
    const lines = getVoiceLines(job.story);
    const paths = studioPaths(REPO_ROOT, job.id);
    for (const line of lines) {
      if (!job.voiceTracks?.[line.id]) return send(res, 409, { error: `Ses satırı yeniden kaydedilmeli: ${line.id}` });
      try { await stat(path.join(paths.voiceLines, `${line.id}.wav`)); }
      catch { return send(res, 409, { error: `Eksik ses kaydı: ${line.id}` }); }
    }
    try {
      job.status = 'mixing';
      await saveJobs();
      await prepareStudioStory(job);
      await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id, '--cues'], {
        cwd: ENGINE_DIR, env: { ...process.env, CHROME_PATH: chrome }
      });
      await runProcess(process.env.PYTHON || 'python3', [path.join(ENGINE_DIR, 'audio/mix.py'), paths.root], { cwd: ENGINE_DIR });
      job.audioMix = { ready: true, createdAt: new Date().toISOString() };
      job.status = 'story-ready';
      await saveJobs();
      return send(res, 200, { message: 'Ses, müzik ve efektler yerel olarak miks edildi.' });
    } catch (error) {
      job.status = 'story-ready';
      job.error = error.message;
      await saveJobs();
      return send(res, 500, { error: `Ses miksi tamamlanamadı: ${error.message}` });
    }
  }

  const renderMatch = pathname.match(/^\/api\/projects\/([^/]+)\/render-preview$/);
  if (req.method === 'POST' && renderMatch) {
    const job = jobs.get(renderMatch[1]);
    if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });
    if (!job.storyApproved) return send(res, 409, { error: 'Video önizlemesi için hikâye önce onaylanmalı.' });
    if (job.demoMode) {
      if (!job.previews?.some(preview => preview.status === 'review')) return send(res, 409, { error: 'Güncel animasyon sahne önizlemesi gerekli.' });
      const chrome = chromePath();
      if (!chrome) return send(res, 503, { error: 'Animasyonlu MP4 için yerel Chrome/Chromium eksik.' });
      try {
        const version = (job.videoCounter || 0) + 1;
        const renderDir = path.join(DATA_DIR, 'demo-media', job.id, 'renders');
        await mkdir(renderDir, { recursive: true });
        const asset = `animated-scene-preview-v${version}.mp4`;
        const output = path.join(renderDir, asset);
        const previewUrl = `http://127.0.0.1:${PORT}/studio/animated-preview.html?project=${encodeURIComponent(job.id)}&version=${job.autoPreviewVersion || 1}&capture=1`;
        await runProcess(process.execPath, [path.join(APP_DIR, 'scripts', 'render-animated-preview.mjs'), previewUrl, output], {
          cwd: APP_DIR, env: { ...process.env, CHROME_PATH: chrome }, timeoutMs: 900000
        });
        const hasRealAudio = job.audioMix?.ready && job.audioMix?.source === 'local-piper';
        if (hasRealAudio) {
          const mix = path.join(DATA_DIR, 'demo-media', job.id, 'piper-voice', 'voice-mix.wav');
          const muxed = path.join(renderDir, `animated-scene-preview-v${version}-muxed.mp4`);
          await runProcess('ffmpeg', ['-n', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', output, '-i', mix, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', muxed], { cwd: APP_DIR, timeoutMs: 120000 });
          await rename(muxed, output);
        }
        job.videoCounter = version;
        const video = { version, status: 'preview', demo: true, animated: true, audio: hasRealAudio ? 'real-local-piper' : 'silent-no-real-speech-available', asset, file: `/api/projects/${job.id}/videos/${version}`, createdAt: new Date().toISOString() };
        job.videoVersions = [...(job.videoVersions || []), video];
        await saveJobs();
        return send(res, 201, { message: 'Gerçek Three.js sahnelerinden 1920×1080 animasyonlu MP4 render edildi; hikâye/ses kalitesi ayrıca incelenmeli.', video, demo: true, audio: hasRealAudio ? 'real-local-piper' : 'none' });
      } catch (error) { return send(res, 500, { error: `Animasyonlu MP4 render edilemedi: ${error.message}` }); }
    }
    if (!job.previews?.some(preview => preview.status === 'review')) return send(res, 409, { error: 'Metin değişikliklerinden sonra güncel sahne önizlemesi oluşturun.' });
    if (!job.audioMix?.ready) return send(res, 409, { error: 'Önce ses satırlarını kaydedip yerel ses miksini tamamlayın.' });
    const chrome = chromePath();
    if (!chrome) return send(res, 503, { error: 'Yerel Chrome/Chromium bulunamadı.' });
    const version = (job.videoCounter || 0) + 1;
    job.videoCounter = version;
    const paths = studioPaths(REPO_ROOT, job.id);
    try {
      job.status = 'rendering';
      await saveJobs();
      await prepareStudioStory(job);
      const name = `film-v${version}`;
      await runProcess(process.execPath, [path.join(ENGINE_DIR, 'render.mjs'), paths.id, `--name=${name}`], {
        cwd: ENGINE_DIR, env: { ...process.env, CHROME_PATH: chrome }
      });
      const video = { version, status: 'preview', file: `/api/projects/${job.id}/videos/${version}`, createdAt: new Date().toISOString() };
      job.videoVersions = [...(job.videoVersions || []), video];
      job.status = 'story-ready';
      await saveJobs();
      return send(res, 201, { message: 'Film önizlemesi hazır; nihai kabul için ayrıca onayınız gerekir.', video });
    } catch (error) {
      job.status = 'story-ready';
      job.error = error.message;
      await saveJobs();
      return send(res, 500, { error: `Video render başarısız: ${error.message}` });
    }
  }

  const videoFileMatch = pathname.match(/^\/api\/projects\/([^/]+)\/videos\/(\d+)$/);
  if (req.method === 'GET' && videoFileMatch) {
    try {
      const job = jobs.get(videoFileMatch[1]);
      const video = job?.videoVersions?.find(item => item.version === Number(videoFileMatch[2]));
      if (!job || !video) return send(res, 404, { error: 'Video önizlemesi bulunamadı.' });
      if (video.demo) {
      const filePath = video.animated
        ? path.join(DATA_DIR, 'demo-media', job.id, 'renders', video.asset)
        : path.join(DATA_DIR, 'demo-media', job.id, video.demoDirectory, video.demoAsset);
        const info = await stat(filePath);
        res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': info.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        createReadStream(filePath).pipe(res);
        return;
      }
      const paths = studioPaths(REPO_ROOT, job.id);
      const filePath = path.join(paths.out, `film-v${video.version}.mp4`);
      const info = await stat(filePath);
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': info.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      createReadStream(filePath).pipe(res);
      return;
    } catch (error) {
      return send(res, 404, { error: error.message });
    }
  }

  const demoAudioMatch = pathname.match(/^\/api\/projects\/([^/]+)\/demo\/audio$/);
  if (req.method === 'GET' && demoAudioMatch) {
    const job = jobs.get(demoAudioMatch[1]);
    if (!job?.demoMode) return send(res, 404, { error: 'Dosya bulunamadı.' });
    return send(res, 410, { error: 'Demo WAV test tonları devre dışı. Bu hatta gerçek konuşma sunulmaz.' });
  }

  const demoLineAudioMatch = pathname.match(/^\/api\/projects\/([^/]+)\/demo\/audio\/([a-zA-Z0-9_-]{2,64})$/);
  if (req.method === 'GET' && demoLineAudioMatch) {
    const job = jobs.get(demoLineAudioMatch[1]);
    const lineId = demoLineAudioMatch[2];
    if (!job?.demoMode) return send(res, 404, { error: 'Dosya bulunamadı.' });
    return send(res, 410, { error: 'Demo sentetik ses satırları devre dışı. Gerçek Piper WAV hattını kullanın.' });
  }

  if (req.method === 'GET' && pathname.startsWith('/api/projects/')) {
    const id = pathname.split('/').pop();
    const job = jobs.get(id);
    return job ? send(res, 200, job) : send(res, 404, { error: 'Proje bulunamadı.' });
  }

  if (req.method === 'GET' && pathname === '/studio/animated-preview.html') {
    const html = await readFile(path.join(PUBLIC_DIR, 'animated-preview.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.end(html);
  }

  const engineModule = pathname.match(/^\/engine\/(src\/(?:story-player|layer|stick|rig|rig-renderer|character-animations|camera|bars|post)\.js|node_modules\/three\/build\/three\.module\.js)$/);
  if (req.method === 'GET' && engineModule) {
    const content = await readFile(path.join(ENGINE_DIR, engineModule[1]));
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    return res.end(content);
  }

  const rigAsset = pathname.match(/^\/characters\/(0[1-9]|10)_[a-z_]+\.png$/);
  const supportAsset = pathname === '/stories/character-visual-test/assets/support-transparent.png';
  if (req.method === 'GET' && (rigAsset || supportAsset)) {
    const relative = supportAsset ? 'stories/character-visual-test/assets/support-transparent.png' : pathname.slice(1);
    const content = await readFile(path.join(REPO_ROOT, relative));
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    return res.end(content);
  }

  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    try {
      const html = await readFile(path.join(PUBLIC_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    } catch {
      res.writeHead(404);
      return res.end('Panel bulunamadı.');
    }
  }

  send(res, 404, { error: 'Not found' });
  } catch (error) {
    console.error('[studio-api]', req.method, req.url, error?.stack || error);
    if (!res.headersSent) send(res, 500, { error: 'Studio API isteği tamamlanamadı.', detail: error?.message || 'Bilinmeyen sunucu hatası.' });
    else if (!res.writableEnded) res.end();
  }
});

await loadJobs();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Ifverse Automation: http://localhost:${PORT}`);
});

