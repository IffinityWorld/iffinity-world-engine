import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../backgrounds/library'
);

function validateId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) {
    throw new Error('Invalid background ID.');
  }
}

export async function listBackgrounds() {
  await fs.mkdir(ROOT, { recursive: true });
  const entries = await fs.readdir(ROOT, { withFileTypes: true });
  const backgrounds = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const manifest = await loadBackground(entry.name);
      backgrounds.push({
        id: manifest.id,
        name: manifest.name,
        version: manifest.version
      });
    } catch {
      // Ignore incomplete or invalid folders.
    }
  }

  return backgrounds.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveBackground(manifest) {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('A background manifest is required.');
  }

  validateId(manifest.id);

  if (typeof manifest.name !== 'string' || !manifest.name.trim()) {
    throw new Error('A background name is required.');
  }

  if (!Number.isInteger(manifest.version) || manifest.version < 1) {
    throw new Error('Background version must be a positive integer.');
  }

  const width = manifest.canvas?.width;
  const height = manifest.canvas?.height;

  if (!Number.isInteger(width) || width < 1 ||
      !Number.isInteger(height) || height < 1) {
    throw new Error('Valid canvas dimensions are required.');
  }

  if (!manifest.image?.src) {
    throw new Error('A background image source is required.');
  }

  const folder = path.join(ROOT, manifest.id);
  const manifestPath = path.join(folder, 'background.json');

  await fs.mkdir(ROOT, { recursive: true });

  try {
    await fs.access(manifestPath);
    throw new Error(`Background "${manifest.id}" already exists.`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  await fs.mkdir(path.join(folder, 'original'), { recursive: true });
  await fs.mkdir(path.join(folder, 'processed'), { recursive: true });

  const temporary = `${manifestPath}.${process.pid}.tmp`;

  try {
    await fs.writeFile(temporary, JSON.stringify(manifest, null, 2), {
      flag: 'wx'
    });
    await fs.rename(temporary, manifestPath);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    await fs.rm(folder, { recursive: true, force: true });
    throw error;
  }

  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    folder
  };
}

export async function loadBackground(id) {
  validateId(id);

  const manifestPath = path.join(ROOT, id, 'background.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));

  if (manifest.id !== id) {
    throw new Error('Background manifest ID mismatch.');
  }

  return manifest;
}
