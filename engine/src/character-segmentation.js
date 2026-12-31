import { getHumanoidLayerSlots } from './character-assets.js';

export const CORE_SEGMENT_SLOTS = Object.freeze([
  'torso', 'neck', 'headBack', 'face',
  'leftUpperArm', 'rightUpperArm',
  'leftForearm', 'rightForearm',
  'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot'
]);

const SLOT_CONFIG = new Map(
  getHumanoidLayerSlots().map(slot => [slot.id, slot])
);
const SLOT_IDS = new Set(SLOT_CONFIG.keys());

function fail(message) {
  throw new Error(`[character-segmentation] ${message}`);
}

/**
 * Segmenter adapter contract:
 * segment({ image, slots, overlap }) returns:
 * {
 *   layers: [{
 *     slot, image, width, height,
 *     pivot: {x,y},
 *     bounds: {x,y,width,height},
 *     joints: {start?,end?}
 *   }]
 * }
 *
 * Each layer image must already contain the hidden joint pixels needed
 * to preserve overlap during rotation. A flat image alone cannot reveal
 * pixels hidden behind another body part.
 */
export async function prepareCharacterSegments({
  image,
  segmenter,
  overlap = 12,
  requiredSlots = CORE_SEGMENT_SLOTS
}) {
  if (!image) fail('Source image is required.');
  if (typeof segmenter?.segment !== 'function') {
    fail('A segmentation model adapter is required.');
  }
  if (!Number.isFinite(overlap) || overlap < 0 || overlap > 128) {
    fail('Overlap must be between 0 and 128 pixels.');
  }

  const result = await segmenter.segment({
    image,
    slots: [...requiredSlots],
    overlap
  });

  if (!Array.isArray(result?.layers)) {
    fail('Segmenter must return a layers array.');
  }

  const bySlot = new Map();

  for (const layer of result.layers) {
    if (!layer?.slot || !SLOT_IDS.has(layer.slot)) {
      fail(`Unknown body slot "${layer?.slot}".`);
    }
    if (bySlot.has(layer.slot)) {
      fail(`Duplicate body slot "${layer.slot}".`);
    }
    if (!layer.image) fail(`Slot "${layer.slot}" has no image.`);
    if (!(layer.width > 0) || !(layer.height > 0)) {
      fail(`Slot "${layer.slot}" has invalid dimensions.`);
    }
    if (!layer.pivot ||
        !Number.isFinite(layer.pivot.x) ||
        !Number.isFinite(layer.pivot.y)) {
      fail(`Slot "${layer.slot}" has an invalid pivot.`);
    }
    if (layer.pivot.x < 0 || layer.pivot.x > layer.width ||
        layer.pivot.y < 0 || layer.pivot.y > layer.height) {
      fail(`Slot "${layer.slot}" pivot is outside its image.`);
    }

    bySlot.set(layer.slot, Object.freeze({
      ...layer,
      overlap,
      pivot: Object.freeze({ ...layer.pivot })
    }));
  }

  const missing = requiredSlots.filter(slot => !bySlot.has(slot));
  if (missing.length) {
    fail(`Missing required slots: ${missing.join(', ')}.`);
  }

  return Object.freeze({
    schemaVersion: 1,
    status: 'prepared',
    overlap,
    layers: Object.freeze([...bySlot.values()])
  });
}

/**
 * Converts prepared segments into the layer entries consumed by
 * the shared humanoid character asset factory.
 */
export function createSegmentLayerDefinitions(prepared, {
  sourceForSlot = slot => `layers/separated/${slot}.png`
} = {}) {
  if (prepared?.status !== 'prepared' || !Array.isArray(prepared.layers)) {
    fail('Expected a prepared segmentation result.');
  }

  return prepared.layers.map(layer => {
    const slotConfig = SLOT_CONFIG.get(layer.slot);
    if (!slotConfig) fail(`Unknown body slot "${layer.slot}".`);

    return {
    id: layer.slot,
    slot: layer.slot,
    part: slotConfig.part,
    src: sourceForSlot(layer.slot),
    width: layer.width,
    height: layer.height,
    pivot: { ...layer.pivot },
    zIndex: slotConfig.zIndex,
    jointOverlap: layer.overlap,
    bounds: layer.bounds ? { ...layer.bounds } : undefined,
    joints: layer.joints ? { ...layer.joints } : undefined
    };
  });
}
