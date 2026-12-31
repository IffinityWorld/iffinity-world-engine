// Renders original image layers attached to a reusable 2D character rig.
import * as THREE from 'three';
import { evaluateRig, createRigPlayer } from './rig.js';

export function createRigRenderer(parent, asset, { unit = 1, z = 0 } = {}) {
  if (!parent?.add) throw new Error('[rig-renderer] A Three.js parent is required.');
  if (!asset?.rig?.parts || !Array.isArray(asset.layers)) {
    throw new Error('[rig-renderer] A valid character asset is required.');
  }

  const root = new THREE.Group();
  root.name = `character:${asset.id}`;
  parent.add(root);

  const parts = new Map();
  const layerMeshes = new Map();
  const layerStates = new Map();
  const loader = new THREE.TextureLoader();
  let currentWorld = {};

  for (const id of asset.rig.order) {
    const group = new THREE.Group();
    group.name = `part:${id}`;
    root.add(group);
    parts.set(id, group);
  }

  for (const layer of asset.layers) {
    if (layerStates.has(layer.id)) {
      throw new Error(`[rig-renderer] Duplicate layer id "${layer.id}".`);
    }
    if (!parts.has(layer.part)) {
      throw new Error(`[rig-renderer] Unknown rig part "${layer.part}".`);
    }
    layerStates.set(layer.id, {});
  }

  const ready = Promise.all(asset.layers.map(layer => new Promise((resolve, reject) => {
    const width = Number(layer.width);
    const height = Number(layer.height);

    if (!(width > 0 && height > 0)) {
      reject(new Error(`[rig-renderer] Layer "${layer.id}" needs positive width and height.`));
      return;
    }

    loader.load(layer.src, texture => {
      console.log('[RIG LOADED]', layer.src);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;

      const state = layerStates.get(layer.id);
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: state.opacity ?? layer.opacity ?? 1,
        depthWrite: false,
        side: THREE.DoubleSide
      });

      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width * unit, height * unit),
        material
      );

      mesh.name = `layer:${layer.id}`;
      if (layer.pivot && Number.isFinite(layer.pivot.x) && Number.isFinite(layer.pivot.y)) {
        // Place the image's actual joint pivot at the rig part origin.
        mesh.position.set(
          (width / 2 - layer.pivot.x) * unit,
          (layer.pivot.y - height / 2) * unit,
          Number(layer.z) || 0
        );
      } else {
        mesh.position.set(
          Number(layer.x) || 0,
          Number(layer.y) || 0,
          Number(layer.z) || 0
        );

        const anchor = layer.anchor || { x: 0.5, y: 0.5 };
        mesh.position.x += (0.5 - anchor.x) * width * unit;
        mesh.position.y += (anchor.y - 0.5) * height * unit;
      }

      mesh.renderOrder = state.zIndex ?? (Number(layer.zIndex) || 0);
      mesh.visible = state.visible ?? layer.visible !== false;
      mesh.userData.layerId = layer.id;
      mesh.userData.rigPart = layer.part;

      parts.get(layer.part).add(mesh);
      layerMeshes.set(layer.id, { definition: layer, mesh, material, texture });
      resolve(mesh);
    }, undefined, error => {
      console.error('[RIG LOAD FAILED]', layer.src, error);
      reject(new Error(`[rig-renderer] Could not load "${layer.src}": ${error?.message || error}`));
    });
  })));

  function requireLayer(id) {
    if (!layerStates.has(id)) {
      throw new Error(`[rig-renderer] Unknown layer "${id}".`);
    }
    return layerStates.get(id);
  }

  function setLayerVisible(id, visible) {
    const state = requireLayer(id);
    state.visible = !!visible;
    const item = layerMeshes.get(id);
    if (item) item.mesh.visible = state.visible;
    return root;
  }

  function setLayerOpacity(id, opacity) {
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      throw new Error('[rig-renderer] Opacity must be between 0 and 1.');
    }

    const state = requireLayer(id);
    state.opacity = opacity;

    const item = layerMeshes.get(id);
    if (item) {
      const partOpacity = currentWorld[item.definition.part]?.opacity ?? 1;
      item.material.opacity = opacity * partOpacity;
    }
    return root;
  }

  function setLayerOrder(id, order) {
    if (!Number.isFinite(order)) {
      throw new Error('[rig-renderer] Layer order must be numeric.');
    }

    requireLayer(id).zIndex = order;
    const item = layerMeshes.get(id);
    if (item) item.mesh.renderOrder = order;
    return root;
  }

  function updateWorld(world) {
    currentWorld = world;

    for (const [id, group] of parts) {
      const t = currentWorld[id];
      if (!t) continue;
      group.position.set(t.x * unit, t.y * unit, z);
      group.rotation.z = t.rotation;
      group.scale.set(t.scaleX, t.scaleY, 1);
      group.visible = t.opacity > 0;
      group.userData.rigOpacity = t.opacity;
    }

    for (const item of layerMeshes.values()) {
      const state = layerStates.get(item.definition.id);
      const partOpacity = currentWorld[item.definition.part]?.opacity ?? 1;
      item.material.opacity =
        (state.opacity ?? item.definition.opacity ?? 1) * partOpacity;
    }

    return currentWorld;
  }

  function update(pose = {}) {
    return updateWorld(evaluateRig(asset.rig, pose));
  }

  function setVisible(visible) {
    root.visible = !!visible;
  }

  function dispose() {
    parent.remove(root);

    for (const item of layerMeshes.values()) {
      item.mesh.geometry.dispose();
      item.material.dispose();
      item.texture.dispose();
    }

    for (const group of parts.values()) root.remove(group);
    parts.clear();
    layerMeshes.clear();
    layerStates.clear();
  }

  return {
    root,
    parts,
    ready,
    update,
    updateWorld,
    setVisible,
    setLayerVisible,
    setLayerOpacity,
    setLayerOrder,
    dispose
  };
}

export function createAnimatedRigCharacter(parent, asset, clips = [], options = {}) {
  const renderer = createRigRenderer(parent, asset, options);
  let player;

  try {
    player = createRigPlayer(asset.rig, clips);
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const character = {
    root: renderer.root,
    parts: renderer.parts,
    ready: renderer.ready,
    renderer,

    play(id, sceneTime = 0) {
      player.play(id, sceneTime);
      return character;
    },

    update(sceneTime) {
      return renderer.updateWorld(player.update(sceneTime));
    },

    pause(sceneTime) {
      player.pause(sceneTime);
      return character;
    },

    resume(sceneTime) {
      player.resume(sceneTime);
      return character;
    },

    stop() {
      player.stop();
      renderer.update();
      return character;
    },

    setVisible: renderer.setVisible,
    setLayerVisible: renderer.setLayerVisible,
    setLayerOpacity: renderer.setLayerOpacity,
    setLayerOrder: renderer.setLayerOrder,
    dispose: renderer.dispose,

    get currentClip() {
      return player.currentClip;
    }
  };

  return character;
}
