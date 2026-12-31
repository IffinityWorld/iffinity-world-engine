import {
  saveCharacter,
  loadCharacter,
  listCharacters
} from './character-library.js';

import { createCharacterFromManifest } from './character-factory.js';

export async function registerCharacter(manifest) {
  const saved = await saveCharacter(manifest);
  const character = createCharacterFromManifest(manifest);

  return {
    ...saved,
    character
  };
}

export async function getCharacter(id) {
  const manifest = await loadCharacter(id);
  return createCharacterFromManifest(manifest);
}

export async function getCharacterLibrary() {
  return listCharacters();
}
