import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateCharacterManifest } from '../core/validate-character-manifest.js';

const manifest = JSON.parse(
  await readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../characters/manifests/character_001.json'), 'utf8')
);

assert.equal(validateCharacterManifest(manifest).valid, true);
console.log('VALID MANIFEST: PASSED');

const badColor = structuredClone(manifest);
badColor.identity.palette.hoodie[0] = 'purple';
assert.equal(validateCharacterManifest(badColor).valid, false);
console.log('INVALID HEX COLOR: PASSED');

const missingReference = structuredClone(manifest);
missingReference.references.pop();
assert.equal(validateCharacterManifest(missingReference).valid, false);
console.log('MISSING REFERENCE: PASSED');

const duplicateReference = structuredClone(manifest);
duplicateReference.references[1].id = duplicateReference.references[0].id;
assert.equal(validateCharacterManifest(duplicateReference).valid, false);
console.log('DUPLICATE REFERENCE ID: PASSED');

const unsafeLayer = structuredClone(manifest);
unsafeLayer.layers = [{
  slot: 'torso',
  src: '../outside.png',
  width: 1920,
  height: 1080
}];
assert.equal(validateCharacterManifest(unsafeLayer).valid, false);
console.log('UNSAFE LAYER PATH: PASSED');

const badCanvas = structuredClone(manifest);
badCanvas.canvas.width = -1;
assert.equal(validateCharacterManifest(badCanvas).valid, false);
console.log('INVALID CANVAS: PASSED');

const badOpacity = structuredClone(manifest);
badOpacity.layers = [{
  slot: 'torso',
  src: 'layers/separated/torso.png',
  width: 1920,
  height: 1080,
  opacity: 2
}];
assert.equal(validateCharacterManifest(badOpacity).valid, false);
console.log('INVALID LAYER OPACITY: PASSED');

assert.equal(validateCharacterManifest(null).valid, false);
console.log('INVALID ROOT: PASSED');

console.log('CHARACTER MANIFEST TESTS: ALL PASSED');
