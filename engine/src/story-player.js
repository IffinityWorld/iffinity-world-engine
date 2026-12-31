import * as THREE from 'three';
import { card, imageCard } from './layer.js';
import { Stick, walk, POSE } from './stick.js';
import { defineRig, defineCharacterAsset } from './rig.js';
import { createHumanoidAnimations, filterAnimationsForRig } from './character-animations.js';
import { createAnimatedRigCharacter } from './rig-renderer.js';
import { createLibraryCharacter } from './library-character-loader.js';
import { CamPath } from './camera.js';
import { BARS, tightAt } from './bars.js';

const vec = (v, d) => Array.isArray(v) && v.length === 3 ? v : d;
const hex = (v, d) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d;


function createCharacterReferenceViews(parent, libraryId, scale = 1, names = ['front', 'side', 'back']) {
  const views = {};
  for (const view of names) {
    views[view] = imageCard(
      parent, 2.55 * scale, 6.8 * scale,
      `/api/characters/${libraryId}/references/${view}/image`,
      { pos: [0, 0, 0], fit: 'contain', order: 20, transparent: true }
    );
  }
  return views;
}

function getCharacterView(detail) {
  const raw = String(
    detail.view ?? detail.facing ?? detail.orientation ?? detail.direction ?? 'front'
  ).toLowerCase();
  if (raw.includes('back') || raw.includes('rear') || raw.includes('behind')) return 'back';
  if (raw.includes('side') || raw.includes('profile') || raw === 'left' || raw === 'right') return 'side';
  return 'front';
}

const MAIN_RIG_SCALE = 2.68 / 405;
const MAIN_RIG = defineRig({
  id: 'main-character-rig',
  parts: [
    { id: 'torso' },
    { id: 'head', parent: 'torso', rest: { x: -17 * MAIN_RIG_SCALE, y: 180 * MAIN_RIG_SCALE } },

    { id: 'leftUpperLeg', parent: 'torso', rest: { x: -61 * MAIN_RIG_SCALE, y: -132 * MAIN_RIG_SCALE } },
    { id: 'leftLowerLeg', parent: 'leftUpperLeg', rest: { x: 0, y: -133 * MAIN_RIG_SCALE } },
    { id: 'rightUpperLeg', parent: 'torso', rest: { x: 52 * MAIN_RIG_SCALE, y: -132 * MAIN_RIG_SCALE } },
    { id: 'rightLowerLeg', parent: 'rightUpperLeg', rest: { x: 0, y: -133 * MAIN_RIG_SCALE } },

    { id: 'leftUpperArm', parent: 'torso', rest: { x: -63 * MAIN_RIG_SCALE, y: 111 * MAIN_RIG_SCALE } },
    { id: 'leftForearm', parent: 'leftUpperArm', rest: { x: -31 * MAIN_RIG_SCALE, y: -77 * MAIN_RIG_SCALE } },
    { id: 'rightUpperArm', parent: 'torso', rest: { x: 74 * MAIN_RIG_SCALE, y: 111 * MAIN_RIG_SCALE } },
    { id: 'rightForearm', parent: 'rightUpperArm', rest: { x: 33 * MAIN_RIG_SCALE, y: -77 * MAIN_RIG_SCALE } },

    { id: 'leftHand', parent: 'leftForearm', rest: { x: 2 * MAIN_RIG_SCALE, y: -130 * MAIN_RIG_SCALE } },
    { id: 'rightHand', parent: 'rightForearm', rest: { x: -24 * MAIN_RIG_SCALE, y: -130 * MAIN_RIG_SCALE } },
    { id: 'leftFoot', parent: 'leftLowerLeg', rest: { x: -41 * MAIN_RIG_SCALE, y: -132 * MAIN_RIG_SCALE } },
    { id: 'rightFoot', parent: 'rightLowerLeg', rest: { x: 41 * MAIN_RIG_SCALE, y: -132 * MAIN_RIG_SCALE } }
  ]
});

const MAIN_LAYER_DEFINITIONS = [
  ['01_back_left_leg_upper', 'leftUpperLeg', 79, 157, 51, 12, 1],
  ['01_back_left_leg_lower', 'leftLowerLeg', 79, 144, 51, 12, 1.1],
  ['02_back_right_leg_upper', 'rightUpperLeg', 79, 157, 52, 12, 2],
  ['02_back_right_leg_lower', 'rightLowerLeg', 79, 144, 52, 12, 2.1],

  ['03_back_left_arm_upper', 'leftUpperArm', 146, 107, 103, 18, 3],
  ['03_back_left_arm_lower', 'leftForearm', 146, 142, 72, 12, 3.1],
  ['04_back_right_arm_upper', 'rightUpperArm', 144, 107, 42, 18, 4],
  ['04_back_right_arm_lower', 'rightForearm', 144, 142, 75, 12, 4.1],

  ['05_torso', 'torso', 223, 320, 111, 160, 5],
  ['06_head', 'head', 380, 326, 190, 290, 6],
  ['07_front_left_hand', 'leftHand', 94, 120, 47, 10, 7],
  ['08_front_right_hand', 'rightHand', 94, 120, 47, 10, 8],
  ['09_front_left_foot', 'leftFoot', 145, 82, 72, 9, 9],
  ['10_front_right_foot', 'rightFoot', 145, 82, 73, 9, 10]
];

export function buildMainCharacterAsset() {
  return defineCharacterAsset({
    id: 'character_001',
    name: 'Main Protagonist',
    rig: MAIN_RIG,
    layers: MAIN_LAYER_DEFINITIONS.map(([file, part, width, height, pivotX, pivotY, zIndex]) => ({
      id: file,
      part,
      src: `/characters/${file}.png`,
      width: width * MAIN_RIG_SCALE,
      height: height * MAIN_RIG_SCALE,
      pivot: { x: pivotX * MAIN_RIG_SCALE, y: pivotY * MAIN_RIG_SCALE },
      z: zIndex * 0.001,
      zIndex
    }))
  });
}

function makeBackground(parent, env, index, pixelDensity = 100) {
  // Studio stories carry the matcher result beside the visual description.
  // Keep the older explicit environment.backgroundId form working as well.
  const backgroundId = env.backgroundId || env.background?.id || env.backgroundAssignment?.backgroundId;

  if (backgroundId) {
    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(backgroundId)) {
      throw new Error(`Invalid background ID: ${backgroundId}`);
    }

    const position = env.backgroundPosition || {};
    return imageCard(
      parent,
      60,
      33.75,
      `/backgrounds/library/${backgroundId}/processed/background.png`,
      {
        pos: [0, 2.2, -8],
        order: -100,
        px: pixelDensity,
        fit: env.backgroundFit || 'cover',
        position: {
          x: Number.isFinite(position.x) ? position.x : 0.5,
          y: Number.isFinite(position.y) ? position.y : 0.5
        },
        opacity: Number.isFinite(env.backgroundOpacity) ? env.backgroundOpacity : 1
      }
    );
  }

  const sky = hex(env.skyColor || env.sky, index % 2 ? '#182538' : '#26364a');
  const ground = hex(env.groundColor, '#292b31');
  const horizon = Math.max(.1, Math.min(.9, Number(env.horizon) || .38));
  return card(parent, 60, 33.75, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sky);
    grad.addColorStop(horizon, '#59606a');
    grad.addColorStop(1, ground);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const y = h * horizon;
    const setting = String(env.setting || '').toLowerCase();
    if (setting === 'interior') {
      g.fillStyle = '#211c2b';
      g.fillRect(0, h * .12, w, h * .72);
      g.fillStyle = '#f2b26c';
      g.shadowColor = '#f2a35f'; g.shadowBlur = 44;
      g.fillRect(w * .77, h * .34, w * .045, h * .25);
      g.shadowBlur = 0;
      g.fillStyle = '#121522';
      g.fillRect(w * .08, h * .17, w * .34, h * .43);
      g.fillStyle = 'rgba(131,155,190,.65)';
      g.fillRect(w * .095, h * .185, w * .31, h * .39);
      g.strokeStyle = '#2c2230'; g.lineWidth = Math.max(6, w * .012);
      g.strokeRect(w * .08, h * .17, w * .34, h * .43);
      g.beginPath(); g.moveTo(w * .25, h * .18); g.lineTo(w * .25, h * .6); g.moveTo(w * .09, h * .39); g.lineTo(w * .41, h * .39); g.stroke();
      g.fillStyle = '#44313a'; g.fillRect(0, h * .82, w, h * .18);
      g.fillStyle = '#16131d'; g.fillRect(w * .48, h * .66, w * .2, h * .08);
      g.fillRect(w * .51, h * .72, w * .025, h * .16); g.fillRect(w * .64, h * .72, w * .025, h * .16);
      return;
    }

    g.fillStyle = 'rgba(8,10,16,.65)';
    for (let i = 0; i < 15; i++) {
      const bw = w * (.035 + (i % 4) * .016);
      const bh = h * (.12 + ((i * 7) % 9) * .032);
      const x = i * w / 14 - bw / 2;
      g.fillStyle = ['#1b2132', '#242335', '#20283a'][i % 3];
      g.fillRect(x, y - bh, bw, bh);
      if (setting === 'street') {
        for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
          if ((i + row + col) % 3 === 0) continue;
          g.fillStyle = (i + row + col) % 4 === 0 ? 'rgba(255,189,119,.86)' : 'rgba(124,150,187,.42)';
          g.fillRect(x + bw * (.13 + col * .27), y - bh + h * (.018 + row * .042), bw * .14, h * .022);
        }
      }
    }
    g.fillStyle = ground;
    g.fillRect(0, y, w, h - y);
    if (setting === 'street') {
      const glow = g.createRadialGradient(w * .5, y, 0, w * .5, y, w * .4);
      glow.addColorStop(0, 'rgba(255,172,105,.2)'); glow.addColorStop(1, 'rgba(255,172,105,0)');
      g.fillStyle = glow; g.fillRect(0, y - h * .22, w, h * .55);
      g.fillStyle = '#37313a'; g.fillRect(0, h * .72, w, h * .08);
      g.fillStyle = '#22232d'; g.fillRect(0, h * .8, w, h * .2);
      g.fillStyle = 'rgba(235,204,168,.62)';
      for (let i = 0; i < 5; i++) g.fillRect(w * (.1 + i * .2), h * .91, w * .085, h * .012);
      for (const x of [w * .12, w * .88]) {
        g.strokeStyle = '#171a24'; g.lineWidth = Math.max(5, w * .006);
        g.beginPath(); g.moveTo(x, h * .29); g.lineTo(x, h * .75); g.lineTo(x + w * .035, h * .75); g.stroke();
        g.fillStyle = 'rgba(255,185,111,.95)'; g.shadowColor = '#ffc17a'; g.shadowBlur = 28;
        g.beginPath(); g.ellipse(x + w * .035, h * .29, w * .024, h * .012, 0, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      }
    }
    if (setting === 'rooftop') {
      g.fillStyle = 'rgba(20,19,30,.82)';
      g.fillRect(0, y - h * .02, w, h * .12);
      for (let i = 0; i < 13; i++) {
        const x = i * w / 12;
        g.fillRect(x, y - h * (.08 + (i % 3) * .035), w * .035, h * (.08 + (i % 3) * .035));
      }
      g.strokeStyle = '#252331'; g.lineWidth = Math.max(5, h * .012);
      g.beginPath(); g.moveTo(0, y - h * .13); g.lineTo(w, y - h * .13); g.stroke();
      for (let i = 0; i < 15; i++) { const x = i * w / 14; g.beginPath(); g.moveTo(x, y - h * .13); g.lineTo(x, y - h * .035); g.stroke(); }
      g.fillStyle = '#302637'; g.fillRect(0, h * .82, w, h * .18);
    }
  }, { pos: [0, 2.2, -8], order: -100, px: pixelDensity });
}

function makePose(action, time) {
  const type = typeof action === 'string' ? action : action?.type || action?.action || 'stand';
  const phase = time * Math.PI * 2;

  if (type === 'walk' || type === 'run')
    return walk(-time * (type === 'run' ? 2.1 : 1.15), type === 'run' ? 1.3 : 1);

  if (type === 'wave') return {
    ...POSE.stand,
    arms: [[-65 + 5 * Math.sin(phase * 1.5), 35 + 24 * Math.sin(phase * 2.5)], [-8, -4]],
    lean: 1.5 * Math.sin(phase)
  };

  if (type === 'talk') return {
    ...POSE.stand,
    arms: [
      [-18 + 9 * Math.sin(phase * 1.7), 12 + 13 * Math.sin(phase * 1.7)],
      [18 + 9 * Math.sin(phase * 1.7 + 1), -12 + 13 * Math.sin(phase * 1.7 + 1)]
    ],
    head: 3 * Math.sin(phase * 0.8),
    lean: 1.8 * Math.sin(phase * 1.1)
  };

  if (type === 'surprised') {
    const pulse = Math.max(0, Math.sin(Math.min(time, 0.7) / 0.7 * Math.PI));
    return {
      ...POSE.stand,
      arms: [[-75 - 5 * pulse, 25], [75 + 5 * pulse, -25]],
      head: -8 * pulse,
      hipY: 0.035 * pulse
    };
  }

  if (type === 'sit') return { ...POSE.stand, sit: 1 };

  if (type === 'idle' || type === 'stand') return {
    ...POSE.stand,
    hipY: 0.012 * Math.sin(phase * 0.35),
    lean: 1.1 * Math.sin(phase * 0.22),
    head: 0.8 * Math.sin(phase * 0.18)
  };

  return { ...POSE.stand, ...(typeof action === 'object' ? action?.pose || action : {}) };
}

export function createStory(data, ctx) {
  const scenes = data.scenes || [];
  const fps = data.project?.fps || 24;
  const duration = data.project?.duration || scenes.reduce((n, s) => n + Number(s.duration || 0), 0);
  const starts = [];
  let total = 0;
  for (const s of scenes) {
    starts.push(total);
    total += Number(s.duration) || 0;
  }
  const voiceLines = (data.voiceLines || []).map((line, index) => {
    if (Array.isArray(line)) return [String(line[0] || `L${String(index + 1).padStart(3, '0')}`), Number(line[1]) || 0];
    return [String(line.id || `L${String(index + 1).padStart(3, '0')}`), Number(line.start ?? line.t) || 0];
  });

  const figures = new Map();
  const rigAnimation = new Map();
  const backgrounds = [];
  const rigReady = [];
  let cameraPath;
  let tightSpans = [];

  async function setup() {
    scenes.forEach((s, i) => {
      backgrounds.push(makeBackground(ctx.scene, {
        ...(s.visual || {}),
        ...(s.environment || {}),
        backgroundAssignment: s.backgroundAssignment
      }, i, ctx.preview ? 24 : 100));
    });

    for (const c of data.characters || []) {
      const a = c.appearance || c.visual || {};
      const id = c.id || c.name;
      if (id === 'character_001' || id === 'alex') {
        const mainAsset = buildMainCharacterAsset();
        const mainClips = filterAnimationsForRig(
          Object.values(createHumanoidAnimations()),
          mainAsset.rig
        );
        const figure = createAnimatedRigCharacter(
          ctx.scene, mainAsset, mainClips, { unit: 1, z: 0 }
        );
        figure.viewCards = createCharacterReferenceViews(
          ctx.scene, 'character_001', 1, ['side', 'back']
        );
        figures.set(id, figure);
        rigAnimation.set(id, null);
        rigReady.push(
          figure.ready,
          ...Object.values(figure.viewCards).map(view => view.userData.imageReady)
        );
        continue;
      }
      const profile = [
        a.age, a.description, a.visualDescription,
        c.description, c.visualDescription, c.role
      ].filter(Boolean).join(' ').toLowerCase();
      const requestedHeight = Number(a.height);
      const child = /child|kid|toddler|boy|girl|young/.test(profile) ||
        (Number.isFinite(requestedHeight) && requestedHeight > 0 && requestedHeight < 1.35);
      const scale = child ? 0.78 : 1;
      const libraryId = a.libraryId || c.libraryId || (id === 'character_002' || id === 'maya' ? 'character_002' : id === 'eli' || id === 'character_003' ? 'character_003' : null);
      if (!libraryId) {
        console.warn(`Karakter görseli kütüphanede bulunamadı: ${id}`);
        continue;
      }
      try {
        const response = await fetch(`/api/characters/${libraryId}/manifest`, { cache: 'no-store' });
        if (response.ok) {
          const manifest = await response.json();
          const riggedFigure = createLibraryCharacter(ctx.scene, manifest, { unit: 1, z: 0 });
          if (riggedFigure) {
            figures.set(id, riggedFigure);
            rigAnimation.set(id, null);
            rigReady.push(riggedFigure.ready);
            continue;
          }
        }
      } catch (error) {
        console.warn(`Rig karakter yüklenemedi (${libraryId}); sprite kullanılacak:`, error);
      }

      const views = createCharacterReferenceViews(ctx.scene, libraryId, scale);
      const figure = views.front;
      figure.userData.viewCards = views;
      figure.userData.studioSprite = true;
      figure.userData.libraryId = libraryId;
      rigReady.push(...Object.values(views).map(view => view.userData.imageReady));
      figures.set(id, figure);
    }

    tightSpans = data.production?.tightSpans || data.tightSpans || scenes.flatMap((s, i) => s.camera?.tight ? [[starts[i], starts[i] + Number(s.duration || 0)]] : []);
    const keys = scenes.map((s, i) => {
      const c = s.camera || {};
      const authoredKey = Array.isArray(c.path) ? c.path[0] || {} : {};
      return {
        t: starts[i],
        pos: vec(c.pos || c.position || authoredKey.pos, [0, 3.2, 15]),
        look: vec(c.look || c.lookAt || authoredKey.look, [0, 2.2, 0]),
        fov: Number(c.fov || authoredKey.fov) || 35,
        move: i ? c.move || authoredKey.move || 'glide' : 'cut',
        dur: Number(c.transitionDuration) || 1.2,
        push: Number(c.push) || (String(c.movement || '').toLowerCase().includes('push') ? 1.6 : String(c.movement || '').toLowerCase().includes('pull') ? -1.2 : 0),
        drift: vec(c.drift, [0, 0, 0])
      };
    });
    if (!keys.length) keys.push({ t: 0, pos: [0, 3.2, 15], look: [0, 2.2, 0], fov: 35 });
    cameraPath = new CamPath(keys, { fps });
    for (const k of data.production?.cameraKicks || data.cameraKicks || []) cameraPath.kick(Number(k.t) || 0, Number(k.amp) || 1);
    ctx.fps = fps;
    await Promise.all(rigReady);
  }

  function frame(t) {
    const time = Math.max(0, Math.min(duration, t));
    let index = Math.max(0, scenes.length - 1);
    for (let i = 0; i < scenes.length; i++) {
      if (time < starts[i] + Number(scenes[i].duration || 0)) {
        index = i;
        break;
      }
    }

    const s = scenes[index] || {};
    const localTime = Math.max(0, time - (starts[index] || 0));
    backgrounds.forEach((b, i) => { b.visible = i === index; });

    for (const [id, figure] of figures) {
      const entry = (s.characters || []).find(x =>
        (typeof x === 'string' ? x : x.id || x.characterId) === id
      );
      if (!entry) {
        if (figure.root) figure.setVisible(false);
        else if (figure.userData?.studioSprite) figure.visible = false;
        else figure.mesh.visible = false;
        continue;
      }

      if (!figure.root && !figure.userData?.studioSprite) figure.mesh.visible = true;
      const authoredDetail = typeof entry === 'string' ? {} : entry;
      const actionDetail = (s.characterActions || []).find(item => (item.characterId || item.id) === id);
      const storyAction = (s.actions || []).find(item =>
        (item.characterIds || item.characters || []).includes(id)
      );
      const description = String(storyAction?.description || '').toLowerCase();
      const inferredAction = /walk|run|approach|move toward|leave|escape/.test(description) ? 'walk'
        : /wave|greet/.test(description) ? 'wave'
          : /speak|talk|tell|explain|ask|announce|coordinate|argue|reply/.test(description) ? 'talk'
            : /reach|stop|catch|hold|lift|grab|bend|rescue|collapse|shock|surpris|realiz|discover|react/.test(description) ? 'surprised'
              : 'idle';
      const detail = actionDetail
        ? { ...authoredDetail, ...actionDetail }
        : { ...authoredDetail, action: inferredAction };
      const p = detail.position || detail;
      const action = detail.action || 'stand';
      const characterView = getCharacterView(detail);
      const facingFlip = detail.flip ?? String(detail.facing || detail.direction || '').toLowerCase().includes('left');
      if (figure.userData?.studioSprite) {
        const castIndex = (s.characters || []).findIndex(x =>
          (typeof x === 'string' ? x : x.id || x.characterId) === id
        );
        const spreadX = castIndex < 0 ? 0 : (castIndex - ((s.characters || []).length - 1) / 2) * 2.2;
        const actionType = typeof action === 'string' ? action : action?.type || action?.action;
        let x = Number.isFinite(Number(p.x)) ? Number(p.x) : spreadX;
        const phase = localTime * Math.PI * 2;
        if (actionType === 'walk' || actionType === 'run') {
          x += Math.sin(localTime * (actionType === 'run' ? 1.6 : 1.05)) * .45;
        }
        const bob = actionType === 'talk' ? Math.sin(phase * 1.3) * .045
          : actionType === 'surprised' ? Math.max(0, Math.sin(Math.min(localTime, .8) / .8 * Math.PI)) * .12
            : actionType === 'wave' ? Math.sin(phase) * .08
              : Math.sin(phase * .25) * .018;
        const views = figure.userData.viewCards || { front: figure };
        const activeView = views[characterView] || views.front || figure;
        for (const view of Object.values(views)) view.visible = view === activeView;
        activeView.position.set(x, (Number(p.y) || 0) + bob, Number(p.z) || 0);
        activeView.rotation.z = actionType === 'talk' ? Math.sin(phase * .65) * .012 : 0;
        activeView.scale.x = facingFlip ? -1 : 1;
        activeView.scale.y = actionType === 'talk' ? 1 + Math.max(0, Math.sin(phase * 1.3)) * .008 : 1;
        continue;
      }
      if (figure.root) {
        const viewCards = figure.viewCards || {};
        for (const view of Object.values(viewCards)) view.visible = false;
        const alternateView = viewCards[characterView];
        if (alternateView) {
          figure.setVisible(false);
          const castIndex = (s.characters || []).findIndex(x =>
            (typeof x === 'string' ? x : x.id || x.characterId) === id
          );
          const spreadX = castIndex < 0 ? 0 : (castIndex - ((s.characters || []).length - 1) / 2) * 2.2;
          alternateView.position.set(
            Number.isFinite(Number(p.x)) ? Number(p.x) : spreadX,
            Number(p.y) || 0,
            Number(p.z) || 0
          );
          alternateView.scale.x = facingFlip ? -1 : 1;
          alternateView.visible = true;
          continue;
        }
        const requested = typeof action === 'string' ? action : action?.type || action?.action;
        const clip = ['walk', 'run', 'talk', 'wave', 'surprised'].includes(requested) ? (requested === 'run' ? 'walk' : requested) : 'idle';
        if (rigAnimation.get(id) !== clip) {
          figure.play(clip, 0);
          rigAnimation.set(id, clip);
        }
        const castIndex = (s.characters || []).findIndex(x =>
          (typeof x === 'string' ? x : x.id || x.characterId) === id
        );
        const spreadX = castIndex < 0 ? 0 : (castIndex - ((s.characters || []).length - 1) / 2) * 2.2;
        const x = Number.isFinite(Number(p.x)) ? Number(p.x) : spreadX;
        figure.root.position.set(x, Number(p.y) || 0, Number(p.z) || 0);
        figure.root.scale.x = detail.flip ? -1 : 1;
        figure.setVisible(true);
        figure.update(localTime);
        continue;
      }
      const pose = makePose(action, localTime);

      // Story generation uses compact character ID lists. Spread those
      // characters across the frame so the generated film is readable even
      // when the screenplay does not include renderer-specific coordinates.
      const castIndex = (s.characters || []).findIndex(x =>
        (typeof x === 'string' ? x : x.id || x.characterId) === id
      );
      const spreadX = castIndex < 0 ? 0 : (castIndex - ((s.characters || []).length - 1) / 2) * 2.2;
      let x = Number.isFinite(Number(p.x)) ? Number(p.x) : spreadX;
      let y = Number(p.y) || 0;
      let z = Number(p.z) || 0;
      const actionType = typeof action === 'string' ? action : action?.type || action?.action;
      if ((actionType === 'walk' || actionType === 'run') && Number(s.duration) > 0) {
        for (let nextIndex = index + 1; nextIndex < scenes.length; nextIndex++) {
          const nextEntry = (scenes[nextIndex].characters || []).find(item =>
            (typeof item === 'string' ? item : item.id || item.characterId) === id
          );
          if (!nextEntry) continue;
          const nextDetail = typeof nextEntry === 'string' ? {} : nextEntry;
          const nextPosition = nextDetail.position || nextDetail;
          const progress = Math.max(0, Math.min(1, localTime / Number(s.duration)));
          const eased = progress * progress * (3 - 2 * progress);
          x += ((Number(nextPosition.x) || 0) - x) * eased;
          y += ((Number(nextPosition.y) || 0) - y) * eased;
          z += ((Number(nextPosition.z) || 0) - z) * eased;
          break;
        }
      }
      figure.at(x, y, z, !!detail.flip);
      const expression = detail.expression || detail.face || {};
      figure.set(pose, typeof expression === 'string' ? { expr: expression } : expression);
    }

    const camera = cameraPath.apply(ctx.cam, time);
    const tight = Math.max(tightAt(time, tightSpans, fps), s.camera?.tight ? 1 : 0);
    return {
      bars: BARS.rest,
      barsTight: BARS.tight,
      ...(s.visual?.look || s.look || {}),
      tight,
      sceneIndex: index,
      camera
    };
  }

  function overlay(g, t) {
    const index = starts.findIndex((start, i) =>
      t >= start && t < start + Number(scenes[i].duration || 0)
    );
    const s = scenes[index];
    if (!s) return;
    const caption = s.visual?.caption || s.title;
    if (caption) {
      g.save();
      g.font = '600 34px Arial';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.shadowColor = '#000';
      g.shadowBlur = 8;
      g.fillText(String(caption), 960, 970, 1600);
      g.restore();
    }
  }

  return {
    setup,
    frame,
    overlay,
    DUR: duration,
    FPS: fps,
    NAME: data.project?.title || data.story?.title || 'generated-story',
    CUES: data.production?.cues || [],
    LINES: voiceLines
  };
}
