import test from 'node:test';
import assert from 'node:assert/strict';
import { expressionAt, blinkAt, EXPRESSIONS } from '../src/expression.js';

test('ifade gecisi sicramaz ve hedefe ulasir', () => {
  const list = [[1, 'surprised'], [2, 'worried']];
  assert.deepEqual(expressionAt(list, 0.5), EXPRESSIONS.neutral);
  assert.deepEqual(expressionAt(list, 3), EXPRESSIONS.worried);
  for (let t = 0.9; t < 2.5; t += 1 / 24) assert.ok(Math.abs(expressionAt(list, t + 1 / 24).h - expressionAt(list, t).h) < 0.1);
});
test('goz kirpma 0..1 araliginda ve seyrek', () => {
  let shut = 0;
  for (let i = 0; i < 2400; i++) { const b = blinkAt(i / 24, 1); assert.ok(b >= 0 && b <= 1); if (b > 0.5) shut++; }
  assert.ok(shut > 0 && shut < 120);
});
