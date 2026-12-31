import test from 'node:test';
import assert from 'node:assert/strict';
import { defineRig } from '../src/rig.js';
import { createHumanoidRig } from '../src/character-blueprint.js';
import { createHumanoidAnimations, filterAnimationsForRig } from '../src/character-animations.js';

test('full humanoid rig keeps all supported animation tracks', () => {
  const rig = createHumanoidRig();
  const clips = Object.values(createHumanoidAnimations());
  const filtered = filterAnimationsForRig(clips, rig);

  assert.equal(filtered.length, clips.length);

  for (const clip of filtered) {
    assert.ok(clip.tracks.length > 0);
    for (const track of clip.tracks) {
      assert.ok(rig.parts[track.part], `Unknown part: ${track.part}`);
    }
  }
});

test('legacy protagonist rig drops unsupported animation tracks safely', () => {
  const rig = defineRig({
    id: 'legacy-main',
    parts: [
      { id: 'torso' },
      { id: 'head', parent: 'torso' },
      { id: 'leftUpperLeg', parent: 'torso' },
      { id: 'rightUpperLeg', parent: 'torso' },
      { id: 'leftForearm', parent: 'torso' },
      { id: 'rightForearm', parent: 'torso' },
      { id: 'leftHand', parent: 'leftForearm' },
      { id: 'rightHand', parent: 'rightForearm' },
      { id: 'leftFoot', parent: 'leftUpperLeg' },
      { id: 'rightFoot', parent: 'rightUpperLeg' }
    ]
  });

  const clips = Object.values(createHumanoidAnimations());
  const filtered = filterAnimationsForRig(clips, rig);

  assert.ok(filtered.length > 0);

  for (const clip of filtered) {
    for (const track of clip.tracks) {
      assert.ok(rig.parts[track.part], `Unsupported part remained: ${track.part}`);
    }
  }
});

test('unsupported-only clips are removed', () => {
  const rig = defineRig({
    id: 'small-rig',
    parts: [{ id: 'torso' }]
  });

  const result = filterAnimationsForRig([
    {
      id: 'unsupported',
      duration: 1,
      tracks: [{ part: 'leftHand', property: 'rotation', keyframes: [] }]
    },
    {
      id: 'supported',
      duration: 1,
      tracks: [{ part: 'torso', property: 'y', keyframes: [] }]
    }
  ], rig);

  assert.deepEqual(result.map(clip => clip.id), ['supported']);
});

test('invalid rig input is rejected', () => {
  assert.throws(() => filterAnimationsForRig([], null));
});
