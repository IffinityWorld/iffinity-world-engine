import {
  getBackground,
  getBackgroundLibrary
} from '../../engine/src/background-service.js';

const ENVIRONMENTS = {
  ocean: ['ocean', 'sea', 'underwater', 'marine', 'coast', 'beach'],
  forest: ['forest', 'woods', 'jungle', 'rainforest', 'woodland'],
  city: ['city', 'urban', 'street', 'downtown', 'skyscraper', 'metropolis'],
  desert: ['desert', 'dune', 'arid', 'sand', 'sahara'],
  space: ['space', 'galaxy', 'planet', 'cosmos', 'nebula', 'orbit'],
  interior: ['interior', 'room', 'house', 'home', 'hall', 'office'],
  underground: ['underground', 'cave', 'cavern', 'tunnel', 'subterranean'],
  mountain: ['mountain', 'alpine', 'peak', 'cliff', 'highland'],
  laboratory: ['laboratory', 'lab', 'research', 'science', 'experiment'],
  battlefield: ['battlefield', 'warzone', 'combat', 'military', 'battle']
};

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function words(value) {
  return new Set(normalize(value).split(/\s+/).filter(word => word.length > 2));
}

function getEnvironment(value) {
  const text = normalize(value);
  for (const [environment, synonyms] of Object.entries(ENVIRONMENTS)) {
    if (synonyms.some(word => text.includes(word))) return environment;
  }
  return '';
}

function sceneDescription(scene) {
  const spec = scene?.visual?.backgroundSpec ?? {};
  return {
    environment: getEnvironment(spec.environmentType || ''),
    keywords: [
      ...(spec.visualKeywords ?? []),
      spec.setting,
      scene?.location,
      scene?.visual?.background
    ].filter(Boolean),
    text: [
      spec.environmentType,
      spec.setting,
      spec.timeOfDay,
      spec.weather,
      spec.mood,
      ...(spec.visualKeywords ?? []),
      ...(spec.naturalPalette ?? []),
      scene?.location,
      scene?.visual?.background
    ].filter(Boolean).join(' ')
  };
}

function scoreBackground(scene, manifest) {
  const description = sceneDescription(scene);
  const metadata = manifest.metadata ?? {};
  const tags = metadata.tags ?? [];

  if (tags.some(tag => normalize(tag) === 'test')) return null;
  if (manifest.id?.includes('test')) return null;

  const backgroundText = [
    manifest.name,
    ...(tags),
    metadata.notes,
    metadata.environmentType,
    metadata.setting,
    ...(metadata.visualKeywords ?? [])
  ].filter(Boolean).join(' ');

  const backgroundEnvironment = getEnvironment(backgroundText);
  const sceneWords = words(description.text);
  const backgroundWords = words(backgroundText);

  let score = 0;
  const reasons = [];

  if (
    description.environment &&
    backgroundEnvironment === description.environment
  ) {
    score += 8;
    reasons.push(`Ortam türü eşleşiyor: ${description.environment}`);
  }

  let keywordMatches = 0;
  for (const keyword of description.keywords) {
    const keywordWords = words(keyword);
    if (
      keywordWords.size &&
      [...keywordWords].some(word => backgroundWords.has(word))
    ) {
      keywordMatches++;
    }
  }

  score += Math.min(keywordMatches, 4) * 2;
  if (keywordMatches) reasons.push(`${keywordMatches} görsel anahtar kelime eşleşmesi`);

  const sharedWords = [...sceneWords].filter(word => backgroundWords.has(word));
  score += Math.min(sharedWords.length, 5);

  return { score, reasons };
}

export async function matchBackgroundToScene(scene, options = {}) {
  const entries = options.library ?? await getBackgroundLibrary();
  const candidates = [];

  for (const entry of entries) {
    try {
      const manifest = await getBackground(entry.id);
      const result = scoreBackground(scene, manifest);
      if (!result) continue;

      candidates.push({
        id: manifest.id,
        name: manifest.name,
        score: result.score,
        reasons: result.reasons
      });
    } catch {
      // Ignore incomplete library entries.
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const minimumScore = options.minimumScore ?? 5;
  const best = candidates[0];

  if (!best || best.score < minimumScore) {
    return {
      sceneId: scene.id,
      status: 'needs-generation',
      backgroundId: null,
      score: best?.score ?? 0,
      reason: 'Kütüphanede yeterli anlamsal eşleşme bulunamadı.',
      generationSpec: scene.visual?.backgroundSpec ?? {}
    };
  }

  return {
    sceneId: scene.id,
    status: 'matched',
    backgroundId: best.id,
    backgroundName: best.name,
    score: best.score,
    reason: best.reasons.join('; ')
  };
}

export async function matchBackgroundsToScenes(scenes, options = {}) {
  const results = [];

  for (const scene of scenes ?? []) {
    results.push(await matchBackgroundToScene(scene, options));
  }

  return results;
}
