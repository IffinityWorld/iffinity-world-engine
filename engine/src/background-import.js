import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { saveBackground } from './background-library.js';

const exec = promisify(execFile);
const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../backgrounds/library'
);
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

export async function createBackgroundFromArtwork(id, name, sourcePath, options = {}) {
  if (!ID_PATTERN.test(id)) throw new Error('Invalid background ID.');
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('A background name is required.');
  }

  const source = path.resolve(sourcePath);
  const { stdout } = await exec('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,pix_fmt',
    '-of', 'json', source
  ]);
  const stream = JSON.parse(stdout).streams?.[0];
  if (!stream?.width || !stream?.height) {
    throw new Error('Invalid background image dimensions.');
  }

  const extension = path.extname(source).slice(1).toLowerCase();
  if (!['png', 'webp', 'jpeg', 'jpg'].includes(extension)) {
    throw new Error('Unsupported background image format.');
  }

  const folder = path.join(ROOT, id);
  const originalFolder = path.join(folder, 'original');
  const processedFolder = path.join(folder, 'processed');
  const originalExtension = extension === 'jpeg' ? 'jpg' : extension;
  const originalPath = path.join(originalFolder, `source.${originalExtension}`);
  const processedPath = path.join(processedFolder, 'background.png');

  await fs.mkdir(ROOT, { recursive: true });
  await fs.mkdir(folder);
  try {
    await fs.mkdir(originalFolder);
    await fs.mkdir(processedFolder);
    await fs.copyFile(source, originalPath);
    await exec('ffmpeg', [
      '-y', '-i', source, '-frames:v', '1', '-update', '1', processedPath
    ]);

    const manifest = {
      schemaVersion: 1,
      id,
      name: name.trim(),
      version: 1,
      canvas: {
        width: stream.width,
        height: stream.height,
        aspectRatio: `${stream.width}:${stream.height}`
      },
      image: {
        src: 'processed/background.png',
        format: 'png'
      },
      metadata: {
        source: 'original-artwork',
        originalFile: `original/source.${originalExtension}`,
        originalFormat: extension,
        hasAlpha: stream.pix_fmt?.includes('a') ?? false,
        createdAt: new Date().toISOString(),
        tags: Array.isArray(options.tags) ? options.tags : [],
        notes: options.notes ?? ''
      }
    };

    const saved = await saveBackground(manifest);
    return {
      ...saved,
      width: stream.width,
      height: stream.height,
      originalPath,
      processedPath,
      manifest
    };
  } catch (error) {
    await fs.rm(folder, { recursive: true, force: true });
    throw error;
  }
}
