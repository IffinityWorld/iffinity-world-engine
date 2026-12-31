import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SUPPORTED_FORMATS = new Set(['png', 'webp', 'jpeg', 'jpg']);

export async function inspectCharacterImage(filePath) {
  const absolutePath = path.resolve(filePath);
  const stat = await fs.stat(absolutePath);

  if (!stat.isFile()) {
    throw new Error('[character-image] Source must be a file.');
  }

  const metadata = await sharp(absolutePath).metadata();

  if (!SUPPORTED_FORMATS.has(metadata.format)) {
    throw new Error(`[character-image] Unsupported format: ${metadata.format}`);
  }

  if (!metadata.width || !metadata.height) {
    throw new Error('[character-image] Invalid image dimensions.');
  }

  return {
    source: absolutePath,
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    channels: metadata.channels,
    hasAlpha: Boolean(metadata.hasAlpha),
    size: stat.size
  };
}

export async function createCharacterPng(sourcePath, outputPath) {
  const source = path.resolve(sourcePath);
  const output = path.resolve(outputPath);

  if (source === output) {
    throw new Error('[character-image] Source cannot be overwritten.');
  }

  const metadata = await inspectCharacterImage(source);

  await fs.mkdir(path.dirname(output), { recursive: true });

  await sharp(source)
    .png()
    .toFile(output);

  return {
    ...metadata,
    output,
    outputFormat: 'png'
  };
}
