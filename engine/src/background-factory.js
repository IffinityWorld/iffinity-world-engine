function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function createBackgroundAsset(manifest, options = {}) {
  assert(manifest && typeof manifest === 'object', 'Background manifest is required.');
  assert(manifest.id && manifest.name, 'Background identity is required.');
  assert(manifest.image?.src, 'Background image source is required.');

  const width = manifest.canvas?.width;
  const height = manifest.canvas?.height;

  assert(Number.isFinite(width) && width > 0, 'Invalid background width.');
  assert(Number.isFinite(height) && height > 0, 'Invalid background height.');

  const fit = options.fit ?? 'cover';
  assert(['cover', 'contain', 'fill'].includes(fit), 'Invalid background fit mode.');

  const position = options.position ?? { x: 0.5, y: 0.5 };
  assert(
    Number.isFinite(position.x) && position.x >= 0 && position.x <= 1 &&
    Number.isFinite(position.y) && position.y >= 0 && position.y <= 1,
    'Background position must be between 0 and 1.'
  );

  const opacity = options.opacity ?? 1;
  assert(Number.isFinite(opacity) && opacity >= 0 && opacity <= 1,
    'Background opacity must be between 0 and 1.');

  return Object.freeze({
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    src: manifest.image.src,
    width,
    height,
    aspectRatio: width / height,
    fit,
    position: Object.freeze({ ...position }),
    opacity,
    metadata: manifest.metadata ?? {}
  });
}

export function resolveSceneBackground(background, sceneOptions = {}) {
  assert(background?.id && background?.src, 'A valid background asset is required.');

  return Object.freeze({
    backgroundId: background.id,
    src: background.src,
    fit: sceneOptions.fit ?? background.fit,
    position: Object.freeze({
      x: sceneOptions.position?.x ?? background.position.x,
      y: sceneOptions.position?.y ?? background.position.y
    }),
    opacity: sceneOptions.opacity ?? background.opacity
  });
}
