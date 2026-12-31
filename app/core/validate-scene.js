const isObject = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isString = value => typeof value === 'string';

const isFiniteNumber = value =>
  typeof value === 'number' && Number.isFinite(value);

const isStringArray = value =>
  Array.isArray(value) && value.every(item => isString(item));

function validateCamera(camera, errors) {
  if (!isObject(camera)) {
    errors.push('scene.camera zorunlu ve nesne olmalı.');
    return;
  }

  for (const field of ['shot', 'movement', 'angle']) {
    if (camera[field] !== undefined && !isString(camera[field])) {
      errors.push(`scene.camera.${field} metin olmalı.`);
    }
  }

  if (camera.shake !== undefined && !isFiniteNumber(camera.shake)) {
    errors.push('scene.camera.shake sayı olmalı.');
  }

  if (camera.path !== undefined) {
    if (!Array.isArray(camera.path)) {
      errors.push('scene.camera.path bir dizi olmalı.');
    } else {
      camera.path.forEach((key, index) => {
        if (!isObject(key)) {
          errors.push(`scene.camera.path[${index}] nesne olmalı.`);
          return;
        }

        if (!isFiniteNumber(key.t) || key.t < 0) {
          errors.push(`scene.camera.path[${index}].t sıfır veya pozitif sayı olmalı.`);
        }

        for (const field of ['pos', 'look']) {
          if (
            key[field] !== undefined &&
            (!Array.isArray(key[field]) ||
              key[field].length !== 3 ||
              !key[field].every(isFiniteNumber))
          ) {
            errors.push(`scene.camera.path[${index}].${field} üç sayılık dizi olmalı.`);
          }
        }

        for (const field of ['fov', 'push', 'dur']) {
          if (key[field] !== undefined && !isFiniteNumber(key[field])) {
            errors.push(`scene.camera.path[${index}].${field} sayı olmalı.`);
          }
        }

        if (
          key.move !== undefined &&
          !['glide', 'cut'].includes(key.move)
        ) {
          errors.push(`scene.camera.path[${index}].move glide veya cut olmalı.`);
        }

        if (
          key.drift !== undefined &&
          (!Array.isArray(key.drift) ||
            key.drift.length !== 3 ||
            !key.drift.every(isFiniteNumber))
        ) {
          errors.push(`scene.camera.path[${index}].drift üç sayılık dizi olmalı.`);
        }
      });
    }
  }
}

function validateVisual(visual, errors) {
  if (!isObject(visual)) {
    errors.push('scene.visual zorunlu ve nesne olmalı.');
    return;
  }

  for (const field of ['background', 'lighting', 'lightingProfile']) {
    if (visual[field] !== undefined && !isString(visual[field])) {
      errors.push(`scene.visual.${field} metin olmalı.`);
    }
  }

  if (
    visual.effects !== undefined &&
    !Array.isArray(visual.effects)
  ) {
    errors.push('scene.visual.effects bir dizi olmalı.');
  }

  if (visual.look !== undefined) {
    if (!isObject(visual.look)) {
      errors.push('scene.visual.look nesne olmalı.');
    } else {
      for (const [field, value] of Object.entries(visual.look)) {
        if (field === 'tight') {
          if (typeof value !== 'boolean') {
            errors.push('scene.visual.look.tight boolean olmalı.');
          }
        } else if (field === 'tint') {
          if (
            !Array.isArray(value) ||
            value.length !== 3 ||
            !value.every(isFiniteNumber)
          ) {
            errors.push('scene.visual.look.tint üç sayılık dizi olmalı.');
          }
        } else if (!isFiniteNumber(value)) {
          errors.push(`scene.visual.look.${field} sayı olmalı.`);
        }
      }
    }
  }
}

function validateBackgroundSpec(spec, errors) {
  if (spec === undefined) return;
  if (!isObject(spec)) {
    errors.push('scene.visual.backgroundSpec nesne olmalı.');
    return;
  }

  for (const field of [
    'environmentType', 'setting', 'timeOfDay', 'weather', 'season', 'mood'
  ]) {
    if (spec[field] !== undefined && !isString(spec[field])) {
      errors.push(`scene.visual.backgroundSpec.${field} metin olmalı.`);
    }
  }

  for (const field of ['visualKeywords', 'naturalPalette']) {
    if (spec[field] !== undefined && !isStringArray(spec[field])) {
      errors.push(`scene.visual.backgroundSpec.${field} metin dizisi olmalı.`);
    }
  }
}

function validateAudio(audio, errors) {
  if (!isObject(audio)) {
    errors.push('scene.audio zorunlu ve nesne olmalı.');
    return;
  }

  for (const field of ['ambience', 'music']) {
    if (audio[field] !== undefined && !isString(audio[field])) {
      errors.push(`scene.audio.${field} metin olmalı.`);
    }
  }

  for (const field of ['soundEffects', 'voiceLines']) {
    if (audio[field] !== undefined && !Array.isArray(audio[field])) {
      errors.push(`scene.audio.${field} bir dizi olmalı.`);
    }
  }
}

function validateActions(actions, errors) {
  if (!Array.isArray(actions)) {
    errors.push('scene.actions bir dizi olmalı.');
    return;
  }

  actions.forEach((action, index) => {
    if (!isObject(action)) {
      errors.push(`scene.actions[${index}] nesne olmalı.`);
      return;
    }

    for (const field of ['start', 'end', 't', 'duration']) {
      if (action[field] !== undefined && !isFiniteNumber(action[field])) {
        errors.push(`scene.actions[${index}].${field} sayı olmalı.`);
      }
    }

    if (
      isFiniteNumber(action.start) &&
      isFiniteNumber(action.end) &&
      action.end < action.start
    ) {
      errors.push(`scene.actions[${index}].end, start değerinden küçük olamaz.`);
    }
  });
}

export function validateScene(scene) {
  const errors = [];

  if (!isObject(scene)) {
    return { valid: false, errors: ['Sahne geçerli bir nesne olmalı.'] };
  }

  for (const field of ['id', 'title', 'location', 'atmosphere', 'narration']) {
    if (!isString(scene[field]) || !scene[field].trim()) {
      errors.push(`scene.${field} zorunlu.`);
    }
  }

  if (!isFiniteNumber(scene.duration) || scene.duration <= 0) {
    errors.push('scene.duration pozitif bir sayı olmalı.');
  }

  if (!Array.isArray(scene.characters)) {
    errors.push('scene.characters bir dizi olmalı.');
  }

  validateActions(scene.actions, errors);
  if (isObject(scene.visual)) {
    validateBackgroundSpec(scene.visual.backgroundSpec, errors);
  }
  validateCamera(scene.camera, errors);
  validateVisual(scene.visual, errors);
  validateAudio(scene.audio, errors);

  if (
    scene.environmentId !== undefined &&
    !isString(scene.environmentId)
  ) {
    errors.push('scene.environmentId metin olmalı.');
  }

  if (scene.transitions !== undefined) {
    if (!isObject(scene.transitions)) {
      errors.push('scene.transitions nesne olmalı.');
    } else if (
      scene.transitions.duration !== undefined &&
      (!isFiniteNumber(scene.transitions.duration) ||
        scene.transitions.duration < 0)
    ) {
      errors.push('scene.transitions.duration sıfır veya pozitif sayı olmalı.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateCharacter(character) {
  const errors = [];

  if (!isObject(character)) {
    return { valid: false, errors: ['Karakter geçerli bir nesne olmalı.'] };
  }

  for (const field of ['id', 'name', 'role']) {
    if (!isString(character[field]) || !character[field].trim()) {
      errors.push(`character.${field} zorunlu.`);
    }
  }

  if (!isObject(character.appearance)) {
    errors.push('character.appearance zorunlu ve nesne olmalı.');
  } else {
    const appearance = character.appearance;

    if (appearance.libraryId !== undefined &&
        (typeof appearance.libraryId !== 'string' ||
         !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(appearance.libraryId))) {
      errors.push('character.appearance.libraryId geçerli karakter kütüphane ID olmalı.');
    }

    for (const field of ['silhouette', 'clothing']) {
      if (appearance[field] !== undefined && !isString(appearance[field])) {
        errors.push(`character.appearance.${field} metin olmalı.`);
      }
    }

    if (
      appearance.height !== undefined &&
      (!isFiniteNumber(appearance.height) || appearance.height <= 0)
    ) {
      errors.push('character.appearance.height pozitif bir sayı olmalı.');
    }

    if (
      appearance.accessories !== undefined &&
      !isStringArray(appearance.accessories)
    ) {
      errors.push('character.appearance.accessories metin dizisi olmalı.');
    }

    for (const field of ['hood', 'hoodDark', 'hoodBack', 'strings', 'apron']) {
      if (
        appearance[field] !== undefined &&
        typeof appearance[field] !== 'boolean'
      ) {
        errors.push(`character.appearance.${field} boolean olmalı.`);
      }
    }

    if (
      appearance.hat !== undefined &&
      appearance.hat !== null &&
      !['beanie', 'toque', 'cap'].includes(appearance.hat)
    ) {
      errors.push('character.appearance.hat beanie, toque, cap veya null olmalı.');
    }
  }

  if (!isObject(character.voice)) {
    errors.push('character.voice zorunlu ve nesne olmalı.');
  } else {
    if (
      character.voice.language !== undefined &&
      !isString(character.voice.language)
    ) {
      errors.push('character.voice.language metin olmalı.');
    }

    if (
      character.voice.speed !== undefined &&
      (!isFiniteNumber(character.voice.speed) || character.voice.speed <= 0)
    ) {
      errors.push('character.voice.speed pozitif bir sayı olmalı.');
    }
  }

  return { valid: errors.length === 0, errors };
}
