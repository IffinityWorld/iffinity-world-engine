import {
  listBackgrounds,
  loadBackground
} from './background-library.js';
import { createBackgroundFromArtwork } from './background-import.js';

export async function registerBackground(id, name, sourcePath, options = {}) {
  return createBackgroundFromArtwork(id, name, sourcePath, options);
}

export async function getBackground(id) {
  return loadBackground(id);
}

export async function getBackgroundLibrary() {
  return listBackgrounds();
}
