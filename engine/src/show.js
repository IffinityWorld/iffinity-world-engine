// show.js : plan.json'daki cumle cumle cekim planini oynatir. Videoya ozel kod yazilmaz; kurallar plan-rules.js'de.
import * as THREE from 'three';
import { validatePlan } from './plan-rules.js';
import { createInserts } from './inserts3d.js';
import { createToon } from './toon.js';
import { createExtra, crowdSpec } from './extra.js';
import { volumize } from './volume.js';
import { expressionAt, blinkAt } from './expression.js';
import { loadFonts, drawTitle, CHANNEL_NAME } from './fonts.js';
import { BARS } from './bars.js';
import { ramp, ease, smoother, lerp, rng } from './layer.js';
import * as SETS from './sets3d.js';

export const FPS = 24;
const FACEY = { alex: 1.72, maya: 1.7, eli: 1.3 }, SIZE = { close: 3.1, medium: 5.2, wide: 8.4 };
const WHO = { you: 'alex' };

export async function makeShow(ctx, dir) {
  const base = `/stories/${dir}/`;
  const plan = await (await fetch(base + 'plan.json')).json();
  const errors = validatePlan(plan);
  if (errors.length) throw new Error('Plan kurallara uymuyor:\n' + errors.join('\n'));
  const T = await (await fetch(base + 'timeline.json')).json();
  await loadFonts();
  const s = ctx.scene, B = plan.beats.map((b, i) => ({ ...b, ...T.beats[i], line: T.lines.find(l => l.id === b.id) }));

  const sets = { city: SETS.city3d(s), home: SETS.home(s, 'day') };
  const bus = SETS.bus3d(s);
  const inserts = createInserts(s);
  const A = {};
  for (const [i, id] of ['alex', 'eli', 'maya'].entries()) { const t = await createToon(s, id, { order: 32 - i }); A[id] = { toon: t, mesh: t.mesh, vol: volumize(s, t.mesh, { cols: 100, radius: id === 'eli' ? .17 : .2, rim: id === 'alex' ? '#ffd9a0' : '#dfe9f2' }) }; }
  const crowd = [0, 1, 2].map(i => { const e = createExtra(s, crowdSpec(i), { order: -20 + i }); return { extra: e, mesh: e.mesh, vol: volumize(s, e.mesh, { cols: 44, radius: .16 }) }; });
  // evdeki sehpa ve bardak: sahne boyunca durur; ezildikten sonra ezik kalir
  const prop = new THREE.Group(); s.add(prop);
  const mat = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear() });
  const put = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); prop.add(m); return m; };
  put(new THREE.BoxGeometry(.95, .1, .7), '#6b4a3a', 0, 1.05, 0); for (const x of [-.38, .38]) put(new THREE.BoxGeometry(.09, 1.0, .09), '#4d352a', x, .5, 0);
  const cup = put(new THREE.CylinderGeometry(.15, .11, .36, 24), '#f1eadb', 0, 1.28, 0), band = put(new THREE.CylinderGeometry(.14, .127, .1, 24), '#b75c43', 0, 1.28, 0);
  const crushedAt = B.find(b => b.shot.insert === 'cup')?.start ?? Infinity;

  const expr = {};
  for (const id of ['alex', 'eli', 'maya']) expr[id] = B.map(b => [b.start, b.expr?.[id === 'alex' ? 'you' : id] || 'neutral']);
  const index = t => { let i = B.findLastIndex(b => t >= b.start); return i < 0 ? 0 : i; };
  const focusPt = new THREE.Vector3();
  let mag = null;

  // ---- bakis otomatigi: duran karakter capraz (3/4) cizilir, kamera etrafinda hafif doner ----
  // yuruyen, el hareketi yapan ya da nesne tutan karakter yandan kalir (cizim geregi).
  const standing = (b, key) => !b.act?.[key] && !Array.isArray(b.stage?.[key]);
  let autoSide = 1;
  for (const b of B) {
    const C = b.shot.cam; if (!C) continue;
    autoSide = -autoSide;
    b.yaw0 = C.yaw ?? (C.on ? 16 * autoSide : 7 * autoSide);
    b.yaw1 = C.orbit ?? (b.move === 'still' ? b.yaw0 : b.dur > 1.4 ? b.yaw0 - Math.sign(b.yaw0 || 1) * (C.on ? 22 : 12) : b.yaw0);
  }

  function frame(t) {
    const i = index(t), b = B[i], u = t - b.start, iu = b.cont ? t - B[i - 1].start : u, insert = b.shot.insert, set = b.set || 'city';
    for (const [k, list] of Object.entries(sets)) list.forEach(o => { o.visible = k === set; });
    const line = b.line, speaking = line && t >= line.start && t < line.end;
    const stage = insert ? {} : b.stage || {};
    const camYaw = insert ? 0 : lerp(b.yaw0, b.yaw1, ease(ramp(u, 0, b.dur)));
    for (const [id, a] of Object.entries(A)) {
      const key = id === 'alex' ? 'you' : id, on = key in stage;
      a.toon.setVisible(on); if (!on) continue;
      let x = stage[key], moving = false;
      if (Array.isArray(x)) { const k = ramp(u, .1, x[2] || 1.6); moving = k > 0 && k < 1; x = lerp(x[0], x[1], k); }
      const act = b.act?.[key], k = smoother(ramp(u, .15, .6));
      const talks = speaking && (WHO[line.who] || line.who) === id;
      const mouth = talks ? line.mouth[Math.floor((t - line.start) * FPS)] ?? 0 : 0;
      const view = b.view?.[key] || (standing(b, key) ? 'quarter' : 'side');
      // karakterin baktigi yon - kameranin acisi = ekranda gorunen bas donusu
      const heading = b.turn?.[key] ?? (b.flip?.[key] || id === 'maya' ? -22 : 22), turn = Math.max(-.28, Math.min(.28, (heading - camYaw) / 110));
      a.view = view;
      a.toon.set({ view, turn, x: x + (act === 'panic' ? Math.sin(t * 43) * .012 : 0), z: id === 'eli' ? -.35 : 0, t, flip: b.flip?.[key] ?? false,
        gesture: act && act !== 'hold' ? { name: act, k } : null, armAngle: act === 'hold' ? -88 : null, walking: moving, phase: x / (a.toon.cycleLength * 1.25), lean: moving ? .14 : 0,
        mouth, squash: talks ? 1 + mouth * .015 : 1, expr: expressionAt(expr[id], t), blink: blinkAt(t, id.length) });
    }
    crowd.forEach((c, n) => {
      const on = !insert && !!b.crowd; c.extra.setVisible(on); if (!on) return;
      const x = (b.crowdX || [-5.0, -3.8, -2.6])[n], react = b.crowd === 'mix' ? ['gasp', 'phone', 'point'][n] : b.crowd;
      c.extra.set({ x, z: -2.2 - (n % 2) * .6, t: t + n, facing: x > 0 ? -1 : 1, blink: blinkAt(t, n + 3), act: react, ak: smoother(ramp(u, n * .15, .45 + n * .15)),
        expr: react === 'cheer' ? 'happy' : react === 'gasp' || react === 'flinch' ? 'scared' : 'surprised' });
    });
    bus.visible = !insert && b.bus != null;
    if (bus.visible) { const p = [].concat(b.bus), x = p.length > 1 ? lerp(p[0], p[1], ramp(u, 0, b.dur)) : p[0]; bus.position.set(x + 3.95, 1.98, 0); }
    prop.visible = !insert && set === 'home';
    if (prop.visible) { const crushed = t > crushedAt; prop.position.set(1.5, 0, -.15); cup.scale.set(crushed ? .65 : 1, crushed ? .5 : 1, crushed ? .65 : 1); cup.rotation.z = crushed ? .5 : 0; band.visible = !crushed; cup.position.y = crushed ? 1.19 : 1.28; }

    // ---- kamera: varsayilan SABIT; yalniz plan isterse hareket eder ----
    const cam = ctx.cam; let coc = 12, range = 1.6, fov = 32;
    mag = null;
    if (insert) {
      const c = inserts.show(insert, iu, b.shot);
      // yakin planda da kamera nesnenin etrafinda hafif doner
      const arc = (i % 2 ? 1 : -1) * .16 * (ease(ramp(iu, 0, Math.max(2, b.dur))) - .5);
      if (insert !== 'ruler') c.pos.sub(c.look).applyAxisAngle(new THREE.Vector3(0, 1, 0), arc).add(c.look);
      cam.position.copy(c.pos); focusPt.copy(c.focus); cam.fov = fov; cam.up.set(0, 1, 0); cam.lookAt(c.look); coc = 11; range = 2.6;
      if (c.mag) mag = c.mag;
    } else {
      inserts.hide();
      const C = b.shot.cam, on = C.on && stage[WHO[C.on] ? 'you' : C.on === 'alex' ? 'you' : C.on];
      const ox = Array.isArray(on) ? lerp(on[0], on[1], ramp(u, .1, on[2] || 1.6)) : on;
      const x = (ox ?? 0) + (C.x || 0), y = C.y ?? (C.size === 'close' ? (FACEY[C.on === 'you' ? 'alex' : C.on] ?? 1.5) - .12 : C.size === 'wide' ? 1.5 : 1.35);
      let d = C.d ?? SIZE[C.size || 'medium'];
      if (b.move === 'punch') d *= 1.35 - .35 * smoother(ramp(u, 0, .35));       // elden yuze sert gecis
      if (b.move === 'push') d *= 1 - .09 * smoother(ramp(u, 0, b.dur));
      const shake = b.move === 'shake' ? .07 * (1 - ramp(u, 0, .8)) : 0, yaw = camYaw * Math.PI / 180;
      cam.position.set(x + Math.sin(yaw) * d + shake * Math.sin(t * 90), y + (C.h ?? .15) + shake * Math.cos(t * 71), Math.cos(yaw) * d);
      cam.fov = fov; cam.up.set(0, 1, 0); cam.lookAt(x, y, 0); focusPt.set(x, y, b.focusZ ?? 0);
      if (b.crowd && b.focusZ != null) range = 4;
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    SETS.dimSet([...(sets[set] || []), bus], insert ? .62 : set === 'home' ? .9 : .74);
    for (const a of [...Object.values(A), ...crowd]) { if (!a.mesh.visible) { a.vol.hide(); continue; } a.mesh.rotation.y = camYaw * Math.PI / 180 * (a.view === 'quarter' ? .8 : .45); a.vol.update(); }
    return {
      bars: BARS.rest, barsTight: BARS.tight, tight: b.tight ? smoother(ramp(u, 0, .5)) : 0, tightGrade: 0,
      focus: cam.position.distanceTo(focusPt), range, coc, nearK: 1, bloom: .22, bloomAt: .86, vignette: .32, grain: .008, sat: 1.05, contrast: 1.04,
      flash: b.flash ? .3 * (1 - ramp(u, b.flash, b.flash + .25)) * +(u >= b.flash) : 0,
      fade: Math.max(1 - ramp(t, 0, .5), ramp(t, T.dur - 1.0, T.dur - .1)),
    };
  }

  // ---- ekran yazilari: sohbet baloncugu, sari ve parlak ----
  const F = (size, fam = 'Fredoka') => `700 ${size}px "${fam}"`;
  function glow(g, text, x, y, size) {
    g.font = F(size); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = size * .12; g.strokeStyle = '#3a2400'; g.strokeText(text, x, y);
    g.fillStyle = '#ffe234'; g.shadowColor = 'rgba(255,190,20,.95)'; for (const blur of [34, 14]) { g.shadowBlur = blur; g.fillText(text, x, y); } g.shadowBlur = 0;
    g.fillStyle = '#fff6a8'; g.globalAlpha *= .55; g.fillText(text, x, y - size * .02); g.globalAlpha /= .55;
  }
  function bubble(g, x, y, w, h, k, tail = -1) {
    const s = .6 + .4 * (1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2));   // hafif zipla
    g.translate(x, y); g.scale(s, s); g.translate(-x, -y);
    g.fillStyle = 'rgba(16,20,40,.93)'; g.strokeStyle = '#ffe234'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 40); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x + tail * w * .22, y + h / 2 - 3); g.lineTo(x + tail * w * .36, y + h / 2 + 52); g.lineTo(x + tail * w * .05, y + h / 2 - 3); g.fill(); g.stroke();
    g.fillRect(x + tail * w * .22 - (tail < 0 ? 0 : w * .17), y + h / 2 - 9, w * .17, 8);
  }
  function hud(g, b, u) {
    const h = b.hud; if (!h) return;
    const k = clamp01(u / .3), x = h.x ?? 1560, y = h.y ?? 250; g.save(); g.globalAlpha = k;
    const run = ramp(u, h.delay ?? .3, (h.delay ?? .3) + (h.time ?? b.dur - .6));
    if (h.type === 'clock') {                       // 3 boyut hissi veren kronometre + geri sayim
      const v = lerp(h.from, h.to, run), R = 150;
      g.translate(x, y); g.scale(.6 + .4 * k, .6 + .4 * k);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(14, 22, R + 14, R + 14, 0, 0, 7); g.fill();
      g.fillStyle = '#7a5c12'; g.fillRect(-26, -R - 52, 52, 44);
      let q = g.createLinearGradient(-R, -R, R, R); q.addColorStop(0, '#fff0b0'); q.addColorStop(.45, '#e5ac28'); q.addColorStop(1, '#6d4a08'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R + 14, 0, 7); g.fill();
      q = g.createRadialGradient(-40, -50, 20, 0, 0, R); q.addColorStop(0, '#33406a'); q.addColorStop(1, '#0d1124'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R - 8, 0, 7); g.fill();
      g.strokeStyle = '#ffe234'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, R - 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (v / h.from)); g.stroke();
      const a = -Math.PI / 2 + Math.PI * 2 * (v / h.from); g.strokeStyle = '#ff5a3c'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * (R - 50), Math.sin(a) * (R - 50)); g.stroke();
      glow(g, v.toFixed(2) + 's', 0, 52, 62);
    } else if (h.type === 'counter') {
      bubble(g, x, y, 520, 220, k); glow(g, h.title, x, y - 55, 40); glow(g, `${Math.round(lerp(h.from, h.to, smoother(run)))} ${h.unit}`, x, y + 30, 100);
    } else if (h.type === 'bubble') {
      g.font = F(h.size || 64); const w = g.measureText(h.text).width + 100; bubble(g, x, y, w, (h.size || 64) + 80, k); glow(g, h.text, x, y, h.size || 64);
    }
    g.restore();
  }
  let lens;
  function magnifier(g, u) {                        // cetvelden kesit: durbun misali buyutme
    const k = smoother(ramp(u, .7, 1.25)); if (!mag || k <= 0) return;
    const p = mag.clone().project(ctx.cam), px = (p.x + 1) / 2, py = (1 - p.y) / 2;
    const cv = g.canvas, sw = cv.width * .19, sh = sw * .62;
    lens ??= document.createElement('canvas'); lens.width = 760; lens.height = 470;
    const l = lens.getContext('2d'); l.drawImage(cv, px * cv.width - sw / 2, py * cv.height - sh / 2, sw, sh, 0, 0, 760, 470);
    const cx = 560, cy = 330, R = 235 * k;
    g.save();
    g.strokeStyle = '#ffe234'; g.lineWidth = 4; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(cx + R * .6, cy + R * .75); g.lineTo(px * 1920, py * 1080); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.save(); g.clip(); g.drawImage(lens, cx - R * 1.62, cy - R, R * 3.24, R * 2); g.restore();
    const q = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); q.addColorStop(0, '#fff0b0'); q.addColorStop(.5, '#d99a1e'); q.addColorStop(1, '#5d3d05');
    g.strokeStyle = q; g.lineWidth = 24; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
    g.lineCap = 'round'; g.lineWidth = 44; g.beginPath(); g.moveTo(cx - R * .72, cy + R * .72); g.lineTo(cx - R * 1.15, cy + R * 1.15); g.stroke();
    glow(g, '30 cm', cx, cy - R * .62, 96 * k);
    g.restore();
  }

  function overlay(g, t, _ctx, look) {
    const b = B[index(t)], u = t - b.start, line = b.line, inset = (BARS.tight - BARS.rest) * (look?.tight || 0);
    if (b.shot.insert === 'ruler') magnifier(g, u);
    hud(g, b, u);
    if (b.hook === 'title' && b.title) { const a = smoother(ramp(u, 0, .5)); drawTitle(g, 'montserrat', plan.title[0], plan.title[1], CHANNEL_NAME, u, a); return; }
    if (!line || t < line.start || t > line.end + .25) return;
    g.save(); g.globalAlpha = Math.min(ramp(t, line.start, line.start + .12), 1 - ramp(t, line.end + .1, line.end + .25));
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.font = '600 44px "Fredoka"';
    const y = 990 - inset; g.lineWidth = 10; g.strokeStyle = '#10131a'; g.strokeText(line.text, 960, y);
    g.fillStyle = { eli: '#c7f59a', maya: '#bfe8d2', you: '#ffd9a0' }[line.who] || '#fff'; g.fillText(line.text, 960, y);
    g.restore();
  }

  const CUES = [];
  for (const b of B) {
    for (const [name, off = 0, dur] of b.sfx || []) CUES.push({ t: b.start + off, s: name, ...(dur ? { end: b.start + off + dur } : {}) });
  }
  for (let i = 0; i < B.length;) {                   // ortam sesi: ayni mekan surdukce
    const set = B[i].set || 'city'; let j = i; while (j < B.length && (B[j].set || 'city') === set) j++;
    CUES.push({ t: B[i].start, s: set === 'city' ? 'city' : 'room', end: j < B.length ? B[j].start : T.dur }); i = j;
  }
  return { frame, overlay, CUES, DUR: T.dur, LINES: T.lines.map(l => [l.id, l.start]) };
}
const clamp01 = x => Math.max(0, Math.min(1, x));
