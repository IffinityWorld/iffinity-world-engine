import assert from 'node:assert/strict';
import test from 'node:test';
import { generateStoryWithUsage } from '../providers/generate-story.js';
import { buildStoryPrompt } from '../providers/story-prompt.js';

const keys = ['AI_PROVIDER', 'OLLAMA_MODEL', 'OLLAMA_BASE_URL'];
const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

function makeStory(topic = 'A mysterious journey through an abandoned city') {
  const sceneDurations = [36, 42, 48, 54];
  const scenes = [];
  const voiceLines = [];
  let start = 0;
  for (let index = 0; index < 20; index++) {
    const duration = sceneDurations[index % sceneDurations.length];
    const id = `scene_${String(index + 1).padStart(3, '0')}`;
    const speaker = index % 4 === 0 ? 'narrator' : index % 2 ? 'character_002' : 'character_001';
    const baseText = index === 0
      ? 'At dawn the sealed bridge opens by itself, and the river begins flowing uphill. You see the water climb its stone arches while the warning lamps wake one by one.'
      : index === 1
        ? 'Mara points to the gauge: twenty minutes remain before the lower district floods. “If the river is moving uphill, where does all that water go?” she asks, watching the bridge doors.'
        : `Scene ${index + 1} follows the consequence of the previous choice. The protagonist studies the evidence, listens to the people nearby, and decides what can still be saved before the next change arrives. Detail ${index + 1} keeps this beat distinct.`;
    const text = `${baseText} At the far gate, signal ${index + 1} blinks against the fog, giving the pair one more clue to test before they commit to their next move.`;
    scenes.push({
      id, title: `Distinct beat ${index + 1}`, duration, location: `District location ${index + 1}`,
      atmosphere: 'Tense, intimate, and visually specific.', narration: text,
      characters: ['character_001', 'character_002'],
      actions: [{ start: 0, end: 15, description: `A visible action advances beat ${index + 1}.` }],
      camera: { shot: index % 2 ? 'medium' : 'wide', movement: 'slow push', angle: 'eye level', shake: 0, path: [{ t: 0, pos: [0, 2, 8], look: [0, 1, 0], fov: 45, move: 'cut' }] },
      visual: { background: `Detailed distinct setting ${index + 1}`, backgroundSpec: { environmentType: 'city', setting: `District location ${index + 1}`, timeOfDay: 'dawn', weather: 'mist', mood: 'uneasy', visualKeywords: ['bridge', 'river', `district-${index + 1}`], naturalPalette: ['stone', 'blue-grey'] }, lighting: 'Warm practical lights against cool dawn.', lightingProfile: 'cinematic', effects: [], look: { focus: 0, coc: 0, range: 1, nearK: 0, bloom: 0, bloomAt: 1, sat: 1, contrast: 1, lift: 0, gain: 1, tint: [1, 1, 1], vignette: 0, vigSize: 1, flash: 0, grain: 0, fade: 0, bg: 0, tight: false } },
      audio: { ambience: 'River wind', soundEffects: [], music: 'Restrained low strings', voiceLines: [] },
      transitions: { in: 'cut', out: 'cut', duration: 0 }
    });
    voiceLines.push({ id: `L${String(index + 1).padStart(2, '0')}`, start: start + 1, end: start + 31, text, speaker, sceneId: id });
    start += duration;
  }

  const script = scenes.map(scene => `${scene.title}\n${scene.narration}`).join('\n\n');
  return {
    version: '2.0',
    project: { title: 'The River Above', topic, language: 'en', duration: start, fps: 24, aspectRatio: '16:9' },
    story: {
      hook: 'At dawn the sealed bridge opens by itself, and the river begins flowing uphill.',
      synopsis: 'A young engineer and a skeptical ferry pilot uncover why a river has reversed above their city. Their small investigation exposes a deliberate flood plan, forces old neighbors to trust each other, and ends with a choice between saving the bridge or the homes beneath it.',
      script,
      ending: 'The river settles into its bed, but the bridge remains open. Mara leaves the warning lamp burning so the city remembers who chose its people over the monument.'
    },
    characters: [
      { id: 'character_001', name: 'Iris', role: 'protagonist', personality: 'Patient, observant, and afraid of repeating a past failure.', backstory: 'A local engineer who designed the river gates and left after an accident.', appearance: { silhouette: 'Purple hoodie #1B0A3B #2E0F5F with #5A1FA4 and #8E6BD9 details, #C9B6FF highlights, orange visor #FF8A00 #FFC107.', height: 1.75, clothing: 'Purple hoodie #1B0A3B #2E0F5F, violet #5A1FA4 #8E6BD9, lavender #C9B6FF, orange visor/details #FF8A00 #FFC107.', accessories: ['visor'] }, voice: { type: 'young adult', tone: 'measured', language: 'en-US', accent: 'neutral American', pitch: 1, speed: 1 } },
      { id: 'character_002', name: 'Mara', role: 'witness and ferry pilot', personality: 'Direct, funny under pressure, protective of her passengers.', backstory: 'She runs the last ferry below the bridge and has kept a record of strange water levels.', appearance: { silhouette: 'Green hood #4CAF50 with #81C784 accents.', height: 1.68, clothing: 'Green hood #4CAF50 with #81C784 accents.', accessories: ['ferry whistle'] }, voice: { type: 'adult woman', tone: 'warm and direct', language: 'en-US', accent: 'neutral American', pitch: 1, speed: 1 } }
    ],
    scenes, voiceLines,
    production: { status: 'draft', visualStyle: 'ifverse-silhouette', renderEngine: 'threejs-ffmpeg' }
  };
}

function mockOllama(stories) {
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith('/api/tags')) {
      return { ok: true, status: 200, json: async () => ({ models: [{ name: 'tiny-test' }] }) };
    }
    assert.equal(String(url), 'http://127.0.0.1:11434/api/generate');
    const requestBody = JSON.parse(options.body);
    assert.equal(requestBody.format, 'json');
    if (requestBody.prompt.includes('Act as a strict screenplay editor')) {
      const ids = ['opening', 'causality', 'continuity', 'dialogue', 'pacing', 'repetition', 'ending'];
      const review = { checks: ids.map(id => ({ id, score: 5, passed: true, reason: `${id} was handled clearly.` })), revisionInstructions: '' };
      return { ok: true, status: 200, json: async () => ({ response: JSON.stringify(review), prompt_eval_count: 120, eval_count: 850 }) };
    }
    const story = stories.shift();
    if (!story) throw new Error('Unexpected mocked story request.');
    return { ok: true, status: 200, json: async () => ({ response: JSON.stringify(story), prompt_eval_count: 120, eval_count: 850 }) };
  };
}

test('prompt follows the Uykusuz retention grammar without fixing every story to one runtime', () => {
  const prompt = buildStoryPrompt('A city where every shadow predicts a choice');
  assert.match(prompt, /witness/i);
  assert.match(prompt, /cause and effect/i);
  assert.match(prompt, /720 and 1080 seconds/i);
  assert.match(prompt, /Do not use uniform 240-second scenes/i);
  assert.match(prompt, /purple hoodie/i);
  assert.match(prompt, /Return valid JSON only/i);
});

test('valid local model story passes full quality checks and returns usage', async () => {
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'tiny-test';
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
  const topic = 'A mysterious journey through an abandoned city';
  mockOllama([makeStory(topic)]);
  const result = await generateStoryWithUsage(topic);
  assert.equal(result.story.scenes.length, 20);
  assert.equal(result.story.project.duration, 900);
  assert.equal(result.qualityReport.passed, true, result.qualityReport.errors.join('\n'));
  assert.equal(result.attempts, 1);
  assert.equal(result.usage.totalTokens, 1940);
  assert.equal(result.qualityReport.checks.length, 17);
});

test('failed quality is sent back for one repair and final failure retains an editable draft', async () => {
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'tiny-test';
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
  const topic = 'A mysterious journey through an abandoned city';
  const invalid = makeStory(topic);
  invalid.scenes = invalid.scenes.slice(0, 3);
  invalid.voiceLines = invalid.voiceLines.slice(0, 3);
  invalid.project.duration = invalid.scenes.reduce((sum, scene) => sum + scene.duration, 0);
  mockOllama([invalid, invalid]);
  await assert.rejects(() => generateStoryWithUsage(topic), error => {
    assert.match(error.message, /kalite kontrolünden geçmedi/i);
    assert.equal(error.attempts, 2);
    assert.equal(error.storyDraft.scenes.length, 3);
    assert.equal(error.qualityReport.passed, false);
    assert.equal(error.usage.totalTokens, 1940);
    return true;
  });
});

test.after(() => {
  globalThis.fetch = originalFetch;
  for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});
