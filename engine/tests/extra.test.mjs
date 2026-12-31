import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/extra.js', import.meta.url), 'utf8');

test('yardimci karakterlerde turuncu vizor rengi kullanilmaz, uzuvlar siyahtir', () => {
  assert.doesNotMatch(src, /#FF8A00|#FFC107|visor\s*:/i);
  assert.match(src, /LIMB = '#1c1a1f'/);
});
