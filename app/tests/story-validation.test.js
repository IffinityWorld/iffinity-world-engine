import assert from 'node:assert/strict';
import { createStoryPlan } from '../core/story-plan.js';
import { validateStory } from '../core/validate-story.js';

function makeValidStory() {
  const story = createStoryPlan('A mysterious journey through an abandoned city');

  story.scenes = [{
    id: 'scene-1',
    title: 'The Empty City',
    location: 'An abandoned city street',
    atmosphere: 'Mysterious and quiet',
    narration: 'The city had been silent for many years.',
    duration: 900,
    characters: [],
    actions: [],
    camera: {
      shot: 'wide',
      movement: 'slow push',
      angle: 'eye-level'
    },
    visual: {
      background: 'abandoned city',
      lighting: 'cinematic',
      effects: [],
      backgroundSpec: {
        environmentType: 'city',
        setting: 'abandoned city',
        timeOfDay: 'night',
        weather: 'foggy',
        mood: 'mysterious',
        visualKeywords: ['city', 'night'],
        naturalPalette: ['purple', 'orange']
      }
    },
    audio: {
      ambience: 'wind',
      music: 'subtle cinematic',
      soundEffects: [],
      voiceLines: []
    }
  }];

  return story;
}

const valid = makeValidStory();
assert.deepEqual(validateStory(valid), { valid: true, errors: [] });
console.log('VALID STORY ACCEPTANCE: PASSED');

const badDuration = structuredClone(valid);
badDuration.project.duration = 600;
assert.equal(validateStory(badDuration).valid, false);
console.log('DURATION LIMIT: PASSED');

const badVersion = structuredClone(valid);
badVersion.version = '1.0';
assert.equal(validateStory(badVersion).valid, false);
console.log('SCHEMA VERSION: PASSED');

const badScene = structuredClone(valid);
delete badScene.scenes[0].camera;
assert.equal(validateStory(badScene).valid, false);
console.log('REQUIRED CAMERA: PASSED');

const badRoot = validateStory(null);
assert.equal(badRoot.valid, false);
console.log('INVALID ROOT: PASSED');

const withVoiceLine = structuredClone(valid);
withVoiceLine.voiceLines.push({
  id: 'L01', start: 0, end: 4, text: 'An opening sentence.', speaker: 'narrator', sceneId: 'scene-1'
});
assert.equal(validateStory(withVoiceLine).valid, true);
const duplicateVoiceLine = structuredClone(withVoiceLine);
duplicateVoiceLine.voiceLines.push({ ...withVoiceLine.voiceLines[0] });
assert.equal(validateStory(duplicateVoiceLine).valid, false);
console.log('VOICE LINE SHAPE AND UNIQUE IDS: PASSED');

console.log('STORY VALIDATION TESTS: ALL PASSED');
