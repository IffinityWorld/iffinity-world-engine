import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plan, pickSet, pickCast, directLine } from '../src/autodirector.js';

const story = JSON.parse(fs.readFileSync(new URL('../../stories/studio-2b75ef69d10545aa/story.json', import.meta.url), 'utf8'));

test('her sahneye mekan atanir', () => {
  const sets = story.scenes.map(pickSet);
  assert.equal(sets[0], 'city'); assert.equal(sets[1], 'clinic'); assert.equal(sets[2], 'home'); assert.equal(sets[3], 'warehouse');
  assert.equal(sets[6], 'bridge'); assert.equal(sets[16], 'factory'); assert.equal(sets[19], 'courtyard');
});
test('metne uyan hareket ve cekim secilir', () => {
  const cast = pickCast(story.scenes[0]);
  const a = directLine('The crowd stared, and Alex stared at his own hand.', { cast, index: 4 });
  assert.equal(a.gesture, 'look'); assert.equal(a.shot, 'hands');
  const b = directLine('Help! Somebody, please!', { cast, who: 'eli', index: 1 });
  assert.equal(b.subject, 'eli'); assert.equal(b.shot, 'speaker');
});
test('plan sahneleri sirali ve kesintisiz verir', () => {
  const lines = story.scenes.map((s, i) => ({ id: s.id, scene: i, who: 'narrator', start: i * 10 + 1, end: i * 10 + 9, text: s.narration }));
  const p = plan(story, lines);
  assert.equal(p.length, 20);
  for (let i = 1; i < p.length; i++) assert.equal(p[i].start, p[i - 1].end);
});
