// On izleme: "What if you were 10x stronger?" sahne 1-2. Zamanlama timeline.json'dan (voice.py).
// Kamera sabit: yakinlastirma yalnizca hikaye gerektirdiginde.
import { expressionAt, blinkAt } from '/engine/src/expression.js';
import { createToon } from '/engine/src/toon.js';
import { createExtra, crowdSpec, DOCTOR } from '/engine/src/extra.js';
import { loadFonts, drawTitle, CHANNEL_NAME } from '/engine/src/fonts.js';
import { tightAt, BARS } from '/engine/src/bars.js';
import { CamPath } from '/engine/src/camera.js';
import { ramp, ease, lerp, rng } from '/engine/src/layer.js';
import { city, bus, clinic, rig, fxLayer } from './sets.js';

const T = await (await fetch('/stories/preview-10x/timeline.json')).json();
const L = Object.fromEntries(T.lines.map(l => [l.id, l]));
export const DUR = T.dur, FPS = 24, NAME = 'preview-10x';
export const LINES = T.lines.map(l => [l.id, l.start]);
export const TITLE_STYLE = 'montserrat';

const HIT = L.a3.start + 1.1;           // carpisma ani
const CLINIC = L.b1.start - 0.5;
const BEND = L.b3.start + 2.2;
export const CUES = [
  { t: 0, s: 'city', end: CLINIC }, { t: L.a1.start, s: 'brake', end: HIT }, { t: HIT, s: 'impact' }, { t: HIT + .05, s: 'screech', end: HIT + 1.4 },
  { t: L.a5.start, s: 'murmur', end: L.a6.end }, { t: CLINIC, s: 'room', end: DUR }, { t: L.b2.start + .4, s: 'beeps', end: L.b2.end }, { t: BEND, s: 'creak' },
];
// kalabalik: hepsi kadrajin icinde, Alex'ten kucuk ve arkada
const CROWD = [[-4.9, -1.5, 1], [-4.1, -2.1, -1], [-3.3, -1.4, 1], [-2.5, -2.0, 1], [-1.0, -1.7, 1]];

let alex, eli, sets, cam, doctor, crowd = [], fx;

export async function setup(ctx) {
  const s = ctx.scene;
  await loadFonts();
  sets = { city: city(s), bus: bus(s), clinic: clinic(s), rig: rig(s) };
  fx = fxLayer(s);
  doctor = createExtra(s, DOCTOR, { order: 25 });
  crowd = CROWD.map((_, i) => createExtra(s, crowdSpec(i), { order: -20 + i }));
  alex = await createToon(s, 'alex', { order: 32 });
  eli = await createToon(s, 'eli', { order: 31 });
  const k = (t, x, y, d, push = 0) => ({ t, pos: [x, y + .1, d], look: [x, y, 0], fov: 32, move: 'cut', push });
  cam = new CamPath([
    k(0, -.3, 2.3, 13.5),                       // baslik + otobus gelir, Alex kosar (tek plan)
    k(L.e1.start - .15, -.45, 1.4, 7.6),        // Eli + Alex ikili plan
    k(L.a3.start - .15, .1, 1.75, 10),          // carpisma (tek plan)
    k(L.a5.start - .15, -.6, 2.0, 11),          // kalabalik
    k(L.a5.start + 2.0, -.2, 1.6, 6.4),         // Alex eline bakar
    k(L.a6.start - .15, -.6, 2.0, 11),
    k(CLINIC, -.1, 1.85, 10),                   // klinik (b1-b4 tek plan)
    k(L.b5.start + 2.2, 1.35, 1.6, 5.6, .6),      // tek bilincli yaklasma
  ], { fps: FPS }).kick(HIT, 3).kick(BEND + .05, 1);
}

// dar bant (128 px) yalnizca Alex'in gucu is basindayken (SKILL.md: 4 karede kapanir, 5 karede acilir)
const TIGHT = [[HIT - .15, L.a4.end], [L.b3.start + 1.0, L.b3.end]];
// yuz ifadeleri: [baslangic, ifade]
const ALEX_FACE = [[L.a2.start, 'determined'], [HIT, 'strain'], [HIT + 1.3, 'determined'], [L.a5.start, 'surprised'], [L.a5.start + 2.0, 'worried'],
  [CLINIC, 'neutral'], [L.b2.start + .8, 'surprised'], [L.b3.start, 'determined'], [BEND, 'surprised'], [BEND + 1.2, 'worried']];
const ELI_FACE = [[L.a1.start + .4, 'surprised'], [HIT + 1.5, 'neutral'], [L.a4.start + .8, 'happy']];

const show = (list, v) => list.forEach(m => { m.visible = v; });

// ---------------------------------------------------------------- efektler
function star(g, x, y, r, spikes, inner) { g.beginPath(); for (let i = 0; i < spikes * 2; i++) { const a = i * Math.PI / spikes, d = i % 2 ? r * inner : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); }
function puff(g, x, y, r, a, col = '255,255,255') { g.fillStyle = `rgba(${col},${a})`; g.strokeStyle = `rgba(20,24,34,${a * .5})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
function sparks(g, x, y, age, seed, n, speed) {
  const r = rng(seed); g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, v = speed * (.4 + r()), life = .35 + r() * .35; if (age > life) continue;
    const px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + 500 * age * age;
    g.strokeStyle = i % 2 ? '#ffd21f' : '#ff7b39'; g.lineWidth = 7 * (1 - age / life); g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(a) * 30, py - Math.sin(a) * 30); g.stroke();
  }
}

function cityFx(t, ax, bx) {
  fx.draw((g, X, Y, u) => {
    const age = t - HIT;
    const rr = rng(77); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.lineCap = 'round';   // ciseleyen yagmur
    for (let i = 0; i < 70; i++) {
      const x = rr() * 18 - 9, y = 6.5 - ((rr() * 7 + t * (5 + rr() * 3)) % 7);
      g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x - .045), Y(y - .22)); g.stroke();
    }
    if (t >= L.a1.start && age < 0) {          // otobus: hiz cizgileri + islak yoldan sicrayan su
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; g.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const y = .5 + i * .45, o = (t * 9 + i * 1.7) % 2; g.beginPath(); g.moveTo(X(bx + 7.6 + o), Y(y)); g.lineTo(X(bx + 8.6 + o + (i % 3) * .4), Y(y)); g.stroke(); }
      const r = rng(Math.floor(t * 24));
      for (let i = 0; i < 26; i++) puff(g, X(bx + 1.4 + r() * 1.6 + (i % 2) * 4.6), Y(.1 + r() * .45), 4 + r() * 9, .8, '214,238,255');
    }
    if (age >= -.02) {                         // ayak izi / fren izi
      const slid = Math.max(0, .9 - ax);
      g.strokeStyle = 'rgba(30,32,40,.55)'; g.lineWidth = 9; for (const d of [.04, .13]) { g.beginPath(); g.moveTo(X(ax + .15), Y(.06 - d)); g.lineTo(X(ax + .15 + slid), Y(.06 - d)); g.stroke(); }
    }
    if (age >= 0 && age < 1.5) {
      const cx = X(bx + .05), cy = Y(1.4);
      if (age < .45) {                          // darbe patlamasi + halka
        const k = age / .45;
        g.globalAlpha = 1 - k * k;
        star(g, cx, cy, u * (.45 + .7 * k), 11, .55); g.fillStyle = '#fff6c2'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ff8a2a'; g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 14 * (1 - k); g.beginPath(); g.ellipse(X(bx), Y(.1), u * (.3 + 2.6 * k), u * (.06 + .35 * k), 0, 0, 7); g.stroke();
        g.globalAlpha = 1;
      }
      sparks(g, cx, cy, age, 17, 34, u * 4.5);
      for (let i = 0; i < 14; i++) {            // toz bulutlari
        const r = rng(i + 3), a = Math.max(0, age - i * .04), fade = Math.max(0, 1 - a / 1.1);
        if (a > 0 && fade > 0) puff(g, X(ax + .1 + (r() - .3) * 1.1 + a * (r() - .2)), Y(.12 + r() * .25 + a * .5 * r()), u * (.08 + a * .2 * r() + .04), fade * .85, '232,226,214');
      }
    }
  });
}

function clinicFx(t) {
  fx.draw((g, X, Y, u) => {
    const age = t - BEND;
    if (age >= 0 && age < .9) {
      sparks(g, X(.95), Y(2.45), age, 5, 20, u * 2.6); sparks(g, X(2.85), Y(2.45), age, 8, 20, u * 2.6);
      g.strokeStyle = '#e5383b'; g.lineWidth = 9; g.lineCap = 'round'; g.globalAlpha = 1 - age / .9;
      for (const [x, d] of [[.8, -1], [3.0, 1]]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(X(x + d * .15), Y(2.4 + i * .3)); g.lineTo(X(x + d * .55), Y(2.4 + i * .55)); g.stroke(); }
      g.globalAlpha = 1;
    }
  });
}

// ---------------------------------------------------------------- sahneler
function cityShot(t) {
  const CONTACT = 0.47, slide = ease(ramp(t, HIT, HIT + 1.3)) * 1.0;
  const run = ramp(t, L.a2.start, L.a2.start + 1.9);
  const ax0 = lerp(-8.2, 0.9, run), ax = ax0 - slide;
  const running = run > 0 && run < 1;
  const arm = -88 * ease(ramp(t, HIT - .35, HIT - .05)) + 70 * ease(ramp(t, L.a5.start + .2, L.a5.start + .9));
  alex.setVisible(t >= L.a2.start);
  alex.set({
    x: ax, t, walking: running, phase: (ax0 + 8.2) / (alex.cycleLength * 1.25),
    lean: running ? .16 : t >= HIT && t < HIT + 1.3 ? .2 : 0,
    spread: t >= HIT - .4 && t < L.a5.start ? 55 : 0,
    armAngle: t >= HIT - .35 ? arm : null, expr: expressionAt(ALEX_FACE, t), blink: blinkAt(t, 1),
  });
  const bx = t < HIT ? lerp(14, 0.9 + CONTACT, ramp(t, L.a1.start, HIT)) : 0.9 + CONTACT - slide;   // otobusun on ucu
  sets.bus.position.set(bx + 3.95, 1.98 + (t < HIT ? Math.sin(t * 31) * .012 : 0), -0.05);
  sets.bus.rotation.z = t > HIT && t < HIT + .9 ? -Math.sin((t - HIT) / .9 * Math.PI) * .04 : 0;
  sets.bus.visible = t >= L.a1.start;
  const talking = t >= L.e1.start && t < L.e1.end;
  const m = talking ? L.e1.mouth[Math.floor((t - L.e1.start) * FPS)] ?? 0 : 0;
  eli.setVisible(true);
  eli.set({ x: -1.75, t, expr: expressionAt(ELI_FACE, t), blink: blinkAt(t, 2), view: 'side', mouth: m, lean: t > L.a1.start + .6 && t < HIT ? -.07 : 0, squash: talking ? 1 + m * .02 : 1 });
  const crowdOn = t >= L.a5.start - .15 && !(t >= L.a5.start + 2.0 && t < L.a6.start - .15);   // yakin planda yarim figur kalmasin
  crowd.forEach((c, i) => {
    const [x, z, face] = CROWD[i]; c.setVisible(crowdOn);
    if (crowdOn) c.set({ x, z, t: t + i, blink: blinkAt(t, i + 3), expr: t < L.a6.start ? 'surprised' : 'neutral', facing: face, mouth: t >= L.a6.start && i === 2 ? Math.abs(Math.sin(t * 11)) * .5 : 0 });
  });
  cityFx(t, ax, bx);
}

function clinicShot(t) {
  const walk = ramp(t, CLINIC, L.b1.start + 1.7);
  const atRig = ease(ramp(t, L.b3.start - .1, L.b3.start + .9));
  const ax0 = lerp(-6.2, -0.6, walk), ax = lerp(ax0, 0.55, atRig);
  const moving = (walk > 0 && walk < 1) || (atRig > 0 && atRig < 1);
  const lift = ease(ramp(t, L.b3.start + 1.0, BEND)) * (1 - ease(ramp(t, L.b3.start + 3.4, L.b3.end)));
  const look = ease(ramp(t, L.b5.start + .9, L.b5.start + 1.7));
  alex.setVisible(true);
  alex.set({ x: ax, t, walking: moving, phase: (ax + 6.2) / alex.cycleLength, armAngle: moving ? null : -75 * lift - 95 * look, expr: expressionAt(ALEX_FACE, t), blink: blinkAt(t, 1) });
  eli.setVisible(false); crowd.forEach(c => c.setVisible(false));
  sets.rig.position.set(1.9, 2.0, -0.15);
  const load = ease(ramp(t, L.b2.start + .4, L.b2.end - .3)) * (1 - .7 * ramp(t, L.b4.start, L.b4.start + 1));
  sets.rig.userData.set({ load, bend: ease(ramp(t, BEND, BEND + .3)), lift: lift * .75 });
  doctor.set({ x: -2.4, z: -.1, t, clipboard: true, blink: blinkAt(t, 9), lower: ease(ramp(t, L.b4.start + .4, L.b4.start + 1.4)), expr: t > BEND && t < BEND + 2 ? 'surprised' : 'neutral' });
  clinicFx(t);
}

export function frame(t, ctx) {
  const inClinic = t >= CLINIC;
  show(sets.city, !inClinic); show(sets.clinic, inClinic);
  sets.bus.visible = false;
  sets.rig.visible = inClinic; doctor.setVisible(inClinic);
  if (inClinic) clinicShot(t); else cityShot(t);
  const c = cam.apply(ctx.cam, t);
  const dip = 1 - ramp(Math.abs(t - CLINIC), 0, .35);
  return {
    bars: BARS.rest, barsTight: BARS.tight, tight: tightAt(t, TIGHT, FPS), tightGrade: 0,   // bant var, soguk/mor renk yok
    focus: ctx.cam.position.z, range: 5, coc: 0, bloom: .1, bloomAt: .98, vignette: .16, grain: .006, sat: 1.04, camera: c,
    flash: t >= HIT && t < HIT + .2 ? .45 * (1 - (t - HIT) / .2) : 0,
    fade: Math.max(1 - ramp(t, 0, .5), dip, ramp(t, DUR - .9, DUR - .1)),
  };
}

export function overlay(g, t, ctx, look) {
  const inset = (BARS.tight - BARS.rest) * (look?.tight || 0);
  if (t < L.a1.start + .3) {
    drawTitle(g, TITLE_STYLE, 'WHAT IF YOU WERE', '10× STRONGER?', CHANNEL_NAME, t, 1 - ramp(t, L.a1.start - .15, L.a1.start + .3));
  }
  const line = T.lines.find(l => t >= l.start && t < l.end + .15);
  if (line) {
    g.textAlign = 'center'; g.lineJoin = 'round'; g.font = '44px "Fredoka"';
    const words = line.text.split(' '), rows = [''];
    for (const w of words) { const test = (rows.at(-1) + ' ' + w).trim(); if (g.measureText(test).width > 1300 && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = test; }
    rows.forEach((r, i) => { const y = 990 - inset - (rows.length - 1 - i) * 54; g.lineWidth = 10; g.strokeStyle = '#10131a'; g.strokeText(r, 960, y); g.fillStyle = line.who === 'eli' ? '#c7f59a' : '#fff'; g.fillText(r, 960, y); });
  }
}
