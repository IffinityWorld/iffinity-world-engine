// Reusable 2D character rig, layered assets and animation clips.
// This module does not draw characters or modify the existing Stick renderer.

const TRANSFORM_KEYS = ['x', 'y', 'rotation', 'scaleX', 'scaleY', 'opacity'];
const DEFAULT_TRANSFORM = Object.freeze({
  x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1
});

function assert(condition, message) {
  if (!condition) throw new Error(`[rig] ${message}`);
}

function transform(value = {}) {
  return { ...DEFAULT_TRANSFORM, ...value };
}

export function defineRig({ id, parts, attachments = {} }) {
  assert(id && typeof id === 'string', 'Rig requires an id.');
  assert(Array.isArray(parts) && parts.length > 0, 'Rig requires parts.');

  const byId = new Map();

  for (const part of parts) {
    assert(part.id && typeof part.id === 'string', 'Every part requires an id.');
    assert(!byId.has(part.id), `Duplicate part: ${part.id}`);

    byId.set(part.id, {
      ...part,
      parent: part.parent ?? null,
      pivot: { x: 0, y: 0, ...(part.pivot || {}) },
      rest: transform(part.rest)
    });
  }

  for (const part of byId.values()) {
    if (part.parent !== null) {
      assert(byId.has(part.parent), `Unknown parent "${part.parent}" for "${part.id}".`);
    }
  }

  const order = [];
  const visiting = new Set();
  const visited = new Set();

  function visit(id) {
    assert(!visiting.has(id), `Parent cycle detected at "${id}".`);
    if (visited.has(id)) return;

    visiting.add(id);
    const part = byId.get(id);
    if (part.parent) visit(part.parent);
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  }

  for (const id of byId.keys()) visit(id);

  for (const [name, attachment] of Object.entries(attachments)) {
    assert(byId.has(attachment.part), `Attachment "${name}" uses an unknown part.`);
  }

  return Object.freeze({
    id,
    parts: Object.freeze(Object.fromEntries(byId)),
    order: Object.freeze(order),
    attachments: Object.freeze({ ...attachments })
  });
}

export function defineCharacterAsset({
  id, name = id, rig, layers = [], metadata = {}
}) {
  assert(id && typeof id === 'string', 'Character asset requires an id.');
  assert(rig?.parts && rig?.order, 'Character asset requires a valid rig.');
  assert(Array.isArray(layers), 'Layers must be an array.');

  const normalizedLayers = layers.map((layer, index) => {
    assert(layer.id, `Layer ${index} requires an id.`);
    assert(layer.part && rig.parts[layer.part],
      `Layer "${layer.id}" references an unknown rig part.`);
    assert(layer.src, `Layer "${layer.id}" requires an image source.`);

    return Object.freeze({
      visible: true,
      opacity: 1,
      zIndex: index,
      anchor: { x: 0.5, y: 0.5 },
      ...layer
    });
  });

  return Object.freeze({
    id, name, rig,
    layers: Object.freeze(normalizedLayers),
    metadata: Object.freeze({ ...metadata })
  });
}

export function defineAnimationClip({
  id, duration, loop = true, tracks = []
}) {
  assert(id && typeof id === 'string', 'Animation clip requires an id.');
  assert(Number.isFinite(duration) && duration > 0,
    'Animation duration must be greater than zero.');
  assert(Array.isArray(tracks), 'Animation tracks must be an array.');

  const normalizedTracks = tracks.map((track, index) => {
    assert(track.part, `Track ${index} requires a part.`);
    assert(TRANSFORM_KEYS.includes(track.property),
      `Unsupported animated property "${track.property}".`);
    assert(Array.isArray(track.keyframes) && track.keyframes.length > 0,
      `Track ${index} requires keyframes.`);

    const keyframes = track.keyframes
      .map(frame => {
        assert(Number.isFinite(frame.time), 'Keyframe time must be numeric.');
        assert(Number.isFinite(frame.value), 'Keyframe value must be numeric.');
        assert(frame.time >= 0 && frame.time <= duration,
          'Keyframe time is outside the clip duration.');
        return { ...frame };
      })
      .sort((a, b) => a.time - b.time);

    return Object.freeze({
      part: track.part,
      property: track.property,
      keyframes: Object.freeze(keyframes)
    });
  });

  return Object.freeze({
    id, duration, loop,
    tracks: Object.freeze(normalizedTracks)
  });
}

function ease(t, type) {
  if (type === 'smooth') return t * t * (3 - 2 * t);
  if (type === 'ease-in') return t * t;
  if (type === 'ease-out') return 1 - (1 - t) * (1 - t);
  return t;
}

function interpolate(a, b, t, property) {
  let delta = b - a;

  if (property === 'rotation') {
    delta = ((delta + Math.PI) % (Math.PI * 2) + Math.PI * 2)
      % (Math.PI * 2) - Math.PI;
  }

  return a + delta * t;
}

function sampleTrack(track, time) {
  const frames = track.keyframes;

  if (time <= frames[0].time) return frames[0].value;
  if (time >= frames[frames.length - 1].time) {
    return frames[frames.length - 1].value;
  }

  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];

    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time;
      const progress = span === 0 ? 1 : (time - a.time) / span;
      const t = ease(progress, a.easing);

      return interpolate(a.value, b.value, t, track.property);
    }
  }

  return frames[frames.length - 1].value;
}

export function sampleAnimation(clip, time) {
  assert(clip?.tracks, 'A valid animation clip is required.');
  assert(Number.isFinite(time), 'Animation time must be numeric.');

  let t = time;

  if (clip.loop) {
    t = ((t % clip.duration) + clip.duration) % clip.duration;
  } else {
    t = Math.max(0, Math.min(clip.duration, t));
  }

  const pose = {};

  for (const track of clip.tracks) {
    pose[track.part] ||= {};
    pose[track.part][track.property] = sampleTrack(track, t);
  }

  return pose;
}

export function evaluateRig(rig, pose = {}) {
  assert(rig?.order && rig?.parts, 'A valid rig is required.');

  const world = {};

  for (const id of rig.order) {
    const part = rig.parts[id];
    const local = transform({
      ...part.rest,
      ...(pose[id] || {})
    });

    const parent = part.parent ? world[part.parent] : null;

    if (!parent) {
      world[id] = { ...local };
      continue;
    }

    const cos = Math.cos(parent.rotation);
    const sin = Math.sin(parent.rotation);
    const px = local.x * parent.scaleX;
    const py = local.y * parent.scaleY;

    world[id] = {
      x: parent.x + px * cos - py * sin,
      y: parent.y + px * sin + py * cos,
      rotation: parent.rotation + local.rotation,
      scaleX: parent.scaleX * local.scaleX,
      scaleY: parent.scaleY * local.scaleY,
      opacity: parent.opacity * local.opacity
    };
  }

  return world;
}

// Deterministic animation player for a layered character rig.
// update(time) always evaluates from the supplied timeline time.
export function createRigPlayer(rig, clips = []) {
  assert(rig?.parts && rig?.order, 'A valid rig is required.');

  const clipMap = new Map();
  for (const clip of clips) {
    assert(clip?.id && Array.isArray(clip.tracks), 'Invalid animation clip.');
    for (const track of clip.tracks) {
      assert(rig.parts[track.part],
        `Clip "${clip.id}" references unknown part "${track.part}".`);
    }
    assert(!clipMap.has(clip.id), `Duplicate clip "${clip.id}".`);
    clipMap.set(clip.id, clip);
  }

  let activeClip = null;
  let startTime = 0;
  let pausedAt = null;

  return {
    play(id, sceneTime = 0) {
      assert(clipMap.has(id), `Unknown animation clip "${id}".`);
      assert(Number.isFinite(sceneTime), 'Scene time must be numeric.');
      activeClip = clipMap.get(id);
      startTime = sceneTime;
      pausedAt = null;
      return this;
    },

    pause(sceneTime) {
      assert(Number.isFinite(sceneTime), 'Scene time must be numeric.');
      if (activeClip && pausedAt === null) pausedAt = sceneTime;
      return this;
    },

    resume(sceneTime) {
      assert(Number.isFinite(sceneTime), 'Scene time must be numeric.');
      if (activeClip && pausedAt !== null) {
        startTime += sceneTime - pausedAt;
        pausedAt = null;
      }
      return this;
    },

    stop() {
      activeClip = null;
      pausedAt = null;
      return this;
    },

    update(sceneTime) {
      assert(Number.isFinite(sceneTime), 'Scene time must be numeric.');

      const pose = {};
      for (const id of rig.order) {
        pose[id] = { ...rig.parts[id].rest };
      }

      if (!activeClip) return evaluateRig(rig, pose);

      const effectiveTime = pausedAt === null ? sceneTime : pausedAt;
      const elapsed = Math.max(0, effectiveTime - startTime);
      const animated = sampleAnimation(activeClip, elapsed);

      for (const [partId, values] of Object.entries(animated)) {
        pose[partId] = { ...pose[partId], ...values };
      }

      return evaluateRig(rig, pose);
    },

    get currentClip() {
      return activeClip?.id || null;
    }
  };
}
