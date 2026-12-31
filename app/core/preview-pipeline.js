import path from 'node:path';

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{1,63}$/i;

export function studioStoryId(projectId) {
  const clean = String(projectId || '').replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{12,64}$/.test(clean)) throw new Error('Geçersiz proje kimliği.');
  return `studio-${clean.slice(0, 16)}`;
}

export function getVoiceLines(story) {
  const lines = Array.isArray(story?.voiceLines) ? story.voiceLines : [];
  const result = lines.map((line, index) => {
    if (Array.isArray(line)) {
      const start = Number(line[1]) || 0;
      let sceneStart = 0;
      const scene = (story?.scenes || []).find(item => {
        const found = start >= sceneStart && start < sceneStart + (Number(item.duration) || 0);
        sceneStart += Number(item.duration) || 0;
        return found;
      });
      return { id: String(line[0] || `L${String(index + 1).padStart(3, '0')}`), start, end: start + (Number(scene?.duration) || 1), text: String(scene?.narration || ''), speaker: 'narrator', sceneId: scene?.id };
    }
    return {
      id: String(line?.id || `L${String(index + 1).padStart(3, '0')}`),
      start: Number(line?.start ?? line?.t) || 0,
      text: String(line?.text || line?.line || ''),
      speaker: String(line?.speaker || line?.characterId || 'narrator'),
      sceneId: typeof line?.sceneId === 'string' ? line.sceneId : undefined,
      end: Number.isFinite(line?.end) ? line.end : undefined
    };
  });
  const seen = new Set();
  for (const line of result) {
    if (!SAFE_ID.test(line.id) || seen.has(line.id)) throw new Error(`Ses satırı kimliği geçersiz veya yinelenmiş: ${line.id}`);
    if (!Number.isFinite(line.start) || line.start < 0) throw new Error(`Ses satırı zamanı geçersiz: ${line.id}`);
    seen.add(line.id);
  }
  if (result.length) return result;

  let start = 0;
  return (story?.scenes || []).flatMap((scene, index) => {
    const text = String(scene.narration || '').trim();
    const duration = Number(scene.duration) || 0;
    const line = text ? [{ id: `L${String(index + 1).padStart(3, '0')}`, start, end: start + duration, text, speaker: 'narrator', sceneId: scene.id }] : [];
    start += duration;
    return line;
  });
}

export function voiceManifest(story) {
  return getVoiceLines(story).map(line => ({
    id: line.id,
    kim: /friend|arkadas/i.test(line.speaker || '') ? 'arkadas'
      : /protagonist|hero|sen/i.test(line.speaker || '') ? 'sen'
        : 'anlatici',
    text: line.text
  }));
}

export function studioPaths(repoRoot, projectId) {
  const id = studioStoryId(projectId);
  const root = path.resolve(repoRoot, 'stories', id);
  return {
    id,
    root,
    story: path.join(root, 'story.json'),
    audio: path.join(root, 'audio'),
    voice: path.join(root, 'voice'),
    // engine/audio/mix.py reads the WAV files from voice/satir/.
    voiceLines: path.join(root, 'voice', 'satir'),
    imageDrafts: path.join(root, 'image-drafts'),
    out: path.join(root, 'out')
  };
}

export function previewTimes(story, limit = 12) {
  const scenes = story?.scenes || [];
  const result = [];
  let start = 0;
  for (const scene of scenes) {
    const duration = Number(scene.duration) || 0;
    result.push(Number((start + duration / 2).toFixed(2)));
    start += duration;
  }
  if (result.length <= limit) return result;
  return Array.from({ length: limit }, (_, index) => result[Math.round(index * (result.length - 1) / (limit - 1))]);
}
