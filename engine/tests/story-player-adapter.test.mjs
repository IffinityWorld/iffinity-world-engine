import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMainCharacterAsset, createStory } from '../src/story-player.js';

test('JSON screenplay voice lines adapt to the frame renderer cue format', () => {
  const story = createStory({
    project: { duration: 12, fps: 24, title: 'Local Preview' },
    scenes: [{ id: 's1', duration: 12, camera: { path: [{ pos: [1, 2, 9], look: [0, 1, 0], fov: 32 }] } }],
    voiceLines: [{ id: 'L01', start: 2, end: 4, text: 'A line.', speaker: 'narrator' }]
  }, {});
  assert.deepEqual(story.LINES, [['L01', 2]]);
  assert.equal(story.DUR, 12);
});

test('legacy voice cue pairs remain accepted', () => {
  const story = createStory({ project: { duration: 8 }, scenes: [], voiceLines: [['L01', 1.5]] }, {});
  assert.deepEqual(story.LINES, [['L01', 1.5]]);
});

test('Studio protagonist uses the preserved ten original rig layers', () => {
  const asset = buildMainCharacterAsset();
  assert.equal(asset.id, 'character_001');
  assert.equal(asset.layers.length, 10);
  assert.ok(asset.layers.every(layer => layer.src.startsWith('/characters/')));
  assert.equal(asset.layers.find(layer => layer.id === '06_head')?.part, 'head');
  assert.equal(asset.layers.find(layer => layer.id === '05_torso')?.part, 'torso');
});
