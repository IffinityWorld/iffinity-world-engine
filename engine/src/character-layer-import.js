import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getHumanoidLayerSlots } from './character-assets.js';
import { loadCharacter } from './character-library.js';

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../characters/library'
);

export async function importCharacterLayer(characterId, slot, sourcePath, options = {}) {
  const allowed = getHumanoidLayerSlots().map(item => item.id);
  if (!allowed.includes(slot)) throw new Error(`Unsupported layer slot: ${slot}`);

  const manifest = await loadCharacter(characterId);
  const characterDir = path.join(ROOT, characterId);
  const modernPath = path.join(characterDir, 'manifest.json');
  const legacyPath = path.join(characterDir, 'character.json');
  let manifestPath = modernPath;
  try { await fs.access(modernPath); }
  catch { manifestPath = legacyPath; }
  const metadata = await sharp(path.resolve(sourcePath)).metadata();

  if (!metadata.width || !metadata.height) throw new Error('Invalid layer image.');

  if (
    manifest.canvas &&
    (metadata.width !== manifest.canvas.width ||
     metadata.height !== manifest.canvas.height)
  ) {
    throw new Error('Layer dimensions must match the character canvas.');
  }

  if (manifest.layers.some(layer => layer.slot === slot)) {
    throw new Error(`Layer slot already exists: ${slot}`);
  }

  const folder = path.join(ROOT, characterId, 'layers', 'separated');
  await fs.mkdir(folder, { recursive: true });

  const filename = `${slot}.png`;
  const destination = path.join(folder, filename);
  const temporary = `${destination}.${process.pid}.tmp`;
  try {
    await sharp(path.resolve(sourcePath)).png().toFile(temporary);
    await fs.copyFile(temporary, destination, fs.constants.COPYFILE_EXCL);
  } finally {
    await fs.rm(temporary, { force: true });
  }

  const updated = {
    ...manifest,
    version: manifest.version + 1,
    layers: [
      ...manifest.layers,
      {
        slot,
        src: `layers/separated/${filename}`,
        width: metadata.width,
        height: metadata.height,
        x: options.x ?? 0,
        y: options.y ?? 0,
        z: options.z ?? 0,
        anchor: options.anchor ?? { x: 0.5, y: 0.5 },
        zIndex: options.zIndex ?? 0,
        opacity: 1,
        visible: true
      }
    ]
  };

  const tempPath = `${manifestPath}.tmp`;

  try {
    await fs.writeFile(tempPath, JSON.stringify(updated, null, 2), { flag: 'wx' });
    await fs.rename(tempPath, manifestPath);
  } catch (error) {
    await fs.rm(tempPath, { force: true });
    await fs.rm(destination, { force: true });
    throw error;
  }

  return { characterId, slot, width: metadata.width, height: metadata.height, version: updated.version };
}

const BULK_REQUIRED_SLOTS = [
  'torso', 'neck', 'headBack', 'face',
  'leftUpperArm', 'rightUpperArm',
  'leftForearm', 'rightForearm',
  'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot'
];

export async function importCharacterLayers(characterId, layers) {
  if (!Array.isArray(layers) || layers.length !== BULK_REQUIRED_SLOTS.length) {
    throw new Error('Toplu içe aktarma tam olarak 16 katman gerektirir.');
  }

  const manifest = await loadCharacter(characterId);
  const characterDir = path.resolve(ROOT, characterId);

  if (!characterDir.startsWith(ROOT + path.sep)) {
    throw new Error('Geçersiz karakter yolu.');
  }

  const slots = new Set();
  const prepared = [];

  for (const layer of layers) {
    if (!layer || !BULK_REQUIRED_SLOTS.includes(layer.slot)) {
      throw new Error(`Geçersiz katman: ${layer?.slot}`);
    }
    if (slots.has(layer.slot)) {
      throw new Error(`Tekrarlanan katman: ${layer.slot}`);
    }
    slots.add(layer.slot);

    if (manifest.layers.some(item => item.slot === layer.slot)) {
      throw new Error(`Katman zaten mevcut: ${layer.slot}`);
    }

    if (typeof layer.image !== 'string' ||
        !/^[A-Za-z0-9+/]+=*$/.test(layer.image)) {
      throw new Error(`${layer.slot}: geçersiz Base64 PNG.`);
    }

    const buffer = Buffer.from(layer.image, 'base64');
    if (!buffer.length || buffer.length > 2_000_000) {
      throw new Error(`${layer.slot}: görsel boş veya 2 MB sınırını aşıyor.`);
    }

    const metadata = await sharp(buffer).metadata();
    if (metadata.format !== 'png' || !metadata.width || !metadata.height) {
      throw new Error(`${layer.slot}: geçerli PNG gerekli.`);
    }

    const pivot = layer.pivot;
    if (!pivot ||
        !Number.isFinite(pivot.x) ||
        !Number.isFinite(pivot.y) ||
        pivot.x < 0 || pivot.x > metadata.width ||
        pivot.y < 0 || pivot.y > metadata.height) {
      throw new Error(`${layer.slot}: pivot görsel sınırları dışında.`);
    }

    prepared.push({
      slot: layer.slot,
      buffer,
      width: metadata.width,
      height: metadata.height,
      pivot: { x: pivot.x, y: pivot.y },
      zIndex: Number.isFinite(layer.zIndex) ? layer.zIndex : prepared.length
    });
  }

  const missing = BULK_REQUIRED_SLOTS.filter(slot => !slots.has(slot));
  if (missing.length) {
    throw new Error(`Eksik katmanlar: ${missing.join(', ')}`);
  }

  const folder = path.join(characterDir, 'layers', 'separated');
  await fs.mkdir(folder, { recursive: true });

  const written = [];
  const manifestPath = path.join(characterDir, 'manifest.json');
  const tempManifest = `${manifestPath}.${process.pid}.tmp`;

  try {
    for (const layer of prepared) {
      const destination = path.join(folder, `${layer.slot}.png`);
      await fs.writeFile(destination, layer.buffer, { flag: 'wx' });
      written.push(destination);
    }

    const updated = {
      ...manifest,
      version: manifest.version + 1,
      rig: {
        ...manifest.rig,
        status: 'rigged'
      },
      layers: [
        ...manifest.layers,
        ...prepared.map(layer => ({
          slot: layer.slot,
          src: `layers/separated/${layer.slot}.png`,
          width: layer.width,
          height: layer.height,
          pivot: layer.pivot,
          x: 0,
          y: 0,
          z: 0,
          zIndex: layer.zIndex,
          opacity: 1,
          visible: true
        }))
      ]
    };

    const { validateCharacterManifest } =
      await import('../../app/core/validate-character-manifest.js');
    const validation = validateCharacterManifest(updated);

    if (!validation.valid) {
      throw new Error(`Manifest doğrulanamadı: ${validation.errors.join('; ')}`);
    }

    await fs.writeFile(tempManifest, JSON.stringify(updated, null, 2) + '\n', {
      flag: 'wx'
    });
    await fs.rename(tempManifest, manifestPath);

    return {
      characterId,
      imported: prepared.length,
      rigStatus: updated.rig.status,
      version: updated.version
    };
  } catch (error) {
    await fs.rm(tempManifest, { force: true });
    await Promise.all(written.map(file => fs.rm(file, { force: true })));
    throw error;
  }
}
