import { validateScene, validateCharacter } from './validate-scene.js';

export function validateStory(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Hikâye verisi geçerli bir nesne olmalı.'] };
  }

  if (data.version !== '2.0') errors.push('Schema version 2.0 olmalı.');

  for (const field of ['title', 'topic', 'language']) {
    if (typeof data.project?.[field] !== 'string' || !data.project[field].trim()) {
      errors.push(`project.${field} zorunlu.`);
    }
  }

  if (!Number.isFinite(data.project?.duration) || data.project.duration < 720 || data.project.duration > 1080) {
    errors.push('Video süresi 12 ile 18 dakika arasında olmalı (720–1080 saniye).');
  }

  if (!Number.isInteger(data.project?.fps) || data.project.fps <= 0) {
    errors.push('project.fps pozitif bir tam sayı olmalı.');
  }

  for (const field of ['hook', 'synopsis', 'script', 'ending']) {
    if (typeof data.story?.[field] !== 'string') {
      errors.push(`story.${field} metin olmalı.`);
    }
  }

  for (const field of ['characters', 'scenes', 'voiceLines']) {
    if (!Array.isArray(data[field])) {
      errors.push(`${field} bir dizi olmalı.`);
    }
  }

  if (Array.isArray(data.scenes)) {
    const sceneIds = new Set();
    let sceneCursor = 0;
    data.scenes.forEach((scene, index) => {
      const result = validateScene(scene);
      result.errors.forEach(error => errors.push(`scenes[${index}]: ${error}`));
      if (typeof scene?.id === 'string') {
        if (sceneIds.has(scene.id)) errors.push(`scenes[${index}]: yinelenen sahne ID: ${scene.id}`);
        sceneIds.add(scene.id);
      }
      sceneCursor += Number(scene?.duration) || 0;
    });
    if (data.scenes.length && Number.isFinite(data.project?.duration) && sceneCursor !== data.project.duration) {
      errors.push(`Sahne süreleri toplamı ${sceneCursor} saniye; project.duration ${data.project.duration} saniye olmalı.`);
    }
  }

  if (Array.isArray(data.voiceLines)) {
    const voiceIds = new Set();
    const sceneStarts = new Map();
    let sceneCursor = 0;
    for (const scene of data.scenes || []) {
      sceneStarts.set(scene.id, sceneCursor);
      sceneCursor += Number(scene.duration) || 0;
    }
    data.voiceLines.forEach((line, index) => {
      if (!line || typeof line !== 'object' || Array.isArray(line)) {
        errors.push(`voiceLines[${index}] nesne olmalı.`);
        return;
      }
      if (typeof line.id !== 'string' || !/^[a-zA-Z0-9_-]{2,64}$/.test(line.id)) {
        errors.push(`voiceLines[${index}].id geçerli bir kimlik olmalı.`);
      } else if (voiceIds.has(line.id)) {
        errors.push(`voiceLines[${index}].id yinelenmemeli.`);
      } else voiceIds.add(line.id);
      if (typeof line.text !== 'string' || !line.text.trim()) errors.push(`voiceLines[${index}].text zorunlu.`);
      if (!Number.isFinite(line.start) || line.start < 0) errors.push(`voiceLines[${index}].start sıfır veya pozitif sayı olmalı.`);
      if (!Number.isFinite(line.end) || line.end <= line.start) errors.push(`voiceLines[${index}].end, start değerinden büyük olmalı.`);
      if (typeof line.speaker !== 'string' || !line.speaker.trim()) errors.push(`voiceLines[${index}].speaker zorunlu.`);
      if (typeof line.sceneId !== 'string' || !data.scenes?.some(scene => scene.id === line.sceneId)) {
        errors.push(`voiceLines[${index}].sceneId geçerli bir sahneye işaret etmeli.`);
      } else {
        const scene = data.scenes.find(item => item.id === line.sceneId);
        const start = sceneStarts.get(line.sceneId);
        if (Number.isFinite(line.start) && Number.isFinite(line.end) &&
          (line.start < start || line.end > start + Number(scene.duration))) {
          errors.push(`voiceLines[${index}] zamanları kendi sahnesinin zaman aralığında olmalı.`);
        }
      }
    });
  }

  const characterIds = new Set();

  if (Array.isArray(data.characters)) {
    data.characters.forEach((character, index) => {
      const result = validateCharacter(character);
      result.errors.forEach(error => errors.push(`characters[${index}]: ${error}`));

      if (typeof character?.id === 'string' && character.id.trim()) {
        if (characterIds.has(character.id)) {
          errors.push(`characters[${index}]: yinelenen karakter ID: ${character.id}`);
        }
        characterIds.add(character.id);
      }
    });
  }

  if (Array.isArray(data.scenes)) {
    data.scenes.forEach((scene, index) => {
      if (!Array.isArray(scene?.characters)) return;

      const sceneCharacterIds = new Set();

      scene.characters.forEach((characterId, characterIndex) => {
        if (typeof characterId !== 'string' || !characterId.trim()) {
          errors.push(`scenes[${index}].characters[${characterIndex}]: karakter ID metin olmalı.`);
          return;
        }

        if (!characterIds.has(characterId)) {
          errors.push(`scenes[${index}]: tanımlanmamış karakter ID: ${characterId}`);
        }

        if (sceneCharacterIds.has(characterId)) {
          errors.push(`scenes[${index}]: yinelenen sahne karakter ID: ${characterId}`);
        }

        sceneCharacterIds.add(characterId);
      });
    });
  }

  if (Array.isArray(data.voiceLines) && Array.isArray(data.characters)) {
    const knownSpeakers = new Set(['narrator', ...characterIds]);
    data.voiceLines.forEach((line, index) => {
      if (typeof line?.speaker === 'string' && !knownSpeakers.has(line.speaker)) {
        errors.push(`voiceLines[${index}].speaker tanımlanmamış karakter olamaz: ${line.speaker}`);
      }
    });
  }

  return { valid: errors.length === 0, errors };
}
