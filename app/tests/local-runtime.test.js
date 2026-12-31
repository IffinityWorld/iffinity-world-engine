import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LOCAL_MODEL, isLocalModelInstalled, parsePullRecord, validateArchiveListing } from '../core/local-runtime.js';

test('default generation model is a local non-cloud English model tag', () => {
  assert.equal(DEFAULT_LOCAL_MODEL, 'llama3.2:3b');
  assert.equal(isLocalModelInstalled([{ name: 'llama3.2:3b' }]), true);
  assert.equal(isLocalModelInstalled([{ name: 'llama3.2:3b-cloud' }]), false);
  assert.equal(isLocalModelInstalled([{ name: 'llama3.2:1b' }]), false);
});

test('official Ollama archive listing rejects path traversal', () => {
  assert.deepEqual(validateArchiveListing('./bin/ollama\n./lib/ollama/cpu\n'), ['./bin/ollama', './lib/ollama/cpu']);
  assert.throws(() => validateArchiveListing('../outside'), /güvenli olmayan/i);
  assert.throws(() => validateArchiveListing('/tmp/outside'), /güvenli olmayan/i);
  assert.throws(() => validateArchiveListing('C:\\outside'), /güvenli olmayan/i);
});

test('Ollama streamed pull status reports bounded progress and errors', () => {
  assert.deepEqual(parsePullRecord('{"status":"downloading","completed":9,"total":10}'), {
    status: 'downloading', progress: 90, complete: false
  });
  assert.equal(parsePullRecord('{"status":"success"}').complete, true);
  assert.throws(() => parsePullRecord('{"error":"download failed"}'), /download failed/);
});
