function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function drawBackground(ctx, image, viewport, options = {}) {
  assert(ctx && typeof ctx.drawImage === 'function', 'Canvas context is required.');
  assert(image && image.width > 0 && image.height > 0, 'A loaded background image is required.');
  assert(viewport?.width > 0 && viewport?.height > 0, 'Valid viewport dimensions are required.');

  const fit = options.fit ?? 'cover';
  assert(['cover', 'contain', 'fill'].includes(fit), 'Invalid background fit mode.');

  const position = options.position ?? { x: 0.5, y: 0.5 };
  const px = position.x ?? 0.5;
  const py = position.y ?? 0.5;

  assert(px >= 0 && px <= 1 && py >= 0 && py <= 1, 'Position must be between 0 and 1.');

  const opacity = options.opacity ?? 1;
  assert(opacity >= 0 && opacity <= 1, 'Opacity must be between 0 and 1.');

  const vw = viewport.width;
  const vh = viewport.height;
  const iw = image.width;
  const ih = image.height;

  let x = 0;
  let y = 0;
  let width = vw;
  let height = vh;

  if (fit !== 'fill') {
    const scale = fit === 'cover'
      ? Math.max(vw / iw, vh / ih)
      : Math.min(vw / iw, vh / ih);

    width = iw * scale;
    height = ih * scale;
    x = (vw - width) * px;
    y = (vh - height) * py;
  }

  ctx.save();
  ctx.globalAlpha *= opacity;

  if (fit === 'cover') {
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    ctx.clip();
  }

  ctx.drawImage(image, x, y, width, height);
  ctx.restore();

  return { x, y, width, height };
}
