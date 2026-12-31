// "What if you were 10x stronger?" : 3 boyutlu surum. Karakterler onayli cizimlerden hacimli (volume.js), dunya 3B (sets3d.js).
// Hook duzeni analiz/script.md: guc is basinda -> tanik -> sayi karsilastirmasi -> baslik sorusu -> "soyle calisiyor".
import { expressionAt, blinkAt } from '/engine/src/expression.js';
import { createToon } from '/engine/src/toon.js';
import { createExtra, crowdSpec, DOCTOR } from '/engine/src/extra.js';
import { volumize } from '/engine/src/volume.js';
import { loadFonts, drawTitle, CHANNEL_NAME } from '/engine/src/fonts.js';
import { BARS } from '/engine/src/bars.js';
import { ramp, ease, smoother, lerp, rng } from '/engine/src/layer.js';
import { rig, fxLayer } from '../preview-10x/sets.js';
import { city3d, clinic3d, bus3d, dimSet } from './sets3d.js';

const T = await (await fetch('/stories/preview-10x-3d/timeline.json')).json();
const L = Object.fromEntries(T.lines.map(l => [l.id, l]));
export const DUR = T.dur, FPS = 24, NAME = 'preview-10x-3d';
export const LINES = T.lines.map(l => [l.id, l.start]);

const HIT = L.a3.start + 1.1;
const CLINIC = L.b1.start - 0.55;
const BEND = L.b3.start + 2.2;
// dar bant: yalnizca Alex'in gucu is basindayken; yumusak kapanir (0,6 sn) ve acilir (0,8 sn)
const TIGHT = [[HIT - .45, L.a4.end], [L.b3.start + .8, L.b3.end]];
const tightSoft = t => TIGHT.reduce((k, [a, b]) => Math.max(k, smoother(ramp(t, a, a + .6)) * (1 - smoother(ramp(t, b, b + .8)))), 0);
export const CUES = [
  { t: 0, s: 'city', end: CLINIC }, { t: L.a1.start, s: 'brake', end: HIT }, { t: HIT, s: 'impact' }, { t: HIT + .05, s: 'screech', end: HIT + 1.4 },
  { t: L.a5.start, s: 'murmur', end: L.a6.end }, { t: L.t1.start, s: 'boom' }, { t: CLINIC, s: 'room', end: DUR }, { t: L.b2.start + .4, s: 'beeps', end: L.b2.end }, { t: BEND, s: 'creak' },
  ...TIGHT.flatMap(([a, b]) => [{ t: a, s: 'dar' }, { t: b, s: 'ac' }]),
];
const CROWD = [[-5.0, -1.6, 1], [-4.2, -2.2, -1], [-3.4, -1.5, 1], [-2.6, -2.1, 1], [-1.0, -1.8, 1]];

let alex, eli, doctor, crowd = [], city, clinic, bus, testRig, fx, V = {};

export async function setup(ctx) {
  const s = ctx.scene;
  await loadFonts();
  city = city3d(s); clinic = clinic3d(s); bus = bus3d(s); testRig = rig(s);
  fx = fxLayer(s); fx.mesh.position.z = .34;
  doctor = createExtra(s, DOCTOR, { order: 25 });
  crowd = CROWD.map((_, i) => createExtra(s, crowdSpec(i), { order: -20 + i }));
  alex = await createToon(s, 'alex', { order: 32 });
  eli = await createToon(s, 'eli', { order: 31 });
  V.alex = volumize(s, alex.mesh, { radius: .2, rim: '#ffd9a0' });
  V.eli = volumize(s, eli.mesh, { radius: .17, rim: '#dfe9f2' });
  V.doctor = volumize(s, doctor.mesh, { radius: .17 });
  V.crowd = crowd.map(c => volumize(s, c.mesh, { radius: .16 }));
  V.rig = volumize(s, testRig, { radius: .11, shadow: .2 });
}

// ---------------------------------------------------------------- hareket
const heroX = t => {
  if (t >= CLINIC) {
    const walk = ramp(t, CLINIC, L.b1.start + 1.7), atRig = ease(ramp(t, L.b3.start - .2, L.b3.start + .9));
    return lerp(lerp(-2.3, -0.6, walk), 0.55, atRig);
  }
  const run = ramp(t, L.a2.start, L.a2.start + 1.9);
  return lerp(-8.2, 0.9, run) - ease(ramp(t, HIT, HIT + 1.3)) * 1.0;
};
// otobus: son anda agir cekim hissi (yaklasirken yavaslar)
const busFront = t => {
  if (t >= HIT) return 1.37 - ease(ramp(t, HIT, HIT + 1.3));
  const k = ramp(t, L.a1.start, HIT);
  return lerp(7.8, 1.37, 1 - Math.pow(1 - k, 1.7));
};

// ---------------------------------------------------------------- kamera
// [t, bakis x (sayi ya da fonksiyon), bakis y, uzaklik, yorunge acisi (derece), kamera yuksekligi (bakisa gore), gecis sn]
const hx = d => t => heroX(t) + d;
const SHOTS = [
  [0, 1.3, 1.5, 9.2, -13, .5, 0],
  [L.a2.start + .2, t => Math.max(-2.2, heroX(t) + 1.0), 1.35, 6.8, 9, .3, 1.1],
  [L.e1.start, -.45, 1.2, 5.6, -7, .25, .9],
  [L.a3.start + .1, .7, 1.4, 6.6, -18, -.35, .9],
  [HIT + .35, hx(.45), 1.3, 6.1, -11, -.25, .7],
  [L.a4.start + .2, .1, 1.35, 6.0, 8, .2, 1.3],
  [L.w1.start, -.8, 1.3, 6.0, 14, .3, 1.0],
  [L.a5.start + .1, -1.7, 1.45, 8.6, -2, .55, 1.2],
  [L.a5.start + 1.9, hx(.15), 1.5, 4.9, -12, .15, 1.2],
  [L.a6.start + .1, -1.3, 1.4, 7.8, 8, .5, 1.3],
  [L.n1.start, hx(1.15), 1.3, 5.8, -15, .15, 1.2],
  [L.t1.start - .1, hx(0), 1.6, 7.4, 2, .35, 1.3],
  [CLINIC, -1.6, 1.45, 7.6, 9, .45, 0],
  [L.b2.start + .2, hx(.9), 1.5, 6.3, -6, .25, 1.4],
  [L.b3.start + .2, hx(.75), 1.35, 6.0, -15, -.2, 1.3],
  [BEND + .2, hx(.8), 1.45, 5.4, -8, -.25, .8],
  [L.b4.start + .2, -.6, 1.45, 6.6, 9, .35, 1.3],
  [L.b5.start + 2.2, hx(.35), 1.45, 5.5, -13, .15, 2.0],
];
function shotAt(i, t) {
  const [t0, x, y, d, yaw, h] = SHOTS[i];
  const hold = Math.max(0, t - t0);
  return { x: typeof x === 'function' ? x(t) : x, y, d: d * Math.pow(.988, Math.min(hold, 5)), yaw: yaw + hold * .7 * (yaw < 0 ? 1 : -1), h };
}
function camera(cam, t) {
  let i = 0; while (i + 1 < SHOTS.length && SHOTS[i + 1][0] - SHOTS[i + 1][6] / 2 <= t) i++;
  let s = shotAt(i, t);
  const dur = SHOTS[i][6], start = SHOTS[i][0] - dur / 2;
  if (i && dur && t < start + dur) {
    const a = shotAt(i - 1, t), e = smoother((t - start) / dur);
    for (const k in s) s[k] = lerp(a[k], s[k], e);
  }
  const yaw = s.yaw * Math.PI / 180, age = t - HIT, b = t - BEND;
  const shake = (age >= 0 && age < .5 ? (1 - age / .5) * .09 : 0) + (b >= 0 && b < .3 ? (1 - b / .3) * .04 : 0);
  const sx = shake * Math.sin(t * 90), sy = shake * Math.cos(t * 71);
  s.d *= 1 + .17 * tightSoft(t); s.y -= .12;          // dar bantta ayaklar kesilmesin
  cam.position.set(s.x + Math.sin(yaw) * s.d + sx, s.y + s.h + sy, Math.cos(yaw) * s.d);
  cam.up.set(0, 1, 0); cam.lookAt(s.x + sx, s.y + sy, 0); cam.fov = 32; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return { ...s, rad: yaw };
}

// yuz ifadeleri
const ALEX_FACE = [[L.a2.start, 'determined'], [HIT, 'strain'], [HIT + 1.3, 'determined'], [L.a5.start, 'surprised'], [L.a5.start + 1.9, 'worried'],
  [L.n1.start + 1.6, 'determined'], [CLINIC, 'neutral'], [L.b2.start + .8, 'surprised'], [L.b3.start, 'determined'], [BEND, 'surprised'], [BEND + 1.2, 'worried']];
const ELI_FACE = [[L.a1.start + .4, 'surprised'], [HIT + 1.5, 'neutral'], [L.a4.start + .8, 'happy'], [L.w1.start, 'surprised'], [L.w1.end + .4, 'happy']];
const show = (list, v) => list.forEach(m => { m.visible = v; });

// ---------------------------------------------------------------- efektler
function star(g, x, y, r, spikes, inner) { g.beginPath(); for (let i = 0; i < spikes * 2; i++) { const a = i * Math.PI / spikes, d = i % 2 ? r * inner : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); }
function puff(g, x, y, r, a, col = '255,255,255') { g.fillStyle = `rgba(${col},${a})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function sparks(g, x, y, age, seed, n, speed) {
  const r = rng(seed); g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, v = speed * (.4 + r()), life = .35 + r() * .45; if (age > life) continue;
    const px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + 500 * age * age;
    g.strokeStyle = i % 2 ? '#ffd21f' : '#ff7b39'; g.lineWidth = 7 * (1 - age / life); g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(a) * 34, py - Math.sin(a) * 34); g.stroke();
  }
}
function rain(g, X, Y, t) {
  const r = rng(77); g.strokeStyle = 'rgba(220,235,245,.38)'; g.lineWidth = 2.5; g.lineCap = 'round';
  for (let i = 0; i < 60; i++) { const x = r() * 18 - 9, y = 6.5 - ((r() * 7 + t * (5 + r() * 3)) % 7); g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x - .045), Y(y - .2)); g.stroke(); }
}
function cityFx(t, ax, bx) {
  fx.draw((g, X, Y, u) => {
    const age = t - HIT;
    rain(g, X, Y, t);
    if (t >= L.a1.start && age < 0) {
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const y = .5 + i * .45, o = (t * 9 + i * 1.7) % 2; g.beginPath(); g.moveTo(X(bx + 7.6 + o), Y(y)); g.lineTo(X(bx + 8.6 + o + (i % 3) * .4), Y(y)); g.stroke(); }
      const r = rng(Math.floor(t * 24));
      for (let i = 0; i < 26; i++) puff(g, X(bx + 1.0 + r() * 1.6 + (i % 2) * 4.6), Y(.08 + r() * .4), 3 + r() * 8, .7, '200,225,245');
    }
    if (age >= 0) { const slid = Math.max(0, .9 - ax); g.strokeStyle = 'rgba(20,22,30,.6)'; g.lineWidth = 9; for (const d of [.03, .11]) { g.beginPath(); g.moveTo(X(ax + .15), Y(.04 - d)); g.lineTo(X(ax + .15 + slid), Y(.04 - d)); g.stroke(); } }
    if (age >= 0 && age < 1.7) {
      const cx = X(bx + .12), cy = Y(1.3);
      if (age < .5) {
        const k = age / .5; g.globalAlpha = .9 * (1 - k * k);
        star(g, cx, cy, u * (.14 + .26 * k), 11, .45); g.fillStyle = '#fff6c2'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#ff8a2a'; g.stroke();
        for (const d of [0, .22]) { const q = Math.max(0, k - d); g.strokeStyle = '#eaf6ff'; g.lineWidth = 12 * (1 - q); g.beginPath(); g.ellipse(cx, cy, u * (.1 + 1.7 * q), u * (.2 + 1.6 * q), 0, 0, 7); g.stroke(); }
        g.globalAlpha = 1;
      }
      sparks(g, cx, cy, age, 17, 34, u * 3.6);
      for (let i = 0; i < 18; i++) {             // toz, su ve kopan parcalar
        const r = rng(i + 3), a = Math.max(0, age - i * .035), fade = Math.max(0, 1 - a / 1.2);
        if (a > 0 && fade > 0) { puff(g, X(ax + .1 + (r() - .3) * 1.1 + a * (r() - .2)), Y(.08 + r() * .2 + a * .4 * r()), u * (.05 + a * .16 * r() + .03), fade * .5, '214,222,226');
          const vx = (r() - .5) * 4, vy = 2 + r() * 3; g.fillStyle = '#3a3f49'; if (a < .9) g.fillRect(X(ax + .1 + vx * a), Y(Math.max(.04, vy * a - 5 * a * a)), 9, 9); }
      }
    }
  });
}
function clinicFx(t) {
  fx.draw((g, X, Y, u) => {
    const age = t - BEND;
    if (age >= 0 && age < 1) {
      sparks(g, X(1.7), Y(2.6), age, 5, 18, u * 1.7); sparks(g, X(2.85), Y(2.6), age, 8, 18, u * 1.7);
      g.strokeStyle = '#e5383b'; g.lineWidth = 9; g.lineCap = 'round'; g.globalAlpha = 1 - age;
      for (const [x, d] of [[1.6, -1], [3.0, 1]]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(X(x + d * .15), Y(2.4 + i * .3)); g.lineTo(X(x + d * .55), Y(2.4 + i * .55)); g.stroke(); }
      g.globalAlpha = 1;
    }
  });
}

// ---------------------------------------------------------------- sahneler
function cityShot(t, rad) {
  const run = ramp(t, L.a2.start, L.a2.start + 1.9), ax = heroX(t), bx = busFront(t);
  const running = run > 0 && run < 1;
  const arm = -88 * ease(ramp(t, HIT - .35, HIT - .05)) + 70 * ease(ramp(t, L.a5.start + .2, L.a5.start + .9));
  alex.setVisible(t >= L.a2.start);
  alex.set({ x: ax, t, walking: running, phase: (lerp(-8.2, 0.9, run) + 8.2) / (alex.cycleLength * 1.25),
    lean: running ? .16 : t >= HIT && t < HIT + 1.3 ? .2 : 0, spread: t >= HIT - .4 && t < L.a5.start ? 55 : 0,
    armAngle: t >= HIT - .35 ? arm : null, expr: expressionAt(ALEX_FACE, t), blink: blinkAt(t, 1) });
  bus.position.set(bx + 3.95, 1.98 + (t < HIT ? Math.sin(t * 31) * .012 : 0), 0);
  const jolt = ramp(t, HIT, HIT + .9);
  bus.rotation.z = jolt > 0 && jolt < 1 ? -Math.sin(jolt * Math.PI) * .05 : 0;
  bus.scale.x = t > HIT && t < HIT + .25 ? 1 - .02 * Math.sin((t - HIT) / .25 * Math.PI) : 1;
  bus.visible = t >= L.a1.start;
  const who = [L.e1, L.w1].find(l => t >= l.start && t < l.end);
  const m = who ? who.mouth[Math.floor((t - who.start) * FPS)] ?? 0 : 0;
  eli.setVisible(true);
  eli.set({ x: -1.75, z: -.75, t, expr: expressionAt(ELI_FACE, t), blink: blinkAt(t, 2), view: 'side', mouth: m, lean: t > L.a1.start + .6 && t < HIT ? -.07 : 0, squash: who ? 1 + m * .02 : 1 });
  const crowdOn = t >= L.a5.start - .45;
  crowd.forEach((c, i) => {
    const [x, z, face] = CROWD[i]; c.setVisible(crowdOn);
    if (crowdOn) c.set({ x, z, t: t + i, blink: blinkAt(t, i + 3), expr: t < L.a6.start ? 'surprised' : 'neutral', facing: face, mouth: t >= L.a6.start && t < L.a6.end && i === 2 ? Math.abs(Math.sin(t * 11)) * .5 : 0 });
  });
  cityFx(t, ax, bx);
}

function clinicShot(t) {
  const walk = ramp(t, CLINIC, L.b1.start + 1.7), atRig = ease(ramp(t, L.b3.start - .2, L.b3.start + .9)), ax = heroX(t);
  const moving = (walk > 0 && walk < 1) || (atRig > 0 && atRig < 1);
  const lift = ease(ramp(t, L.b3.start + 1.0, BEND)) * (1 - ease(ramp(t, L.b3.start + 3.4, L.b3.end)));
  const look = ease(ramp(t, L.b5.start + .9, L.b5.start + 1.7));
  alex.setVisible(true);
  alex.set({ x: ax, t, walking: moving, phase: (ax + 2.3) / alex.cycleLength, armAngle: moving ? null : -75 * lift - 95 * look, expr: expressionAt(ALEX_FACE, t), blink: blinkAt(t, 1) });
  eli.setVisible(false); crowd.forEach(c => c.setVisible(false));
  testRig.position.set(1.9, 2.0, -0.15);
  const load = ease(ramp(t, L.b2.start + .4, L.b2.end - .3)) * (1 - .7 * ramp(t, L.b4.start, L.b4.start + 1));
  testRig.userData.set({ load, bend: ease(ramp(t, BEND, BEND + .3)), lift: lift * .75 });
  doctor.set({ x: -3.0, z: -.5, t, clipboard: true, blink: blinkAt(t, 9), lower: ease(ramp(t, L.b4.start + .4, L.b4.start + 1.4)), expr: t > BEND && t < BEND + 2 ? 'surprised' : 'neutral' });
  clinicFx(t);
}

export function frame(t, ctx) {
  const inClinic = t >= CLINIC, tight = tightSoft(t);
  show(city, !inClinic); show(clinic, inClinic);
  bus.visible = false; testRig.visible = inClinic; doctor.setVisible(inClinic);
  if (inClinic) clinicShot(t); else cityShot(t);
  const c = camera(ctx.cam, t);
  // bant kapaliyken fon koyu, acikken aydinlik; baslik ve sayi karti sirasinda da geri cekilir
  const card = smoother(ramp(t, L.n1.start, L.n1.start + .7)) * (1 - smoother(ramp(t, CLINIC - .6, CLINIC)));
  const dk = (1 - .48 * tight - .25 * card);                                    // acik: orta ton, kapali: koyu
  dimSet([...city, bus], .7 * dk); dimSet(clinic, .78 * dk);
  for (const [v, m] of [[V.alex, alex.mesh], [V.eli, eli.mesh], [V.doctor, doctor.mesh], ...V.crowd.map((v, i) => [v, crowd[i].mesh]), [V.rig, testRig]]) {
    if (!m.visible) { v.hide(); continue; }
    m.rotation.y = m === testRig ? 0 : c.rad * .45;
    v.update();
  }
  const heroOn = alex.mesh.visible ? alex.mesh.position.x : -1.75;
  const focus = Math.hypot(ctx.cam.position.x - heroOn, ctx.cam.position.z);
  const dip = 1 - smoother(ramp(Math.abs(t - CLINIC), 0, .55));
  return {
    bars: BARS.rest, barsTight: BARS.tight, tight, tightGrade: 0,
    focus, range: 2.6 - .8 * tight, coc: 9 + 3 * tight + 4 * card, nearK: 1,
    bloom: .22, bloomAt: .86, vignette: .3 + .22 * tight, grain: .008, sat: 1.04, contrast: 1.04,
    flash: t >= HIT && t < HIT + .25 ? .25 * (1 - (t - HIT) / .25) : 0,
    fade: Math.max(1 - ramp(t, 0, .6), dip, ramp(t, DUR - 1.1, DUR - .1)),
  };
}

function compare(g, t) {      // sayi karsilastirmasi karti
  const a = smoother(ramp(t, L.n1.start + .4, L.n1.start + 1.0)) * (1 - smoother(ramp(t, L.t1.start - .5, L.t1.start - .1)));
  if (a <= 0) return;
  const x = 1120 + (1 - a) * 120, grow = smoother(ramp(t, L.n1.start + 1.6, L.n1.start + 2.8));
  g.save(); g.globalAlpha = a; g.textAlign = 'left';
  g.fillStyle = 'rgba(14,22,38,.9)'; g.beginPath(); g.roundRect(x, 300, 660, 400, 26); g.fill();
  g.font = '40px "Fredoka"'; g.fillStyle = '#f4ead2'; g.fillText('STRENGTH', x + 44, 370);
  const bar = (y, label, k, col, txt) => { g.font = '32px "Fredoka"'; g.fillStyle = '#c3cfdc'; g.fillText(label, x + 44, y); g.fillStyle = col; g.beginPath(); g.roundRect(x + 44, y + 18, Math.max(30, 440 * k), 62, 14); g.fill(); g.font = '56px "Fredoka"'; g.fillStyle = col; g.fillText(txt, x + 66 + 440 * k, y + 70); };
  bar(440, 'THIS MORNING', .1, '#9fb0c2', '1×');
  bar(570, 'NOW', .1 + .9 * grow, '#ffa23a', `${Math.round(1 + 9 * grow)}×`);
  g.restore();
}

export function overlay(g, t, ctx, look) {
  const inset = (BARS.tight - BARS.rest) * (look?.tight || 0);
  compare(g, t);
  const ta = smoother(ramp(t, L.t1.start, L.t1.start + .5)) * (1 - smoother(ramp(t, L.t2.start - .5, L.t2.start)));
  if (ta > 0) drawTitle(g, 'montserrat', 'WHAT IF YOU WERE', '10× STRONGER?', CHANNEL_NAME, t - L.t1.start, ta);
  const line = T.lines.find(l => l.id !== 't1' && t >= l.start && t < l.end + .2);
  if (line) {
    g.save(); g.globalAlpha = Math.min(ramp(t, line.start, line.start + .15), 1 - ramp(t, line.end + .05, line.end + .2));
    g.textAlign = 'center'; g.lineJoin = 'round'; g.font = '40px "Fredoka"';
    const words = line.text.split(' '), rows = [''];
    for (const w of words) { const test = (rows.at(-1) + ' ' + w).trim(); if (g.measureText(test).width > 1300 && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = test; }
    rows.forEach((r, i) => { const y = 1000 - inset - (rows.length - 1 - i) * 50; g.lineWidth = 9; g.strokeStyle = '#10131a'; g.strokeText(r, 960, y); g.fillStyle = line.who === 'eli' ? '#c7f59a' : '#fff'; g.fillText(r, 960, y); });
    g.restore();
  }
}
