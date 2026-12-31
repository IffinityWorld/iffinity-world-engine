import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraState } from '../src/director.js';

test('ust uste binen gecislerde kamera sicramaz', () => {
  const shots = [{ t: 0, x: 0, y: 1, d: 9 }, { t: 2, x: 4, y: 1, d: 4, ease: 1.5 }, { t: 2.6, x: -3, y: 2, d: 8, ease: 1.5 }];
  let prev = cameraState(shots, 0);
  for (let t = 1 / 24; t < 5; t += 1 / 24) { const c = cameraState(shots, t); assert.ok(Math.abs(c.x - prev.x) < .7 && Math.abs(c.d - prev.d) < .6, `sicrama t=${t}`); prev = c; }
  assert.ok(Math.abs(prev.x + 3) < .01);
});
