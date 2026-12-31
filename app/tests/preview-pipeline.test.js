import assert from 'node:assert/strict';
import test from 'node:test';
import { getVoiceLines, previewTimes, studioPaths, voiceManifest } from '../core/preview-pipeline.js';
import { getPiperConfig, piperCommand } from '../core/local-tts.js';

const story = {
  scenes: [
    { id: 'scene-1', duration: 10, narration: 'First line.' },
    { id: 'scene-2', duration: 20, narration: 'Second line.' }
  ],
  voiceLines: [
    { id: 'L01', start: 1, end: 3, text: 'First line.', speaker: 'narrator', sceneId: 'scene-1' }
  ]
};

test('voice lines normalize and preserve speaker text', () => {
  assert.deepEqual(getVoiceLines(story)[0], {
    id: 'L01', start: 1, end: 3, text: 'First line.', speaker: 'narrator', sceneId: 'scene-1'
  });
  assert.equal(voiceManifest(story)[0].kim, 'anlatici');
});

test('legacy cue pairs retain scene narration for recording', () => {
  const lines = getVoiceLines({ scenes: story.scenes, voiceLines: [['L01', 1]] });
  assert.equal(lines[0].text, 'First line.');
  assert.equal(lines[0].sceneId, 'scene-1');
});

test('narration-only stories get line records at scene starts', () => {
  const lines = getVoiceLines({ scenes: story.scenes, voiceLines: [] });
  assert.deepEqual(lines.map(line => [line.id, line.start, line.text]), [
    ['L001', 0, 'First line.'], ['L002', 10, 'Second line.']
  ]);
});

test('preview sampling stays within the scene timeline and caps contact sheets', () => {
  assert.deepEqual(previewTimes(story), [5, 20]);
  const many = { scenes: Array.from({ length: 20 }, (_, i) => ({ duration: 1 })) };
  assert.equal(previewTimes(many).length, 12);
});

test('studio paths use a safe project-owned directory', () => {
  const paths = studioPaths('/tmp/ifverse-test', '11223344-5566-7788-99aa-bbccddeeff00');
  assert.equal(paths.id, 'studio-1122334455667788');
  assert.ok(paths.story.startsWith('/tmp/ifverse-test/stories/studio-'));
  assert.equal(paths.voiceLines, '/tmp/ifverse-test/stories/studio-1122334455667788/voice/satir');
  assert.throws(() => studioPaths('/tmp/ifverse-test', '../../outside'));
});

test('Piper stays unavailable until a local runtime and sidecar model exist', () => {
  const config = getPiperConfig({
    appDir: '/ifverse/app',
    env: { PATH: '', PIPER_COMMAND: '/local/piper', PIPER_MODEL: '/local/en.onnx' },
    exists: file => ['/local/en.onnx', '/local/en.onnx.json', '/local/piper'].includes(file)
  });
  assert.equal(config.available, true);
  const command = piperCommand(config, '/tmp/line.wav', 'Hello there.');
  assert.equal(command.command, '/local/piper');
  assert.deepEqual(command.args, ['--model', '/local/en.onnx', '--output_file', '/tmp/line.wav']);
  assert.equal(command.input, 'Hello there.\n');
});
