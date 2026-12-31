import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCharacterManifest } from '../core/validate-character-manifest.js';

const base = {
  schemaVersion: 1,
  id: 'character_test',
  name: 'Test',
  version: 1,
  status: 'approved',
  identity: { role: 'supporting', palette: { main: ['#123456'] } },
  references: [
    { id: 'front', view: 'front', src: 'front.png', approved: true },
    { id: 'side', view: 'side', src: 'side.png', approved: true },
    { id: 'back', view: 'back', src: 'back.png', approved: true }
  ],
  rig: { type: 'humanoid-v1', status: 'not-rigged', proportions: {}, anchors: {} },
  canvas: { width: 1920, height: 1080, origin: 'center' },
  layers: [],
  animations: ['idle', 'walk'],
  attachments: {},
  metadata: {}
};

test('empty character cannot claim rigged status', () => {
  const data = structuredClone(base);
  data.rig.status = 'rigged';
  const result = validateCharacterManifest(data);
  assert.equal(result.valid, false);
});

test('not-rigged character with empty layers remains valid', () => {
  const result = validateCharacterManifest(structuredClone(base));
  assert.equal(result.valid, true, result.errors.join('; '));
});
