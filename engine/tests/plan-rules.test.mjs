import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePlan } from '../src/plan-rules.js';

const plan = JSON.parse(readFileSync(new URL('../../stories/you-10x/plan.json', import.meta.url)));
test('ornek plan kurallara uyar', () => assert.deepEqual(validatePlan(plan), []));
test('uzun cumle ve plansiz satir reddedilir', () => {
  const bad = structuredClone(plan);
  bad.beats[2].text = 'Alex has one single second to save the little boy from it.'; delete bad.beats[3].shot;
  const e = validatePlan(bad).join('\n');
  assert.match(e, /9 kelimeyi/); assert.match(e, /cekim plani yok/); assert.match(e, /"you"/);
});
