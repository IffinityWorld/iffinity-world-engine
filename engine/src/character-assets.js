import { defineCharacterAsset } from './rig.js';

const LAYER_SLOTS = Object.freeze({
  backAccessory:  { part: 'torso', zIndex: 1 },
  leftUpperLeg:   { part: 'leftUpperLeg', zIndex: 10 },
  rightUpperLeg:  { part: 'rightUpperLeg', zIndex: 11 },
  leftLowerLeg:   { part: 'leftLowerLeg', zIndex: 12 },
  rightLowerLeg:  { part: 'rightLowerLeg', zIndex: 13 },
  leftFoot:       { part: 'leftFoot', zIndex: 14 },
  rightFoot:      { part: 'rightFoot', zIndex: 15 },
  torso:          { part: 'torso', zIndex: 20 },
  neck:           { part: 'neck', zIndex: 25 },
  leftUpperArm:   { part: 'leftUpperArm', zIndex: 30 },
  rightUpperArm:  { part: 'rightUpperArm', zIndex: 31 },
  leftForearm:    { part: 'leftForearm', zIndex: 32 },
  rightForearm:   { part: 'rightForearm', zIndex: 33 },
  leftHand:       { part: 'leftHand', zIndex: 34 },
  rightHand:      { part: 'rightHand', zIndex: 35 },
  headBack:       { part: 'head', zIndex: 40 },
  face:           { part: 'head', zIndex: 41 },
  headAccessory:  { part: 'head', zIndex: 42 },
  hairFront:      { part: 'head', zIndex: 43 }
});

export function createHumanoidCharacterAsset({
  id,
  name = id,
  rig,
  images = {},
  overrides = {},
  metadata = {}
}) {
  const layers = [];

  for (const [slot, source] of Object.entries(images)) {
    const defaults = LAYER_SLOTS[slot];

    if (!defaults) {
      throw new Error(`[character-assets] Unknown layer slot: ${slot}`);
    }

    const image = typeof source === 'string'
      ? { src: source }
      : source;

    if (!image?.src) {
      throw new Error(`[character-assets] Layer "${slot}" requires src.`);
    }

    layers.push({
      id: slot,
      part: defaults.part,
      zIndex: defaults.zIndex,
      anchor: { x: 0.5, y: 0.5 },
      ...image,
      ...(overrides[slot] || {}),
      id: slot,
      part: (overrides[slot] || {}).part || defaults.part
    });
  }

  return defineCharacterAsset({
    id,
    name,
    rig,
    layers,
    metadata
  });
}

export function getHumanoidLayerSlots() {
  return Object.freeze(
    Object.entries(LAYER_SLOTS).map(([id, config]) =>
      Object.freeze({ id, ...config })
    )
  );
}
