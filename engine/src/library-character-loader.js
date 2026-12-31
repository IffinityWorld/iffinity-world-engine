import { createHumanoidRig } from './character-blueprint.js';
import { createHumanoidCharacterAsset } from './character-assets.js';
import { createHumanoidAnimations } from './character-animations.js';
import { createAnimatedRigCharacter } from './rig-renderer.js';

export function createLibraryCharacter(parent, manifest, options = {}) {
  if (!manifest?.id || !Array.isArray(manifest.layers) || !manifest.layers.length) {
    return null;
  }

  const rig = createHumanoidRig({
    id: manifest.rig?.type || 'humanoid-v1',
    proportions: manifest.rig?.proportions || {}
  });

  const images = {};
  for (const layer of manifest.layers) {
    if (!layer?.slot || !layer?.src) continue;
    if (!/^layers\/separated\/[a-zA-Z0-9_-]+\.png$/.test(layer.src)) continue;
    images[layer.slot] = {
      src: `/api/characters/${manifest.id}/${layer.src}`,
      width: Number(layer.width),
      height: Number(layer.height),
      pivot: layer.pivot,
      anchor: layer.anchor,
      z: layer.z,
      zIndex: layer.zIndex
    };
  }

  if (!Object.keys(images).length) return null;

  const asset = createHumanoidCharacterAsset({
    id: manifest.id,
    name: manifest.name,
    rig,
    images,
    metadata: manifest.identity || {}
  });

  return createAnimatedRigCharacter(
    parent,
    asset,
    Object.values(createHumanoidAnimations()),
    options
  );
}
