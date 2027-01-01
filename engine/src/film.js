// film.js : autodirector planini 3 boyutlu oynatan genel sahne motoru. Yeni hikaye icin kod yazmak gerekmez.
import * as THREE from 'three';
import { plan } from './autodirector.js';
import { cameraState } from './director.js';
import { expressionAt, blinkAt } from './expression.js';
import { createToon } from './toon.js';
import { createExtra, crowdSpec, DOCTOR, SKIN } from './extra.js';
import { volumize } from './volume.js';
import { loadFonts, drawTitle, CHANNEL_NAME } from './fonts.js';
import { BARS } from './bars.js';
import { ramp, ease, smoother, lerp, rng } from './layer.js';
import { rig, fxLayer } from './sets2d.js';
import * as SETS from './sets3d.js';
import { drawInsert, whip } from './inserts.js';

export const FPS = 24;
const SPECS = {
  doctor: DOCTOR,
  engineer: { skin: SKIN.brown, hair: 'short', hairColor: '#2b201c', top: '#6f7f93', vest: true, helmet: '#e7c23c', height: .95 },
  rescuer: { skin: SKIN.fair, hair: 'short', hairColor: '#5a3a28', top: '#3f5d6e', vest: true, helmet: '#c94a3a', height: .97 },
  director: { skin: SKIN.light, hair: 'short', hairColor: '#a9abb3', top: '#3e4656', tie: true, coat: true, height: .97 },
  father: { skin: SKIN.tan, hair: 'spiky', hairColor: '#3b3b42', top: '#7d8a5c', height: .94 },
  daughter: { skin: SKIN.tan, hair: 'bun', hairColor: '#2b201c', top: '#c07a6a', height: .64 },
  neighbor: { skin: SKIN.deep, hair: 'bob', hairColor: '#2b201c', top: '#8a9a7b', scarf: true, height: .9 },
};
const SLOT = { maya: 1.9, eli: -1.9, doctor: -3.0, engineer: 3.1, rescuer: -3.2, director: 2.1, father: 3.1, daughter: 4.2, neighbor: 1.8 };
const FACEY = { alex: 1.72, maya: 1.7, eli: 1.3 };
const CROWD = [[-5.2, -2.6], [-4.0, -3.1], [-2.7, -2.5], [2.9, -2.8], [4.4, -2.4]];
const INDOOR = new Set(['clinic', 'home', 'warehouse', 'office']);

export async function makeFilm(ctx, dir) {
  const base = `/stories/${dir}/`;
  const film = await (await fetch(base + 'film.json')).json();
  const story = await (await fetch(new URL(film.story, location.origin + base))).json();
  const T = await (await fetch(base + 'timeline.json')).json();
  const scenes = plan(story, T.lines), s = ctx.scene;
  await loadFonts();

  // mekanlar: her mekan+hava bir kez kurulur
  const sets = {};
  for (const sc of scenes) sc.car = sc.set === 'bridge' && sc.beats.some(b => /\bcar\b/i.test(b.text));
  for (const sc of scenes) {
    const key = sc.key = `${sc.set}:${sc.mood}`;
    if (sets[key]) continue;
    const name = sc.set;
    sets[key] = name === 'city' || name === 'media' ? SETS.city3d(s) : name === 'clinic' ? SETS.clinic3d(s) : SETS[name](s, sc.mood);
    sets[key].forEach(o => { o.visible = false; });
  }
  const bus = SETS.bus3d(s), testRig = rig(s), fx = fxLayer(s); fx.mesh.position.z = .34;
  const props = buildProps(s);

  const A = {};                                            // oyuncular
  for (const [i, id] of ['alex', 'eli', 'maya'].entries()) {
    const toon = await createToon(s, id, { order: 32 - i });
    A[id] = { toon, mesh: toon.mesh, vol: volumize(s, toon.mesh, { cols: 100, radius: id === 'eli' ? .17 : .2, rim: id === 'alex' ? '#ffd9a0' : '#dfe9f2' }) };
  }
  for (const [id, spec] of Object.entries(SPECS)) { const e = createExtra(s, spec, { order: 25 }); A[id] = { extra: e, mesh: e.mesh, vol: volumize(s, e.mesh, { cols: 64, radius: .16 }) }; }
  const crowd = CROWD.map((_, i) => { const e = createExtra(s, crowdSpec(i), { order: -20 + i }); return { extra: e, mesh: e.mesh, vol: volumize(s, e.mesh, { cols: 44, radius: .16 }) }; });
  const rigVol = volumize(s, testRig, { cols: 80, radius: .11, shadow: .2 });

  const beats = scenes.flatMap(sc => sc.beats);
  const sceneAt = t => scenes.findLast(sc => t >= sc.start) || scenes[0];
  const beatAt = (sc, t) => sc.beats.findLast(b => t >= b.start - .3) || sc.beats[0];

  // ---- otobus sahnesi (anlatimda "bus skidded" gecen sahne) ----
  const busScene = scenes.find(sc => /bus skid/i.test(sc.beats[0]?.text || ''));
  const HIT = busScene ? (() => { const b = busScene.beats.find(x => /caught/i.test(x.text)); return b ? b.start + 1.1 : Infinity; })() : Infinity;

  const place = (sc, id, t) => {                           // oyuncunun yeri
    const walkIn = 1 - ease(ramp(t, sc.start, sc.start + 2.4));
    if (id === 'alex') {
      if (sc === busScene) {
        const run = ramp(t, sc.beats[1].start, sc.beats[1].start + 1.9);
        return { x: lerp(-8.2, .6, run) - ease(ramp(t, HIT, HIT + 1.3)) * .9, moving: run > 0 && run < 1 };
      }
      if (sc.car) return { x: .45, moving: false };
      return { x: -.4 - walkIn * 2.6, moving: walkIn > .02 && walkIn < .98 };
    }
    if (id === 'daughter') { const b = sc.beats.find(x => /daughter/i.test(x.text)); const k = b ? ease(ramp(t, b.start, b.end)) : 0; return { x: lerp(6.5, 4.1, k), moving: k > 0 && k < 1 }; }
    let x = SLOT[id];
    if (sc.car) x = { eli: 2.25, maya: -1.7, engineer: 4.6, rescuer: -3.3 }[id] ?? x;
    if (id === 'eli' && sc === busScene) x = lerp(-1.6, -2.4, ease(ramp(t, HIT + 2, HIT + 4)));
    return { x, moving: false };
  };

  // ---- kamera cekimleri: her vurus icin bir cekim ----
  const SHOTS = [];
  // cekim plani: film.json "board": { "<cumle>": [ {at, insert | cam, sfx, crowd, whip} ] }
  const BOARD = [];
  for (const sc of scenes) for (const b of sc.beats) {
    const list = film.board?.[b.id]; if (!list) continue;
    const len = b.end - b.start + .45;
    list.forEach((d, i) => BOARD.push({ ...d, sc, b, t0: b.start - .1 + (d.at || 0) * len, t1: b.start - .1 + (list[i + 1]?.at ?? 1) * len }));
  }
  const dirAt = t => BOARD.find(d => t >= d.t0 && t < d.t1);
  const camX = (d, t) => d.cam.who?.startsWith('crowd') ? CROWD[+d.cam.who.slice(5)]?.[0] ?? 0 : d.cam.who ? place(d.sc, d.cam.who, t).x : 0;
  for (const sc of scenes) sc.beats.forEach((b, k) => {
    const board = BOARD.filter(d => d.b === b);
    if (board.length) {
      for (const d of board) if (d.cam) SHOTS.push({ t: d.t0, x: q => camX(d, q) + (d.cam.dx || 0), y: d.cam.y ?? 1.5, d: d.cam.d ?? 4, yaw: d.cam.yaw ?? 6, h: d.cam.h ?? .2, ease: 0, id: b.id });
      return;
    }
    // sakin kamera: ayni ozne ve jest yoksa aci yaklasik 9 sn degismez
    const last = SHOTS.at(-1);
    if (k > 0 && last?.sc === sc && last.sid === b.subject && !b.gesture && !['crowd', 'two'].includes(b.shot) && b.start - last.t < 9) return;
    const sid = b.subject, dirn = sid === 'alex' || SLOT[sid] < 0 ? 1 : -1;
    const at = id => t => place(sc, id, t).x;
    const sx = at(sid), fy = FACEY[sid] ?? 1.55, yaw = (k % 2 ? 1 : -1) * (6 + (k * 3) % 9);
    const add = (t, x, y, d, y_ = yaw, h = .25, e = 0) => SHOTS.push({ t, x, y, d, yaw: y_, h, ease: e, sc, sid });
    const t = k === 0 ? sc.start : b.start - .1, e = 0;   // zoom yerine temiz kesme
    const fit = (x0, d, tm) => {
      const who = [...new Set(['alex', ...sc.cast.main, ...sc.cast.extras])].filter(id => id !== sid).map(id => [place(sc, id, tm).x, -.35, 1]);
      if (sc.cast.crowd) CROWD.forEach(c => who.push([c[0], c[1], .12]));
      const me = place(sc, sid, tm).x, you = b.shot === 'two' ? place(sc, b.other, tm).x : me; let best = [1e9, x0, d];
      for (const f of [1, .92, 1.08, .85, 1.18]) for (let i = -14; i <= 14; i++) {
        const cx = x0 + i * .08, dd = d * f, half = z => (dd - z) * .51;
        let score = Math.abs(i) * .08 + Math.abs(f - 1) * 3 + (Math.max(Math.abs(me - cx), Math.abs(you - cx)) > half(0) - .55 ? 50 : 0);
        for (const [x, z, w] of who) if (Math.abs(Math.abs(x - cx) - half(z)) < .45) score += 10 * w;
        if (score < best[0]) best = [score, cx, dd];
      }
      return [best[1], best[2]];
    };
    const main = { wide: () => [sc.car ? .9 : .3, 1.45, 8.2], medium: () => [x => sx(x) + .5 * dirn, 1.4, 6.2], face: () => [x => sx(x) + .15 * dirn, fy - .1, 3.9],
      hands: () => [x => sx(x) + .3 * dirn, 1.52, 3.7], flex: () => [x => sx(x) + .55, 1.55, 4.1], speaker: () => [x => sx(x) + .2 * dirn, fy - .12, 4.2],
      low: () => [x => sx(x) + .6 * dirn, 1.35, 5.8], crowd: () => [sc.car ? .8 : -.2, 1.45, 7.8], prop: () => [x => sx(x) + .55 * dirn, 1.4, 4.9],
      two: () => { const o = at(b.other); return [x => (sx(x) + o(x)) / 2, 1.4, Math.min(8, 5.2 + Math.abs(SLOT[b.other] - (SLOT[sid] ?? -.4)) * .6)]; } }[b.shot]();
    if (!['crowd', 'wide'].includes(b.shot)) { const tm = lerp(b.start, b.end, .5), xf = main[0]; const [cx, dd] = fit(typeof xf === 'function' ? xf(tm) : xf, main[2], tm); const off = cx - (typeof xf === 'function' ? xf(tm) : xf); main[0] = typeof xf === 'function' ? q => xf(q) + off : cx; main[2] = dd; }
    add(t, main[0], main[1], main[2], yaw, b.shot === 'low' ? -.3 : .25, e);
  });
  // otobus sahnesinin acilisi: once cocuk ve otobus birlikte
  if (busScene) { const first = SHOTS.find(x => x.t === busScene.start); if (first) first.x = 1.0; }
  SHOTS.sort((p, q) => p.t - q.t);

  const tightSpans = [];
  for (const sc of scenes) for (const b of sc.beats) if (b.tight && b.who === 'narrator') tightSpans.push([b.start + .3, Math.min(b.end + .2, b.start + 6)]);
  const tightSoft = t => tightSpans.reduce((k, [a, z]) => Math.max(k, smoother(ramp(t, a, a + .6)) * (1 - smoother(ramp(t, z, z + .8)))), 0);

  const faces = {};                                        // ifade zaman cizelgesi
  for (const id of ['alex', 'eli', 'maya']) faces[id] = beats.map(b => {
    const mine = b.subject === id || (b.who === id);
    const react = b.expr === 'shocked' ? 'surprised' : b.expr === 'happy' ? 'happy' : b.expr === 'worried' ? 'worried' : 'neutral';
    let e = mine ? b.expr : react;
    if (id === 'eli' && /^help/i.test(b.text)) e = 'terrified';
    if (id === 'alex' && b.gesture === 'look') e = 'shocked';
    if (id === 'alex' && b.gesture === 'flex') e = 'proud';
    return [b.start - .1, e];
  });

  // kalabalik ve yardimci karakterlerin tepkisi: cumleye gore, herkes biraz farkli zamanda
  const react = (sc, b, t, i, force) => {
    const s = b.text.toLowerCase(), age = t - b.start - (i % 3) * .18, up = (a, z = 1e9) => smoother(ramp(age, a, a + .35)) * (1 - smoother(ramp(age, z, z + .35)));
    const pick = (list) => list[i % list.length];
    if (force) return { act: force === 'mix' ? pick(['gasp', 'phone', 'point', 'gasp', 'point']) : force, ak: up(0), expr: force === 'cheer' ? 'happy' : force === 'phone' || force === 'point' ? 'surprised' : 'scared' };
    if (sc === busScene && t >= busScene.beats[0].start && t < HIT + .3) return { act: pick(['gasp', 'point', 'flinch', 'gasp', 'point']), ak: smoother(ramp(t, sc.start + .8 + (i % 3) * .2, sc.start + 1.3 + (i % 3) * .2)), expr: 'scared' };
    if (sc === busScene && t >= HIT + .3) return { act: pick(['gasp', 'phone', 'point', 'phone', 'gasp']), ak: 1, expr: 'surprised' };
    if (/demanded|video|filmed|phones/.test(s)) return { act: 'phone', ak: up(.2), expr: 'surprised' };
    if (/hero|thanked|cheer|applau|safe(ly)?\b/.test(s)) return i % 2 && /blamed|others/.test(s) ? { act: 'point', ak: up(1.4), expr: 'angry' } : { act: 'cheer', ak: up(.3, 2.6), expr: 'happy' };
    if (/blamed|angry|accused/.test(s)) return { act: 'point', ak: up(.3), expr: 'angry' };
    if (/shift|shudder|snapped|buckl|collapsed|trembled|smoke|stop|dropped|fell/.test(s)) return { act: pick(['flinch', 'gasp']), ak: up(.4, 2.8), expr: 'scared' };
    if (/frightened|trapped|danger|sirens|afraid|terrified/.test(s)) return { act: 'gasp', ak: up(.5), expr: 'scared' };
    if (b.expr === 'shocked') return { act: pick(['gasp', 'point']), ak: up(.3), expr: 'surprised' };
    return { act: null, ak: 0, expr: b.expr === 'happy' ? 'happy' : b.expr === 'worried' ? 'worried' : 'neutral' };
  };

  function actors(sc, b, t) {
    const k = smoother(ramp(t, b.start - .1, b.start + .45)) * (1 - smoother(ramp(t, b.end - .1, b.end + .4)));
    const present = new Set([...sc.cast.main, ...sc.cast.extras]);
    for (const [id, a] of Object.entries(A)) {
      const on = present.has(id);
      if (a.toon) a.toon.setVisible(on); else a.extra.setVisible(on);
      if (!on) continue;
      const p = place(sc, id, t), speaking = b.who === id && t >= b.start && t < b.end;
      const mouth = speaking ? b.mouth[Math.floor((t - b.start) * FPS)] ?? 0 : 0;
      const z = id === 'alex' ? 0 : id === 'eli' && sc === busScene ? -.75 : id === 'eli' && sc.car ? -.85 : -.35;
      if (a.extra) {
        const talks = b.subject === id && t >= b.start && t < b.end;
        a.extra.set({ x: p.x, z, t: t + p.x, facing: p.x > 0 ? -1 : 1, blink: blinkAt(t, id.length), clipboard: id === 'doctor',
          lower: id === 'doctor' && /lowered/.test(b.text) ? ease(ramp(t, b.start + .3, b.start + 1.3)) : 0,
          mouth: talks ? Math.abs(Math.sin(t * 11)) * .45 : 0,
          ...(() => { const r = react(sc, b, t, id.length); if (talks || id === 'doctor') r.act = null; if (id === 'director') { const push = sc.beats.find(x => /offered/.test(x.text)); r.act = push && t >= push.start ? 'push' : null; r.ak = push ? ease(ramp(t, push.start + 1.2, push.start + 2.8)) : 0; r.expr = 'neutral'; } return r; })() });
        continue;
      }
      let gesture = null, armAngle = null;
      const hisGesture = id === 'alex' ? (b.subject === 'alex' ? b.gesture : null) : null;
      if (hisGesture && k > .03) gesture = { name: hisGesture, k };
      if (id === 'eli' && /^help/i.test(b.text) && k > .03) gesture = { name: 'panic', k };
      if (id === 'maya' && (b.who === 'maya' || /maya (coordinated|relayed)|radio/i.test(b.text)) && k > .03) gesture = { name: /radio/i.test(b.text) ? 'radio' : 'stop', k };
      if (sc === busScene && id === 'alex' && t >= HIT - .35 && t < HIT + 3 && !gesture) armAngle = -88 * ease(ramp(t, HIT - .35, HIT - .05));
      if (sc === busScene && id === 'alex' && t >= HIT - .3 && t < HIT + 2.2) gesture = null, armAngle = -88 * ease(ramp(t, HIT - .35, HIT - .05));
      const flip = id === 'alex' ? false : p.x > 0;
      a.toon.set({ x: p.x + (gesture?.name === 'panic' ? Math.sin(t * 43) * .012 : 0), z, t, flip, gesture, armAngle, walking: p.moving,
        phase: p.x / (a.toon.cycleLength * (sc === busScene ? 1.25 : 1)), lean: p.moving && sc === busScene ? .16 : 0, mouth,
        squash: speaking ? 1 + mouth * .015 : 1, expr: expressionAt(faces[id], t), blink: blinkAt(t, id.length) });
    }
    crowd.forEach((c, i) => {
      c.extra.setVisible(sc.cast.crowd);
      if (sc.cast.crowd) c.extra.set({ x: CROWD[i][0], z: CROWD[i][1], t: t + i, facing: CROWD[i][0] > 0 ? -1 : 1, blink: blinkAt(t, i + 3), ...react(sc, b, t, i, dirAt(t)?.crowd), y: Math.abs(Math.sin(t * 7 + i)) * (dirAt(t)?.crowd === 'cheer' ? .09 : 0) });
    });
  }

  function effects(sc, b, t) {
    const age = t - HIT, inRain = (sc.mood === 'rain' || sc.mood === 'storm') && !INDOOR.has(sc.set);
    fx.draw((g, X, Y, u) => {
      const r = rng(77);
      if (inRain) {
        const n = sc.mood === 'storm' ? 190 : 60, slant = sc.mood === 'storm' ? .13 : .045;
        g.strokeStyle = 'rgba(220,235,245,.4)'; g.lineWidth = 2.5; g.lineCap = 'round';
        for (let i = 0; i < n; i++) { const x = r() * 18 - 9, y = 6.5 - ((r() * 7 + t * (6 + r() * 4)) % 7); g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x - slant), Y(y - .22)); g.stroke(); }
      }
      if (/smoke|collapsed|dust|shudder|snapped/.test(b.text.toLowerCase()) || sc.set === 'factory' && sc.mood === 'night') {
        for (let i = 0; i < 26; i++) { const x = (r() * 14 - 7) + Math.sin(t * .4 + i) * .5, y = (r() * 3 + t * .18 * (r() + .4)) % 3.6; g.fillStyle = 'rgba(190,184,176,.1)'; g.beginPath(); g.arc(X(x), Y(y), u * (.05 + r() * .12), 0, 7); g.fill(); }
      }
      if (sc === busScene && age >= 0 && age < .6) {
        const k = age / .6; g.strokeStyle = '#eaf6ff'; g.lineWidth = 12 * (1 - k); g.beginPath(); g.ellipse(X(1.3), Y(1.3), u * (.1 + 1.6 * k), u * (.2 + 1.5 * k), 0, 0, 7); g.stroke();
        g.fillStyle = `rgba(255,246,194,${1 - k})`; for (let i = 0; i < 18; i++) { const a = r() * 7, d = u * (.2 + k * (1 + r())); g.beginPath(); g.arc(X(1.3) + Math.cos(a) * d, Y(1.3) + Math.sin(a) * d, 7 * (1 - k), 0, 7); g.fill(); }
      }
    });
  }

  function frame(t) {
    const sc = sceneAt(t), b = beatAt(sc, t), tight = tightSoft(t);
    for (const [key, objs] of Object.entries(sets)) objs.forEach(o => { o.visible = key === sc.key; });
    actors(sc, b, t);
    // otobus
    bus.visible = sc === busScene;
    if (bus.visible) {
      const k = ramp(t, sc.start + .6, HIT), front = t >= HIT ? 1.07 - ease(ramp(t, HIT, HIT + 1.3)) * .9 : lerp(6.0, 1.07, 1 - Math.pow(1 - k, 1.7));
      bus.position.set(front + 3.95, 1.98, 0);
    }
    const showRig = sc.set === 'clinic';
    testRig.visible = showRig;
    if (showRig) {
      const bend = sc.beats.find(x => /bent/i.test(x.text)), B = bend ? bend.start + 2.2 : 1e9;
      testRig.position.set(1.9, 2.0, -.15);
      testRig.userData.set({ load: ease(ramp(t, sc.start + 6, sc.start + 10)), bend: ease(ramp(t, B, B + .3)), lift: b.gesture === 'lift' ? ease(ramp(t, b.start, b.start + 1.4)) * .75 : 0 });
    }
    props.update(sc, b, t, place(sc, 'alex', t).x, place(sc, 'director', t).x || 2.1);
    effects(sc, b, t);

    const c = cameraState(SHOTS, t), yaw = c.yaw * Math.PI / 180, age = t - HIT;
    const shake = (age >= 0 && age < .5 ? (1 - age / .5) * .09 : 0) + (sc.set === 'bridge' && /shudder|snapped|rose|shifted/i.test(b.text) ? .025 * (1 - ramp(t, b.start, b.start + 2.5)) : 0);
    const d = c.d * (1 + .17 * tight), y = c.y - .12, sx = shake * Math.sin(t * 90), sy = shake * Math.cos(t * 71), cam = ctx.cam;
    cam.position.set(c.x + Math.sin(yaw) * d + sx, y + c.h + sy, Math.cos(yaw) * d);
    cam.up.set(0, 1, 0); cam.lookAt(c.x + sx, y + sy, 0); cam.fov = 32; cam.updateProjectionMatrix(); cam.updateMatrixWorld();

    const card = ((b.gesture === 'flex' && !/^so what if/i.test(b.text)) || /force far beyond/i.test(b.text)) ? smoother(ramp(t, b.start, b.start + .6)) : 0;
    const dk = 1 - .48 * tight - .22 * card;
    const bright = INDOOR.has(sc.set) ? (sc.set === 'clinic' ? .78 : .9) : sc.mood === 'night' || sc.mood === 'storm' ? .85 : .72;
    SETS.dimSet([...sets[sc.key], bus, ...props.all], bright * dk);

    for (const [a, id] of [...Object.entries(A).map(([id, a]) => [a, id]), ...crowd.map(a => [a, 'crowd']), [{ mesh: testRig, vol: rigVol }, 'rig']]) {
      if (!a.mesh.visible) { a.vol.hide(); continue; }
      a.mesh.rotation.y = id === 'rig' ? 0 : yaw * .45;
      a.vol.update();
    }
    const who = dirAt(t)?.cam?.who, focusX = place(sc, who && A[who] ? who : A[b.subject]?.mesh.visible ? b.subject : 'alex', t).x;
    const dnow = dirAt(t), onCrowd = dnow?.cam?.who?.startsWith('crowd') || dnow?.cam?.sharp;
    const sharp = onCrowd ? 1 : b.crowd ? smoother(ramp(t, b.start - .2, b.start + .6)) * (1 - smoother(ramp(t, b.end - .2, b.end + .4))) : 0;
    const dip = 1 - smoother(ramp(Math.min(Math.abs(t - sc.start), Math.abs(t - sc.end)), 0, .5));
    return {
      bars: BARS.rest, barsTight: BARS.tight, tight, tightGrade: 0, focus: Math.hypot(cam.position.x - focusX, cam.position.z),
      range: lerp(1.5, 7, sharp), coc: lerp(13 + 2 * tight + 4 * card, 1.5, sharp), nearK: 1,
      bloom: .22, bloomAt: .86, vignette: .3 + .22 * tight, grain: .008, sat: 1.04, contrast: 1.04,
      flash: t >= HIT && t < HIT + .25 ? .25 * (1 - (t - HIT) / .25) : 0,
      fade: Math.max(dip, ramp(t, T.dur - 1.2, T.dur - .1)),
    };
  }

  // ---- ekrana yazilanlar ----
  const panel = (g, a, x, y, w, h) => { g.globalAlpha = a; g.fillStyle = 'rgba(14,22,38,.9)'; g.beginPath(); g.roundRect(x, y, w, h, 26); g.fill(); g.textAlign = 'left'; };
  const text = (g, str, x, y, size, color) => { g.font = `${size}px "Fredoka"`; g.fillStyle = color; g.fillText(str, x, y); };
  function overlay(g, t, _ctx, look) {
    const sc = sceneAt(t), b = beatAt(sc, t), inset = (BARS.tight - BARS.rest) * (look?.tight || 0);
    const a = smoother(ramp(t, b.start + .3, b.start + .8)) * (1 - smoother(ramp(t, b.end, b.end + .4))), x = 1180 + (1 - a) * 120, s = b.text.toLowerCase();
    g.save();
    if (a > 0 && b.gesture === 'flex' && !/^so what if/i.test(b.text)) {
      const grow = smoother(ramp(t, b.start + 1.6, b.start + 2.8));
      panel(g, a, x - 40, 300, 660, 380); text(g, 'STRENGTH', x, 370, 40, '#f4ead2');
      const bar = (y, label, k, col, v) => { text(g, label, x, y, 32, '#c3cfdc'); g.fillStyle = col; g.beginPath(); g.roundRect(x, y + 18, Math.max(30, 440 * k), 62, 14); g.fill(); text(g, v, x + 22 + 440 * k, y + 70, 56, col); };
      bar(440, 'THIS MORNING', .1, '#9fb0c2', '1×'); bar(560, 'NOW', .1 + .9 * grow, '#ffa23a', `${Math.round(1 + 9 * grow)}×`);
    } else if (a > 0 && /force far beyond/.test(s)) {
      const k = smoother(ramp(t, b.start + .7, b.end - .4));
      panel(g, a, x, 260, 600, 300); text(g, 'FORCE TEST', x + 40, 330, 40, '#f4ead2');
      g.fillStyle = '#35435a'; g.beginPath(); g.roundRect(x + 40, 380, 520, 60, 14); g.fill();
      g.fillStyle = k > .55 ? '#ff5a4a' : '#ffa23a'; g.beginPath(); g.roundRect(x + 40, 380, 40 + 480 * k, 60, 14); g.fill();
      g.fillStyle = '#fff'; g.fillRect(x + 310, 366, 6, 88); text(g, 'ADULT LIMIT', x + 250, 494, 28, '#c3cfdc');
    } else if (a > 0 && sc.set === 'media' && /video|headlines|demanded|attention|views/.test(s)) {
      ['ONE HAND. ONE BUS.', 'WHO IS ALEX?', 'HERO OR HOAX?', '2.4M VIEWS'].forEach((h, i) => {
        const q = a * smoother(ramp(t, b.start + .4 + i * .5, b.start + .9 + i * .5)); if (q <= 0) return;
        panel(g, q, [60, 1320, 60, 1320][i], [150, 200, 700, 660][i] + (1 - q) * 40, 560, 130); text(g, h, [60, 1320, 60, 1320][i] + 34, [150, 200, 700, 660][i] + 80 + (1 - q) * 40, 46, i % 2 ? '#ffa23a' : '#f4ead2');
      });
    } else if (a > 0 && /demonstration footage|test vehicle/.test(s)) {
      panel(g, a, x - 60, 240, 680, 420); text(g, '● DEMO FOOTAGE', x - 20, 300, 34, '#ff5a4a');
      const k = smoother(ramp(t, b.start + 1.5, b.start + 3.2)); g.fillStyle = '#c9a15e'; g.beginPath(); g.roundRect(x + 80, 430 + 70 * k, 380, 150 - 70 * k, 20); g.fill();
      g.fillStyle = '#8d96a3'; g.fillRect(x + 60, 330 + 100 * k, 420, 60);
      g.fillStyle = '#1c1a20'; for (const dx of [150, 390]) { g.beginPath(); g.arc(x + dx, 590, 42, 0, 7); g.fill(); }
    } else if (a > 0 && /count(ed)? |count down|countdown/.test(s)) {
      const n = Math.max(1, 3 - Math.floor((t - b.start) / Math.max(.8, (b.end - b.start) / 3)));
      g.globalAlpha = a; g.textAlign = 'center'; text(g, String(n), 1600, 420, 220, '#ffd21f');
    } else if (a > 0 && sc.set === 'office' && /vantage response offered/.test(s)) {
      panel(g, a, 110, 130, 620, 110); text(g, 'VANTAGE RESPONSE', 148, 202, 46, '#f4ead2');
    }
    g.restore();
    const d = dirAt(t);
    if (d?.insert) drawInsert(g, d.insert, t - d.t0);
    for (const q of BOARD) if (q.whip && Math.abs(t - q.t0) < .22) whip(g, 1 - Math.abs(t - q.t0) / .22);
    const hookTitle = /^so what if you were ten times/i.test(b.text);
    if (hookTitle) {
      const ta = smoother(ramp(t, b.start, b.start + .5)) * (1 - smoother(ramp(t, b.end + .3, b.end + .8)));
      if (ta > 0) drawTitle(g, 'montserrat', 'WHAT IF YOU WERE', '10× STRONGER?', CHANNEL_NAME, t - b.start, ta);
      return;
    }
    if (t >= b.start && t < b.end + .2) {
      g.save(); g.globalAlpha = Math.min(ramp(t, b.start, b.start + .15), 1 - ramp(t, b.end + .05, b.end + .2));
      g.textAlign = 'center'; g.lineJoin = 'round'; g.font = '40px "Fredoka"';
      const rows = [''];
      for (const w of b.text.split(' ')) { const test = (rows.at(-1) + ' ' + w).trim(); if (g.measureText(test).width > 1300 && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = test; }
      rows.forEach((r, i) => { const y = 1000 - inset - (rows.length - 1 - i) * 50; g.lineWidth = 9; g.strokeStyle = '#10131a'; g.strokeText(r, 960, y); g.fillStyle = { eli: '#c7f59a', maya: '#bfe8d2', alex: '#ffd9a0' }[b.who] || '#fff'; g.fillText(r, 960, y); });
      g.restore();
    }
  }

  const CUES = [];
  for (const sc of scenes) {
    CUES.push({ t: sc.start, s: INDOOR.has(sc.set) ? 'room' : 'city', end: sc.end });
    if ((sc.mood === 'rain' || sc.mood === 'storm') && !INDOOR.has(sc.set)) CUES.push({ t: sc.start, s: 'rain', end: sc.end });
    for (const b of sc.beats) {
      if (b.crowd) CUES.push({ t: b.start, s: 'murmur', end: b.end });
      if (/bent|collapsed|twisted|snapped|shudder/i.test(b.text)) CUES.push({ t: b.start + 1.2, s: 'creak' });
      if (/force far beyond|count/i.test(b.text)) CUES.push({ t: b.start + .4, s: 'beeps', end: b.end });
      if (/^so what if/i.test(b.text)) CUES.push({ t: b.start, s: 'boom' });
    }
  }
  if (busScene) CUES.push({ t: busScene.start + 1, s: 'brake', end: HIT }, { t: HIT, s: 'impact' }, { t: HIT + .05, s: 'screech', end: HIT + 1.4 });
  for (const d of BOARD) { for (const [s, off = 0] of d.sfx || []) CUES.push({ t: d.t0 + off, s }); if (d.whip) CUES.push({ t: d.t0 - .25, s: 'whoosh' }); }
  for (const sc of scenes) for (const b of sc.beats) if (/shudder|shifted|snapped|rose only|buckl|trembled/i.test(b.text)) CUES.push({ t: b.start + .3, s: 'rumble' });
  for (const [a, z] of tightSpans) CUES.push({ t: a, s: 'dar' }, { t: z, s: 'ac' });

  return { frame, overlay, scenes, CUES, DUR: T.dur, LINES: T.lines.map(l => [l.id, l.start]) };
}

// ---- tasinabilir esyalar ----
function buildProps(scene) {
  const mat = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear() });
  const ink = new THREE.MeshBasicMaterial({ color: 0x010102, side: THREE.BackSide });
  const grp = () => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g; };
  const mesh = (g, geo, c, x = 0, y = 0, z = 0, o = 1.08) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); const e = new THREE.Mesh(geo, ink); e.scale.setScalar(o); m.add(e); g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 20);
  const cup = grp(); const cupBody = mesh(cup, C(.14, .1, .34), '#f1eadb'); mesh(cup, C(.125, .115, .09), '#b75c43');
  const handle = grp(); mesh(handle, B(1.3, 3.0, .12), '#7d5c44', 0, 1.5, -.1, 1.03); const knob = mesh(handle, B(.34, .09, .12), '#e6c36a', -.35, 1.3, .08, 1.15);
  const glass = grp(); mesh(glass, B(1.8, .1, .7), '#8a6a4a', 0, .95, 0, 1.04); for (const x of [-.75, .75]) mesh(glass, B(.1, .95, .5), '#6d5139', x, .47);
  mesh(glass, C(.11, .08, .32), '#bfe3f5', -.4, 1.18); mesh(glass, B(.6, .32, .34), '#b23b32', .4, 1.17);
  const table = (g, w) => { mesh(g, B(w, .1, .7), '#6b4a3a', 0, 1.0, 0, 1.04); for (const x of [-w / 2 + .1, w / 2 - .1]) for (const z of [-.25, .25]) mesh(g, B(.09, .96, .09), '#4d352a', x, .48, z, 1.16); };
  const contract = grp(); table(contract, 1.7); const paper = mesh(contract, B(.34, .02, .26), '#f4f1e4', -.5, 1.07);
  const money = grp(); mesh(money, B(.56, .1, .42), '#3a3f4a', 0, 1.11, 0, 1.06); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) mesh(money, B(.14, .07 + .03 * ((i + j) % 2), .15), '#7fa968', -.17 + i * .17, 1.2, -.09 + j * .18, 1.14); mesh(money, B(.56, .42, .05), '#454b58', 0, 1.36, -.24, 1.06);
  const side = grp(); table(side, .9);
  const car = grp(); mesh(car, B(2.6, .75, 1.1), '#4f7d8c', 0, .55, 0, 1.04); mesh(car, B(1.7, .12, 1.0), '#4f7d8c', -.1, 1.95, -.2); for (const x of [-.9, .7]) mesh(car, B(.1, 1.0, .1), '#3e6470', x, 1.45, .3, 1.15);
  for (const x of [-.85, .85]) { const w = mesh(car, C(.34, .34, 1.16), '#1c1a20', x, .34); w.rotation.x = Math.PI / 2; }
  const door = mesh(car, B(.85, .6, .08), '#5b8d9c', .35, .6, .6, 1.06);
  const beam = grp(); const bm = mesh(beam, B(5.4, .42, .6), '#8a5f4a', 0, 0, 0, 1.06); for (const x of [-2.3, -1.2, 0, 1.2, 2.3]) mesh(bm, B(.12, .44, .62), '#6d4a38', x, 0, 0, 1.03);
  mesh(beam, B(.46, 3.4, .5), '#6f7c8c', 2.75, -1.75, -.15, 1.06); for (const x of [-2.4, 2.6]) mesh(beam, C(.035, .035, 3.2), '#9aa6b4', x, 1.75, 0, 1.6);
  const brace = mesh(beam, B(.3, 2.6, .4), '#e0a13c', 1.9, -1.4, -.2, 1.08);
  const cable = grp(); const c1 = mesh(cable, C(.05, .05, 3.4), '#c3c9d0', 0, 0, 0, 1.5), c2 = mesh(cable, C(.05, .05, 2.4), '#c3c9d0', 0, 0, 0, 1.5);
  const planter = grp(); mesh(planter, B(.7, .34, .4), '#a8603f'); mesh(planter, new THREE.SphereGeometry(.22, 16, 12), '#57874c', -.12, .3); mesh(planter, new THREE.SphereGeometry(.09, 12, 10), '#e4b44c', .14, .34, .1);
  const toy = grp(); mesh(toy, new THREE.SphereGeometry(.13, 16, 12), '#eef2f5', 0, .2); mesh(toy, B(.18, .22, .14), '#eef2f5'); mesh(toy, B(.14, .08, .02), '#3d5f86', 0, .21, .12);
  const list = { cup, handle, glass, contract, car, beam, cable, planter, toy, money, side };
  const all = Object.values(list);
  return {
    all,
    update(sc, b, t, ax, dx) {
      all.forEach(o => { o.visible = false; });
      const has = n => sc.beats.some(x => x.props.includes(n)), now = n => b.props.includes(n), k = ease(ramp(t, b.start + 1.0, b.start + 1.8)), s = b.text.toLowerCase();
      if (sc.set === 'home' && has('cup')) {                  // bardak sahnenin basindan beri sehpada durur
        const c = sc.beats.find(x => x.props.includes('cup')), take = ease(ramp(t, c.start - .2, c.start + .7)), crush = ease(ramp(t, c.start + 1.1, c.start + 1.35));
        side.visible = cup.visible = true; side.position.set(.95, 0, -.25);
        cup.position.set(lerp(.8, ax + .68, take), lerp(1.22, 1.3, take), lerp(-.1, .2, take));
        if (t > c.end + .3) cup.position.set(.8, 1.12, -.1);
        cupBody.scale.set(1 - .45 * crush, 1 - (t > c.end + .3 ? .6 : .15) * crush, 1 - .45 * crush);
      }
      if (sc.set === 'home' && has('handle')) { handle.visible = true; handle.position.set(1.15, 0, -.5); knob.rotation.z = now('handle') ? -1.0 * ease(ramp(t, b.start + 2.6, b.start + 3.2)) : 0; }
      if (has('glass') && sc.set === 'warehouse') { glass.visible = true; glass.position.set(1.0, 0, -.35); }
      if (sc.set === 'office') {                              // canta mudurun eliyle itilir
        const p = sc.beats.find(x => /offered/i.test(x.text)), push = p ? ease(ramp(t, p.start + 1.2, p.start + 2.8)) : 1;
        contract.visible = money.visible = true; contract.position.set(1.05, 0, -.2); money.position.set(dx - .42 - .38 * push, 0, -.14);
      }
      if (sc.set === 'bridge' && sc.beats.some(x => /\bcar\b/i.test(x.text))) { car.visible = true; car.position.set(2.5, 0, -.9); door.position.x = .35 + (/frame outward|eased/.test(s) ? .25 * ease(ramp(t, b.start + 1, b.end)) : 0); toy.visible = /astronaut|child|eli/.test(s); toy.position.set(1.72, .86, -.6); toy.scale.setScalar(.75); }
      else if (sc.set === 'bridge' || (sc.set === 'factory' && sc.mood !== 'dawn')) {
        beam.visible = true; const up = b.gesture === 'lift' || /held|holding|steady|roof section/.test(s);
        const y = up ? 2.5 + .06 * Math.sin(t * 7) * (/trembled|shudder|shifted/.test(s) ? 1 : .2) : 2.75;
        beam.position.set(ax + 1.7, y, -.45); bm.rotation.z = /shudder|shifted|snapped|buckl/.test(s) ? -.07 * ease(ramp(t, b.start + .5, b.start + 1.2)) : 0;
        brace.visible = has('brace') || sc.beats.some(x => /brace/i.test(x.text));
        { const br = sc.beats.find(x => /brace/i.test(x.text)); brace.position.x = 1.9 + (br ? 1.6 * (1 - ease(ramp(t, br.start + .5, br.start + 2))) : 0); }
      }
      const snap = sc.beats.find(x => /cable snapped/i.test(x.text));
      if (snap) { cable.visible = true; const q = ease(ramp(t, snap.start + .6, snap.start + 1.1)); c1.position.set(-3 - .6 * q, 3.6, -2); c1.rotation.z = .5 + .5 * q; c2.position.set(-1.2 + .8 * q, 2.4 - 1.4 * q, -2); c2.rotation.z = .5 - .9 * q; }
      if (sc.set === 'courtyard') { planter.visible = true; const end = sc.beats.find(x => /thanked|went inside/i.test(x.text)); const up = ease(ramp(t, sc.start + 4, sc.start + 7)) * (1 - (end ? ease(ramp(t, end.start, end.start + 1.2)) : 0)); planter.position.set(ax + .75, lerp(.25, 1.45, up), .15); }
    },
  };
}
