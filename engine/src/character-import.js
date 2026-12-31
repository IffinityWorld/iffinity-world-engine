import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { saveCharacter } from './character-library.js';

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../characters/library'
);

export async function importCharacterArtwork(characterId, sourcePath) {
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(characterId || '')) {
    throw new Error('[character-import] Invalid character ID.');
  }

  const source = path.resolve(sourcePath);
  const metadata = await sharp(source).metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error('[character-import] Invalid image.');
  }

  const extension = {
    png: '.png',
    webp: '.webp',
    jpeg: '.jpg'
  }[metadata.format];

  if (!extension) {
    throw new Error('[character-import] Unsupported image format.');
  }

  const folder = path.join(ROOT, characterId, 'layers', 'original');
  await fs.mkdir(folder, { recursive: true });

  const destination = path.join(folder, `reference${extension}`);
  await fs.copyFile(source, destination, fs.constants.COPYFILE_EXCL);

  return {
    characterId,
    source: destination,
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
    hasAlpha: Boolean(metadata.hasAlpha)
  };
}

export async function createCharacterFromArtwork(
  characterId,
  name,
  sourcePath,
  options = {}
) {
  if (!name?.trim()) throw new Error('Character name is required.');

  const imported = await importCharacterArtwork(characterId, sourcePath);

  const manifest = {
    schemaVersion: 1,
    id: characterId,
    name: name.trim(),
    version: 1,
    rig: {
      type: 'humanoid-v1',
      proportions: options.proportions || {}
    },
    canvas: {
      width: imported.width,
      height: imported.height,
      origin: 'center'
    },
    layers: [],
    animations: options.animations || ['idle', 'walk'],
    attachments: {},
    metadata: {
      source: 'original-artwork',
      originalFile: path.basename(imported.source),
      format: imported.format,
      hasAlpha: imported.hasAlpha,
      createdAt: new Date().toISOString(),
      notes: options.notes || ''
    }
  };

  try {
    await saveCharacter(manifest);
  } catch (error) {
    await fs.rm(imported.source, { force: true });
    throw error;
  }

  return { ...imported, manifest };
}
