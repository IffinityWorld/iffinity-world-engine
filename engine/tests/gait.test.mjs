import test from 'node:test';
import assert from 'node:assert/strict';
import { walkSide, walkFront, DEFAULTS as o } from '../src/gait.js';

const N = 1000, frames = Array.from({ length: N }, (_, i) => walkSide(i / N));
const sides = ['left', 'right'];

test('kemik boylari korunur, ayak hedefe ulasir', () => {
  for (const f of frames) for (const s of sides) {
    const { knee, foot } = f[s].leg;
    assert.ok(Math.abs(Math.hypot(knee.x, knee.y - f.hipY) - o.thigh) < 1e-6);
    assert.ok(Math.abs(Math.hypot(foot.x - knee.x, foot.y - knee.y) - o.shin) < 1e-3);
  }
});
test('diz ters bukulmez, ayak zeminin altina inmez', () => {
  for (const f of frames) for (const s of sides) {
    assert.ok(f[s].leg.upper - f[s].leg.lower >= 0);
    assert.ok(f[s].leg.foot.y >= 0);
  }
});
test('en az bir ayak her an yerde', () => {
  for (const f of frames) assert.ok(f.left.leg.planted || f.right.leg.planted);
});
test('dongu boyunca sicrama yok', () => {
  for (let i = 0; i < N; i++) for (const s of sides) for (const k of ['upper', 'lower'])
    assert.ok(Math.abs(frames[(i+1)%N][s].leg[k] - frames[i][s].leg[k]) < 2);
});
test('on gorunuste cam silecegi donmesi yok', () => {
  for (let i = 0; i < 100; i++) for (const s of sides) {
    const f = walkFront(i / 100)[s];
    assert.equal(f.legAngle, 0); assert.equal(f.armAngle, 0);
  }
});
