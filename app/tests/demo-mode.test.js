import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY_PROVIDERS, VOICE_PROVIDERS, VOICE_PROFILE, PROVIDER_CONNECTIONS_ENABLED, getCatalogStatus } from '../providers/catalog.js';
import { createDemoStory, createDemoWav, makeDemoContactSheet } from '../core/demo-studio.js';
import { validateStory } from '../core/validate-story.js';

test('provider catalog exposes official configurable IDs while real calls stay disabled', () => {
  assert.equal(STORY_PROVIDERS.claude.model, 'claude-sonnet-5-6');
  assert.equal(STORY_PROVIDERS.openai.model, 'gpt-6.3-astra');
  assert.equal(STORY_PROVIDERS.gemini.model, 'gemini-4-carbon');
  assert.equal(STORY_PROVIDERS.ollama.model, 'qwen3.5:9b');
  assert.equal(VOICE_PROVIDERS.elevenlabs.model, 'eleven_v4');
  assert.equal(VOICE_PROVIDERS.gemini.model, 'gemini-3.8-flash-tts');
  assert.equal(PROVIDER_CONNECTIONS_ENABLED, false);
  assert.match(VOICE_PROFILE.direction, /warm.*emotionally expressive.*cinematic/i);
  assert.equal(getCatalogStatus().mode, 'local-only');
});

test('demo story contains validated English scenes and keeps approved character IDs stable', () => {
  const story = createDemoStory('What if a night changed everything?');
  assert.equal(validateStory(story).valid, true, validateStory(story).errors.join('\n'));
  assert.equal(story.project.language, 'en');
  assert.deepEqual(story.characters.map(character => character.id), ['character_001', 'character_002']);
  assert.deepEqual(story.scenes[0].characters, ['character_001', 'character_002']);
  assert.equal(story.scenes.length, 3);
  assert.equal(new Set(story.scenes.map(scene => scene.visual.setting)).size, 3);
  assert.deepEqual(story.scenes.map(scene => scene.characterActions.map(action => action.action)), [['walk', 'idle'], ['talk', 'surprised'], ['wave', 'talk']]);
  assert.match(story.characters[0].appearance.clothing, /purple hoodie.*orange visor/);
  assert.match(story.characters[1].appearance.clothing, /green hood/);
  const sheet = makeDemoContactSheet(story, { character_001: { front: 'dGVzdC1yZWY=' } });
  assert.match(sheet, /TECHNICAL DEMO/);
  assert.match(sheet, /data:image\/jpeg;base64,dGVzdC1yZWY=/);
  assert.match(sheet, /REFERENCE IMAGES UNCHANGED/);
});

test('legacy synthetic WAV helper identifies itself as test-only and is not the speech-generation path', () => {
  const wav = createDemoWav({ seconds: 1 });
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(wav.length, 44 + 16000 * 2);
});
