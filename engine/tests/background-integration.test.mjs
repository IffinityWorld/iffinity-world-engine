import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listBackgrounds, loadBackground } from '../src/background-library.js';
import { createBackgroundAsset, resolveSceneBackground } from '../src/background-factory.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = 'background-integration-test';

test('Arka plan kalıcı kütüphanede kayıtlı', async () => {
  const items = await listBackgrounds();
  assert.ok(items.some(item => item.id === id));
});

test('Manifest ve işlenmiş görsel okunabiliyor', async () => {
  const manifest = await loadBackground(id);
  assert.equal(manifest.id, id);
  assert.ok(manifest.canvas.width > 0 && manifest.canvas.height > 0);
  await fs.access(path.join(ROOT, 'backgrounds/library', id, 'processed/background.png'));
});

test('Arka plan sahneye aktarılabiliyor', async () => {
  const manifest = await loadBackground(id);
  const asset = createBackgroundAsset(manifest);
  const scene = resolveSceneBackground(asset);
  assert.equal(scene.backgroundId, id);
  assert.equal(scene.src, manifest.image.src);
});

test('Test hikâyesi kayıtlı arka planı kullanıyor', async () => {
  const story = JSON.parse(await fs.readFile(path.join(ROOT, 'stories/test-json/story.json'), 'utf8'));
  const ids = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (value.environment?.backgroundId) ids.push(value.environment.backgroundId);
    Object.values(value).forEach(visit);
  };
  visit(story);
  assert.ok(ids.includes(id));
});
