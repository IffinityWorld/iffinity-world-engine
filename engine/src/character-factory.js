import { createHumanoidRig } from './character-blueprint.js';
import { createHumanoidAnimations, filterAnimationsForRig } from './character-animations.js';
import { createHumanoidCharacterAsset } from './character-assets.js';

export function createCharacterFromManifest(manifest) {
  if (!manifest?.id || !manifest?.name) {
    throw new Error('[character-factory] Character id and name are required.');
  }

  if (manifest.rig?.type !== 'humanoid-v1') {
    throw new Error('[character-factory] Unsupported rig type.');
  }

  const rig = createHumanoidRig({
    id: manifest.id,
    proportions: manifest.rig.proportions || {}
  });

  const images = {};

  for (const layer of manifest.layers || []) {
    if (!layer.slot || !layer.src) {
      throw new Error('[character-factory] Every layer needs a slot and src.');
    }

    if (images[layer.slot]) {
      throw new Error(`[character-factory] Duplicate layer slot: ${layer.slot}`);
    }

    images[layer.slot] = {
      src: layer.src,
      width: layer.width,
      height: layer.height,
      pivot: layer.pivot,
      x: layer.x ?? 0,
      y: layer.y ?? 0,
      z: layer.z ?? 0,
      anchor: layer.anchor,
      zIndex: layer.zIndex,
      opacity: layer.opacity,
      visible: layer.visible
    };
  }

  const asset = createHumanoidCharacterAsset({
    id: manifest.id,
    name: manifest.name,
    rig,
    images,
    metadata: {
      ...manifest.metadata,
      version: manifest.version
    }
  });

  const animationSet = createHumanoidAnimations();
  const clips = Array.isArray(animationSet)
    ? animationSet
    : Object.values(animationSet);

  const compatibleClips = filterAnimationsForRig(clips, rig);
  const requestedAnimations = manifest.animations || [];
  const selectedClips = compatibleClips.filter(clip =>
    requestedAnimations.includes(clip.id)
  );

  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    rig,
    asset,
    clips: selectedClips,
    attachments: rig.attachments
  };
}
