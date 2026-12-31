// On izleme: "What if you were 10x stronger?" sahne 1-2. Zamanlama timeline.json'dan (voice.py).
import { createToon } from '/engine/src/toon.js';
import { CamPath } from '/engine/src/camera.js';
import { ramp, ease, lerp } from '/engine/src/layer.js';
import { city, bus, crowd, clinic, rig, doctor } from './sets.js';

const T = await (await fetch('/stories/preview-10x/timeline.json')).json();
const L = Object.fromEntries(T.lines.map(l => [l.id, l]));
export const DUR = T.dur, FPS = 24, NAME = 'preview-10x';
export const LINES = T.lines.map(l => [l.id, l.start]);

const HIT = L.a3.start + 1.25;          // carpisma ani
const CLINIC = L.b1.start - 0.55;
export const CUES = [
  { t: 0, s: 'city', end: CLINIC }, { t: L.a1.start, s: 'brake', end: HIT }, { t: HIT, s: 'impact' }, { t: HIT + .05, s: 'screech', end: HIT + 1.4 },
  { t: L.a5.start, s: 'murmur', end: L.a6.end }, { t: CLINIC, s: 'room', end: DUR }, { t: L.b2.start + .4, s: 'beeps', end: L.b2.end }, { t: L.b3.start + 2.3, s: 'creak' },
];

let alex, eli, sets, cam;

export async function setup(ctx) {
  const s = ctx.scene;
  sets = { city: city(s), bus: bus(s), crowd: crowd(s), clinic: clinic(s), rig: rig(s), doctor: doctor(s) };
  alex = await createToon(s, 'alex', { order: 32 });
  eli = await createToon(s, 'eli', { order: 31 });
  const k = (t, x, y, d, move = 'cut', push = 1.2, extra = {}) => ({ t, pos: [x, y + .15, d], look: [x, y, 0], fov: 32, move, push, ...extra });
  cam = new CamPath([
    k(0, 0, 3.0, 17, 'cut', 2.2),
    k(L.a1.start, 0.8, 2.0, 13.5, 'cut', 1.4),
    k(L.a2.start, -0.2, 1.7, 10.5, 'cut', 1.6),
    k(L.e1.start - .12, -1.6, 1.35, 5.4, 'cut', 2.0),
    k(L.a3.start - .15, 0.9, 1.55, 9.2, 'cut', 1.0),
    k(L.a4.start - .1, -0.1, 1.35, 7.0, 'cut', 1.6),
    k(L.a5.start - .15, 0.2, 2.0, 12.5, 'cut', -1.2),
    k(L.a5.start + 2.0, 0.15, 1.75, 4.7, 'cut', 1.8),
    k(L.a6.start - .15, 0.5, 2.1, 13, 'cut', 1.0),
    k(CLINIC, 0, 1.9, 12, 'cut', 1.3),
    k(L.b2.start - .15, 1.0, 2.05, 8.6, 'cut', 1.5),
    k(L.b3.start - .15, 0.7, 1.8, 9.5, 'cut', 1.2),
    k(L.b4.start - .1, -2.2, 1.7, 6.0, 'cut', 1.4),
    k(L.b5.start - .1, -0.2, 1.8, 10, 'cut', 0.8),
    k(L.b5.start + 2.2, 0.5, 1.65, 4.8, 'cut', 1.8),
  ], { fps: FPS }).kick(HIT, 4).kick(L.b3.start + 2.35, 1.2);
}

const show = (list, v) => list.forEach(m => { m.visible = v; });

function cityShot(t) {
  const CONTACT = 0.47, slide = ease(ramp(t, HIT, HIT + 1.3)) * 1.15;
  // Alex: soldan kosar, otobusun onune gecer
  const run = ramp(t, L.a2.start, L.a2.start + 1.9);
  const ax0 = lerp(-7.2, 0.9, run), ax = ax0 - slide;
  const running = run > 0 && run < 1;
  const arm = -88 * ease(ramp(t, HIT - .35, HIT - .05)) + 70 * ease(ramp(t, L.a5.start + .2, L.a5.start + .9)) - 0;
  alex.setVisible(t >= L.a2.start);
  alex.set({
    x: ax, t, walking: running, phase: (ax0 + 7.2) / (alex.cycleLength * 1.25), flip: false,
    lean: running ? .16 : t >= HIT && t < HIT + 1.3 ? .2 : 0,
    spread: t >= HIT - .4 && t < L.a5.start ? 55 : 0,
    armAngle: t >= HIT - .35 ? arm : null,
  });
  const front = t > HIT - 3.4 ? ax0 + CONTACT : 99;
  const approach = ramp(t, L.a1.start, HIT);
  const bx = t < HIT ? lerp(13.5, 0.9 + CONTACT, approach) : front - slide;   // otobusun on ucu
  sets.bus.position.set(bx + 3.95, 1.98 + (t < HIT ? Math.sin(t * 31) * .012 : 0), -0.05);
  sets.bus.rotation.z = t > HIT && t < HIT + .9 ? -Math.sin((t - HIT) / .9 * Math.PI) * .035 : 0;
  sets.bus.visible = t >= L.a1.start;
  // Eli
  const talking = t >= L.e1.start && t < L.e1.end;
  const m = talking ? L.e1.mouth[Math.floor((t - L.e1.start) * FPS)] ?? 0 : 0;
  eli.setVisible(true);
  eli.set({ x: -1.75, t, view: 'side', mouth: m, lean: t > L.a1.start + .6 && t < HIT ? -.07 : 0, squash: talking ? 1 + m * .02 : 1 });
  sets.crowd.visible = t >= L.a5.start - .15;
}

function clinicShot(t) {
  const walk = ramp(t, CLINIC, L.b1.start + 1.7);
  const atRig = ease(ramp(t, L.b3.start - .1, L.b3.start + .9));
  const ax0 = lerp(-5.5, -0.6, walk);
  const ax = lerp(ax0, 0.55, atRig);
  const moving = (walk > 0 && walk < 1) || (atRig > 0 && atRig < 1);
  const lift = ease(ramp(t, L.b3.start + 1.0, L.b3.start + 2.4)) * (1 - ease(ramp(t, L.b3.start + 3.4, L.b3.end)));
  const look = ease(ramp(t, L.b5.start + .9, L.b5.start + 1.7));
  alex.setVisible(true);
  alex.set({ x: ax, t, walking: moving, phase: (ax + 5.5) / alex.cycleLength, armAngle: moving ? null : -75 * lift - 95 * look });
  eli.setVisible(false);
  sets.rig.position.set(1.9, 2.0, -0.15);
  const load = ease(ramp(t, L.b2.start + .4, L.b2.end - .3)) * (1 - .7 * ramp(t, L.b4.start, L.b4.start + 1));
  sets.rig.userData.set({ load, bend: ease(ramp(t, L.b3.start + 2.3, L.b3.start + 2.6)), lift: lift * .75 });
  sets.doctor.position.set(-2.5, 1.4, -0.1);
  sets.doctor.userData.set(ease(ramp(t, L.b4.start + .4, L.b4.start + 1.4)), t);
}

export function frame(t, ctx) {
  const inClinic = t >= CLINIC;
  show(sets.city, !inClinic); show(sets.clinic, inClinic);
  sets.bus.visible = sets.crowd.visible = false;
  sets.rig.visible = sets.doctor.visible = inClinic;
  if (inClinic) clinicShot(t); else cityShot(t);
  const c = cam.apply(ctx.cam, t);
  const dist = ctx.cam.position.z;
  const tight = ease(ramp(t, HIT - .1, HIT + .1)) * (1 - ease(ramp(t, L.a5.start - .3, L.a5.start - .1)));
  const dip = 1 - ramp(Math.abs(t - CLINIC), 0, .45);
  return {
    focus: dist, range: 5, coc: 0, nearK: 1.4, bloom: .28, bloomAt: .92, vignette: .42, grain: .012, sat: 1.05, camera: c,
    tight: tight * .18, flash: t >= HIT && t < HIT + .25 ? .65 * (1 - (t - HIT) / .25) : 0,
    fade: Math.max(1 - ramp(t, 0, .8), dip, ramp(t, DUR - 1.2, DUR - .1)),
  };
}

function rain(g, t) {
  g.strokeStyle = 'rgba(190,210,255,.32)'; g.lineWidth = 2.5; g.beginPath();
  for (let i = 0; i < 260; i++) {
    const x = (i * 733.7) % 2100 - 60, y = ((i * 397.3) % 1200 + t * (1500 + (i % 7) * 90)) % 1200 - 60;
    g.moveTo(x, y); g.lineTo(x - 9, y + 42);
  }
  g.stroke();
}

export function overlay(g, t, ctx, look) {
  if (t < CLINIC) rain(g, t);
  g.textAlign = 'center'; g.lineJoin = 'round';
  if (t < L.a1.start - .1) {
    g.globalAlpha = ramp(t, .5, 1.1) * (1 - ramp(t, L.a1.start - .6, L.a1.start - .15));
    g.font = '800 58px "DejaVu Sans", sans-serif'; g.fillStyle = '#fff'; g.fillText('WHAT IF YOU WERE', 960, 330);
    g.font = '900 120px "DejaVu Sans", sans-serif'; g.fillStyle = '#FFC107'; g.strokeStyle = '#0b0710'; g.lineWidth = 16;
    g.strokeText('10× STRONGER?', 960, 470); g.fillText('10× STRONGER?', 960, 470);
    g.globalAlpha = 1;
  }
  const line = T.lines.find(l => t >= l.start && t < l.end + .15);
  if (line) {   // altyazi: en fazla iki satir
    g.font = '700 38px "DejaVu Sans", sans-serif';
    const words = line.text.split(' '), rows = [''];
    for (const w of words) { const test = (rows.at(-1) + ' ' + w).trim(); if (g.measureText(test).width > 1300 && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = test; }
    rows.forEach((r, i) => { const y = 985 - (look?.tight > .05 ? 62 : 0) - (rows.length - 1 - i) * 52; g.lineWidth = 9; g.strokeStyle = '#000'; g.strokeText(r, 960, y); g.fillStyle = line.who === 'eli' ? '#b6f08a' : '#fff'; g.fillText(r, 960, y); });
  }
}
