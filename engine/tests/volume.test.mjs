import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// volume.js 'three' ister (tarayicida importmap); saf islevleri kaynak metinden al.
const src = fs.readFileSync(new URL('../src/volume.js', import.meta.url), 'utf8');
const pick = src.slice(src.indexOf('export function distanceField'), src.indexOf('const flat =')).replace(/export /g, '');
const { distanceField, bulge } = new Function(`${pick}; return { distanceField, bulge };`)();

test('siluet disinda uzaklik 0, ortada en buyuk', () => {
  const a = new Uint8Array(25); for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) a[y * 5 + x] = 255;
  const d = distanceField(a, 5, 5);
  assert.equal(d[0], 0); assert.equal(d[6], 1); assert.equal(d[12], 2);
});
test('kabarma profili R ile sinirli ve artan', () => {
  assert.equal(bulge(0, 4), 0); assert.equal(bulge(4, 4), 4); assert.equal(bulge(99, 4), 4); assert.ok(bulge(1, 4) < bulge(2, 4));
});
