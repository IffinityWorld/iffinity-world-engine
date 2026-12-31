import { getHumanoidLayerSlots } from './character-assets.js';

const REQUIRED_SLOTS = Object.freeze([
  'torso', 'neck', 'headBack', 'face',
  'leftUpperArm', 'rightUpperArm',
  'leftForearm', 'rightForearm',
  'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot'
]);

export function inspectCharacterRigReadiness(manifest) {
  const knownSlots = new Set(getHumanoidLayerSlots().map(slot => slot.id));
  const layers = Array.isArray(manifest?.layers) ? manifest.layers : [];
  const present = new Set(layers.map(layer => layer?.slot).filter(Boolean));

  const missing = REQUIRED_SLOTS.filter(slot => !present.has(slot));
  const unknown = [...present].filter(slot => !knownSlots.has(slot));

  return {
    ready: missing.length === 0 && unknown.length === 0,
    required: [...REQUIRED_SLOTS],
    present: [...present],
    missing,
    unknown
  };
}

export function assertCharacterRigReady(manifest) {
  const result = inspectCharacterRigReadiness(manifest);
  if (!result.ready) {
    throw new Error(
      `Character rig incomplete. Missing: ${result.missing.join(', ')}. ` +
      `Unknown: ${result.unknown.join(', ')}.`
    );
  }
  return result;
}
