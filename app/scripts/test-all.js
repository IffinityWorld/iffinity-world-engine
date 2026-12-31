import assert from 'node:assert/strict';
import { sceneSchema } from '../core/scene-schema.js';
import { revisionSchema } from '../core/revision-schema.js';
import { validateScene, validateCharacter } from '../core/validate-scene.js';
import { validateStory } from '../core/validate-story.js';
import { addRevision, updateRevision, approveVideo } from '../core/revision-manager.js';

const scene = {
  ...sceneSchema.scene,
  id: 'scene_001',
  title: 'The Beginning',
  location: 'Dark street',
  atmosphere: 'Mysterious',
  narration: 'A man walks alone.'
};

const character = {
  ...sceneSchema.character,
  id: 'character_001',
  name: 'The Wanderer',
  role: 'Main character'
};

assert.equal(validateScene(scene).valid, true);
assert.equal(validateCharacter(character).valid, true);

const story = {
  version: '2.0',
  project: {
    title: 'Test Story',
    topic: 'What if humans could stop time?',
    language: 'en',
    duration: 900,
    fps: 24
  },
  story: {
    hook: '',
    synopsis: '',
    script: '',
    ending: ''
  },
  characters: [character],
  scenes: [scene],
  voiceLines: []
};

assert.equal(validateStory(story).valid, true);

assert.ok(revisionSchema.review);
assert.ok(revisionSchema.revision);
assert.ok(revisionSchema.videoVersion);

const project = {
  revisions: [],
  videoVersions: [{ version: 1, status: 'preview', file: 'preview.mp4' }]
};

const revision = addRevision(project, 'scene_001', 'Hareket yavaşlatılsın.');
assert.equal(revision.status, 'pending');

updateRevision(project, revision.id, 'completed');
assert.equal(revision.status, 'completed');

const video = approveVideo(project, 1);
assert.equal(video.status, 'approved');
assert.equal(project.review.approved, true);

console.log('SUCCESS: All core tests passed.');
