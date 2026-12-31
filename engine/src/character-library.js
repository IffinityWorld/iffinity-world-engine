import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../characters/library');

function validateId(id) {
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id || '')) {
    throw new Error('[character-library] Invalid character id.');
  }
  return id;
}

export async function listCharacters() {
  await fs.mkdir(ROOT, { recursive: true });
  const entries = await fs.readdir(ROOT, { withFileTypes: true });
  const result = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const folder = path.join(ROOT, entry.name);
    const manifestPath = path.join(folder, 'character.json');
    const modernManifestPath = path.join(folder, 'manifest.json');

    try {
      let manifest;
      try {
        manifest = JSON.parse(await fs.readFile(modernManifestPath, 'utf8'));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      }
      result.push({
        id: manifest.id,
        name: manifest.name,
        version: manifest.version
      });
    } catch {
      // Ignore incomplete character folders.
    }
  }

  return result;
}

export async function saveCharacter(manifest) {
  const id = validateId(manifest?.id);
  if (!manifest.name || !Number.isInteger(manifest.version) || manifest.version < 1) {
    throw new Error('[character-library] Name and positive version are required.');
  }

  await fs.mkdir(ROOT, { recursive: true });

  const folder = path.join(ROOT, id);
  const manifestPath = path.join(folder, 'character.json');
  const modernManifestPath = path.join(folder, 'manifest.json');

  for (const existingPath of [manifestPath, modernManifestPath]) {
    try {
      await fs.access(existingPath);
      throw new Error(`Character "${id}" already exists. Create a new version explicitly.`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  await fs.mkdir(path.join(folder, 'layers', 'original'), { recursive: true });
  await fs.mkdir(path.join(folder, 'layers', 'separated'), { recursive: true });

  const temporaryPath = `${manifestPath}.tmp`;
  await fs.writeFile(temporaryPath, JSON.stringify(manifest, null, 2), 'utf8');
  await fs.rename(temporaryPath, manifestPath);

  return { id, folder, manifestPath };
}

export async function loadCharacter(id) {
  validateId(id);
  const folder = path.join(ROOT, id);
  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(path.join(folder, 'manifest.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    manifest = JSON.parse(await fs.readFile(path.join(folder, 'character.json'), 'utf8'));
  }

  if (manifest.id !== id) {
    throw new Error('[character-library] Manifest id does not match folder.');
  }

  return manifest;
}
