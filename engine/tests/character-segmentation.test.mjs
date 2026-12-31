import { getHumanoidLayerSlots } from '../src/character-assets.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareCharacterSegments,
  createSegmentLayerDefinitions,
  CORE_SEGMENT_SLOTS
} from '../src/character-segmentation.js';

function fakeSegmenter(overrides = {}) {
  return {
    async segment() {
      return {
        layers: CORE_SEGMENT_SLOTS.map(slot => ({
          slot,
          image: Buffer.from('image'),
          width: 100,
          height: 120,
          pivot: { x: 50, y: 60 },
          ...overrides[slot]
        }))
      };
    }
  };
}

test('prepares all humanoid segments with validated pivots', async () => {
  const result = await prepareCharacterSegments({
    image: Buffer.from('source'),
    segmenter: fakeSegmenter(),
    overlap: 16
  });

  assert.equal(result.status, 'prepared');
  assert.equal(result.layers.length, 16);
  assert.equal(result.layers[0].overlap, 16);
});

test('rejects missing body segments', async () => {
  const segmenter = {
    async segment() {
      return { layers: [] };
    }
  };

  await assert.rejects(
    prepareCharacterSegments({
      image: Buffer.from('source'),
      segmenter
    }),
    /Missing required slots/
  );
});

test('rejects pivots outside the layer image', async () => {
  await assert.rejects(
    prepareCharacterSegments({
      image: Buffer.from('source'),
      segmenter: fakeSegmenter({
        torso: { pivot: { x: 150, y: 60 } }
      })
    }),
    /pivot is outside/
  );
});

test('creates reusable layer definitions', async () => {
  const prepared = await prepareCharacterSegments({
    image: Buffer.from('source'),
    segmenter: fakeSegmenter()
  });

  const definitions = createSegmentLayerDefinitions(prepared);
  assert.equal(definitions.length, 16);
  assert.equal(definitions[0].src, 'layers/separated/torso.png');
  assert.deepEqual(definitions[0].pivot, { x: 50, y: 60 });
});


test('maps visual slots to shared rig parts and shared draw order', async () => {
  const prepared = await prepareCharacterSegments({
    image: Buffer.from('source'),
    segmenter: fakeSegmenter()
  });

  const definitions = createSegmentLayerDefinitions(prepared);
  const slots = new Map(getHumanoidLayerSlots().map(slot => [slot.id, slot]));

  for (const layer of definitions) {
    assert.equal(layer.part, slots.get(layer.slot).part);
    assert.equal(layer.zIndex, slots.get(layer.slot).zIndex);
  }

  assert.equal(definitions.find(layer => layer.slot === 'headBack').part, 'head');
  assert.equal(definitions.find(layer => layer.slot === 'face').part, 'head');
  assert.equal(definitions.find(layer => layer.slot === 'leftUpperArm').part, 'leftUpperArm');
});
