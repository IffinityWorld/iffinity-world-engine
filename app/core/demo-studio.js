import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);

export function createDemoStory(topic) {
  const title = String(topic).trim().slice(0, 60);
  const characterIds = ['character_001', 'character_002'];
  const scenes = [
    ['scene_001', 'The impossible first moment', 'Quiet city street at night', 'A single impossible detail breaks the calm.', 'At 3:47 a.m., one small decision changes the shape of the night.',
      { skyColor: '#1e263e', groundColor: '#262332', setting: 'street', timeOfDay: 'night', camera: { pos: [-0.4, 2.5, 17], look: [0, 1.25, 0], fov: 40, move: 'cut', drift: [0.08, 0, 0], push: 0.18 },
        characterActions: [{ characterId: 'character_001', action: 'walk', position: { x: -1.65, y: 0, z: 0 }, expression: 'curious' }, { characterId: 'character_002', action: 'idle', position: { x: 2.1, y: 0, z: 0 }, expression: 'watchful' }] }],
    ['scene_002', 'Someone notices', 'Warmly lit apartment window', 'A familiar voice turns wonder into a personal question.', 'Across the room, a friend sees the evidence and asks what happened.',
      { skyColor: '#34293b', groundColor: '#33282b', setting: 'interior', timeOfDay: 'warm night', camera: { pos: [0.5, 2.4, 16], look: [0.3, 1.25, 0], fov: 40, move: 'glide', transitionDuration: 1.1, drift: [-0.08, 0, 0], push: 0.08 },
        characterActions: [{ characterId: 'character_001', action: 'talk', position: { x: -1.8, y: 0, z: 0 }, expression: 'concerned' }, { characterId: 'character_002', action: 'surprised', position: { x: 1.65, y: 0, z: 0 }, expression: 'surprised' }] }],
    ['scene_003', 'The choice that remains', 'Dawn above the rooftops', 'The spectacle gives way to an intimate choice.', 'When morning arrives, the real question is what this new life will cost.',
      { skyColor: '#d18470', groundColor: '#423848', setting: 'rooftop', timeOfDay: 'dawn', camera: { pos: [0, 2.3, 18], look: [0, 1.2, 0], fov: 38, move: 'glide', transitionDuration: 1.3, drift: [0.12, 0.02, 0], push: -0.07 },
        characterActions: [{ characterId: 'character_001', action: 'wave', position: { x: -1.8, y: 0, z: 0 }, expression: 'resolved' }, { characterId: 'character_002', action: 'talk', position: { x: 1.75, y: 0, z: 0 }, expression: 'warm' }] }]
  ].map(([id, sceneTitle, location, atmosphere, narration, stage], index) => ({
    id, title: sceneTitle, location, atmosphere, narration, duration: 240,
    characters: characterIds,
    actions: [{ start: 0, end: 240, description: narration }],
    characterActions: stage.characterActions,
    camera: { shot: index === 1 ? 'medium' : 'wide', movement: index === 2 ? 'slow pull' : 'gentle drift', angle: 'eye level', ...stage.camera },
    visual: { background: location, skyColor: stage.skyColor, groundColor: stage.groundColor, setting: stage.setting, timeOfDay: stage.timeOfDay, lighting: 'warm amber practical lights against cool blue night', effects: ['soft bloom', 'subtle film grain'] },
    audio: { ambience: 'quiet city night', music: 'restrained cinematic pulse', soundEffects: [], voiceLines: [] }
  }));
  const voiceLines = scenes.map((scene, index) => ({
    id: `L${String(index + 1).padStart(3, '0')}`, start: index * 240 + 1, end: index * 240 + 7,
    text: scene.narration, speaker: 'narrator', sceneId: scene.id
  }));
  return {
    version: '2.0',
    project: { title, topic: String(topic).trim(), language: 'en', duration: 720, fps: 24, aspectRatio: '16:9' },
    story: {
      hook: 'At 3:47 a.m., the whole city is asleep. You are not.',
      synopsis: `A cinematic demo story inspired by the topic: ${String(topic).trim()}`,
      script: scenes.map(scene => scene.narration).join('\n\n'),
      ending: 'By sunrise, the impossible has become a choice only you can make.'
    },
    characters: [
      { id: 'character_001', name: 'Alex', role: 'protagonist', personality: 'curious, empathetic, quietly determined', backstory: 'A young adult facing an unexpected change.', appearance: { silhouette: 'approved main reference identity; deep purple hoodie, orange visor and accent details; preserve approved front, side and back images', clothing: 'deep purple hoodie with orange visor', height: 1.75, accessories: ['orange visor'] }, voice: { language: 'en-US', speed: 1 } },
      { id: 'character_002', name: 'Maya', role: 'supporting friend', personality: 'observant, warm, gently direct', backstory: 'Alex’s close friend and first witness.', appearance: { silhouette: 'approved supporting reference identity; original green hood design and proportions; preserve approved front, side and back images', clothing: 'green hood', height: 1.68, accessories: [] }, voice: { language: 'en-US', speed: 1 } }
    ],
    scenes, voiceLines,
    production: { status: 'demo', visualStyle: 'ifverse-silhouette', renderEngine: 'threejs-ffmpeg', demo: true }
  };
}

export function makeDemoContactSheet(story, references = {}) {
  const cards = story.scenes.map((scene, index) => {
    const x = 56 + index * 608;
    const hue = [219, 232, 198][index % 3];
    const refTiles = (scene.characters || []).flatMap((characterId, characterIndex) => ['front', 'side', 'back'].map((view, viewIndex) => {
      const base64 = references?.[characterId]?.[view];
      const imageX = 44 + (characterIndex * 3 + viewIndex) * 76;
      const image = base64 ? `<image href="data:image/jpeg;base64,${base64}" x="${imageX}" y="48" width="70" height="170" preserveAspectRatio="xMidYMid meet"/>` : `<rect x="${imageX}" y="48" width="70" height="170" rx="4" fill="#13243a" stroke="#65758b"/>`;
      return `${image}<text x="${imageX + 35}" y="232" text-anchor="middle" fill="#d4ddeb" font-size="10" font-family="Arial">${esc(characterId)} · ${view}</text>`;
    })).join('');
    return `<g transform="translate(${x} 94)"><rect width="560" height="330" rx="20" fill="hsl(${hue} 34% 17%)" stroke="#d8a86d" stroke-width="2"/><text x="24" y="32" fill="#ffd69a" font-size="14" font-family="Arial">REFERENCE TURNAROUNDS · ${index + 1}</text>${refTiles}<text x="24" y="278" fill="#fff" font-size="22" font-family="Arial">${esc(scene.title)}</text><text x="24" y="307" fill="#c6d3e2" font-size="14" font-family="Arial">DEMO CARD · REFERENCE IMAGES UNCHANGED</text></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="520" viewBox="0 0 1920 520"><rect width="1920" height="520" fill="#07111f"/><text x="56" y="52" fill="#36d7d2" font-size="20" font-family="Arial" letter-spacing="5">IFVERSE · TECHNICAL DEMO</text>${cards}<text x="56" y="490" fill="#a8b7c8" font-size="16" font-family="Arial">Example-only scenes · not a visual-quality approval</text></svg>`;
}

export function createDemoWav({ seconds = 2, sampleRate = 16000, frequency = 220 } = {}) {
  const samples = Math.floor(seconds * sampleRate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    const envelope = Math.min(1, i / (sampleRate * 0.08), (samples - i) / (sampleRate * 0.08));
    const value = Math.sin((2 * Math.PI * frequency * i) / sampleRate) * Math.max(0, envelope) * 0.12;
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

export async function makeDemoFiles({ appDataDir, jobId, story, version = 1, render }) {
  const root = path.join(appDataDir, 'demo-media', jobId, `version-${version}`);
  const audioDir = path.join(root, 'audio');
  await mkdir(audioDir, { recursive: true });
  for (const [index, line] of (story.voiceLines || []).entries()) {
    await writeFile(path.join(audioDir, `${line.id}.wav`), createDemoWav({ seconds: 2, frequency: 196 + index * 37 }), { flag: 'wx' });
  }
  const mixPath = path.join(root, 'demo-mix.wav');
  await writeFile(mixPath, createDemoWav({ seconds: 4, frequency: 110 }), { flag: 'wx' });
  const videoPath = path.join(root, `video-preview-${version}.mp4`);
  await render({ mixPath, videoPath, title: story.project.title });
  return { root, audioDir, mixPath, videoPath };
}
