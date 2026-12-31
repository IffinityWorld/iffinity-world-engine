// sets3d.js : 3 boyutlu arka plan denemesi. Gercek geometri, duz cizgi film renkleri, kalin kontur.
// Karakterler 2 boyutlu kalir; arkalarindaki dunya 3 boyutludur.
import * as THREE from 'three';
import { card, rng, vgrad } from '/engine/src/layer.js';

const INK = '#07090c';
// Bu motorda duz malzeme renkleri ciktida bir kez fazla aydinlaniyor (kartlar etkilenmiyor); bir kez fazla dogrusallastir.
const col = (c, k = 1) => { const x = new THREE.Color(c).convertLinearToSRGB(); x.setRGB(Math.min(1, x.r * k), Math.min(1, x.g * k), Math.min(1, x.b * k), THREE.SRGBColorSpace); return x.convertSRGBToLinear(); };
const mat = (c, o = {}) => new THREE.MeshBasicMaterial({ color: col(c), ...o });
const shade = (c, k) => '#' + new THREE.Color(c).getHexString().match(/../g).map(h => Math.min(255, Math.round(parseInt(h, 16) * k)).toString(16).padStart(2, '0')).join('');
const inkMat = mat(INK, { side: THREE.BackSide });
// yuz tonlari: +x, -x, ust, alt, on, arka  (isik soldan-onden)
const faces = c => [.72, .86, 1.08, .6, 1, .8].map(k => mat(shade(c, k)));

function box(parent, w, h, d, color, x, y, z, line = .08) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), faces(color));
  m.position.set(x, y, z);
  if (line) m.add(new THREE.Mesh(new THREE.BoxGeometry(w + line, h + line, d + line), inkMat));
  parent.add(m); return m;
}
function cyl(parent, r, h, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), mat(color));
  m.position.set(x, y, z); m.add(new THREE.Mesh(new THREE.CylinderGeometry(r + .035, r + .035, h + .05, 14), inkMat)); parent.add(m); return m;
}
function ball(parent, r, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat(color));
  m.position.set(x, y, z); m.add(new THREE.Mesh(new THREE.SphereGeometry(r + .045, 20, 14), inkMat)); parent.add(m); return m;
}
function flat(parent, w, d, color, x, y, z, o = {}) {       // yere yatik yuzey
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, o));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m;
}

const lit = m => { m.traverse(o => { o.userData.keep = true; }); return m; };
function building(parent, x, z, w, h, d, color, awning, seed = 1) {
  const b = new THREE.Group(); b.position.set(x, 0, z); parent.add(b);
  const r = rng(seed + 11);
  box(b, w, h, d, color, 0, h / 2, 0, .1);
  box(b, w + .2, .18, d + .2, shade(color, .82), 0, h + .09, 0, .08);
  box(b, w * .3, .45, .6, shade(color, .7), w * .2, h + .4, 0, .07);
  for (let y = 1.75; y < h - .4; y += .85) {
    for (let xx = -w / 2 + .45; xx < w / 2 - .25; xx += .68) {
      const warm = r() < .3; const p = box(b, .38, .5, .08, warm ? '#f0c987' : '#6f8ea3', xx, y, d / 2 + .02, .06); if (warm) lit(p);
      box(b, .48, .07, .16, shade(color, .72), xx, y - .3, d / 2 + .05, .04);
    }
    for (let zz = -d / 2 + .5; zz < d / 2 - .3; zz += .75) for (const s of [-1, 1]) box(b, .08, .5, .4, '#64808f', s * (w / 2 + .02), y, zz, .06);
  }
  const shop = box(b, w - .35, .9, .1, seed % 3 ? '#547583' : '#e9bd7c', 0, .47, d / 2 + .03, .06); if (!(seed % 3)) lit(shop);
  for (let xx = -w / 2 + .5; xx < w / 2 - .4; xx += .6) box(b, .05, .9, .05, shade(color, .6), xx, .47, d / 2 + .1, 0);
  const t = box(b, w - .15, .12, .65, awning, 0, 1.12, d / 2 + .3, .06); t.rotation.x = .3;
  box(b, w * .6, .24, .08, shade(awning, .8), 0, 1.38, d / 2 + .06, .05);
}

function car(parent, x, z, color) {
  const c = new THREE.Group(); c.position.set(x, 0, z); parent.add(c);
  box(c, 2.3, .55, 1.0, color, 0, .55, 0); box(c, 1.3, .48, .92, color, -.1, 1.05, 0);
  for (const xx of [-.42, .2]) box(c, .5, .34, .04, '#8fb0c4', xx, 1.07, .48, .05);
  for (const xx of [-.7, .7]) { const w = cyl(c, .3, 1.08, '#1c1a20', xx, .3, 0); w.rotation.x = Math.PI / 2; const h = cyl(c, .12, 1.12, '#a9adb8', xx, .3, 0); h.rotation.x = Math.PI / 2; }
  lit(box(c, .08, .14, .3, '#ffe4a8', -1.16, .62, .25, .04));
}

/** Bant kapaninca fon koyulasir (karakterler etkilenmez). k = 1 acik, <1 koyu. */
export function dimSet(objects, k) {
  for (const root of objects) root.traverse(o => {
    if (!o.isMesh || o.userData.keep) return;
    for (const m of [].concat(o.material)) {
      if (!m.color || m.side === THREE.BackSide) continue;
      m.userData.base ??= m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(k);
    }
  });
}

/** 3 boyutlu otobus; yerlesimi 2B karttaki ile ayni (on tarafi sola bakar). */
export function bus3d(scene) {
  const g = new THREE.Group(); scene.add(g);
  const Y = -1.98;
  box(g, 7.5, 3.1, 1.5, '#e3a03a', 0, Y + 2.25, -.8, .12);
  box(g, 7.3, .2, 1.4, '#f1e2b8', 0, Y + 3.88, -.8, .08);
  box(g, 7.54, .36, 1.54, '#a84a2c', 0, Y + 1.38, -.8, .05);
  box(g, 1.05, 1.35, .06, '#a9d0e4', -3.05, Y + 2.75, -.03, .08);
  for (let i = 0; i < 5; i++) box(g, .88, 1.12, .06, '#7fa9c2', -1.65 + i * 1.14, Y + 2.86, -.03, .08);
  box(g, .06, 1.35, 1.2, '#a9d0e4', -3.77, Y + 2.75, -.8, .08);
  lit(box(g, .08, .24, .26, '#fff0bf', -3.78, Y + 1.7, -.3, .05)); lit(box(g, .08, .24, .26, '#fff0bf', -3.78, Y + 1.7, -1.3, .05));
  box(g, .34, .46, 1.56, '#4d4a58', -3.8, Y + 1.12, -.8, .08);
  box(g, .2, .34, .1, '#2b3039', -3.95, Y + 2.7, .1, .05);
  for (const x of [-2.45, 2.15]) { const w = cyl(g, .6, 1.72, '#1c1a20', x, Y + .6, -.8); w.rotation.x = Math.PI / 2; const h = cyl(g, .24, 1.76, '#9c98a8', x, Y + .6, -.8); h.rotation.x = Math.PI / 2; }
  return g;
}

export function city3d(scene) {
  const world = new THREE.Group(); scene.add(world);
  const sky = card(scene, 140, 70, (g, w, h) => {
    g.fillStyle = vgrad(g, 0, 0, h, [[0, '#5f87a6'], [.5, '#a4bcc4'], [.68, '#e3cdaa'], [1, '#d8c3a4']]); g.fillRect(0, 0, w, h);
    const r = rng(3); g.fillStyle = 'rgba(214,222,226,.8)';
    for (let i = 0; i < 24; i++) { const x = r() * w, y = h * (.28 + r() * .24); for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + j * 40, y - (j % 2) * 16, 50, 26, 0, 0, 7); g.fill(); } }
  }, { px: 20, pos: [0, 8, -42], order: -100 });

  // bina yansimalari: aynalanmis kopya + yari saydam islak yol
  const town = new THREE.Group(); world.add(town);
  const near = ['#bd9f70', '#7f9c86', '#b9806a', '#7795a8', '#a9a08a'], far = ['#8fa6b2', '#a7a697', '#8ea79f'];
  const r = rng(29); let n = 0;
  for (let x = -17; x < 17;) {
    const w = 2.1 + r() * 1.3, h = 3 + r() * 2.2, gap = x > 1.6 && x < 4.4;
    if (gap) { x += 2.6; continue; }                                                    // ara sokak: derinlik
    building(town, x + w / 2, -7.6 - r() * .5, w, h, 2.6, near[Math.floor(r() * near.length)], r() < .5 ? '#b75c43' : '#3c7a70', n++);
    x += w + .25;
  }
  for (let x = -26; x < 26;) {
    const w = 2.6 + r() * 2, h = 5 + r() * 3.5;
    building(town, x + w / 2, -17 - r() * 3, w, h, 3, far[Math.floor(r() * far.length)], '#6d8f8a', n++);
    x += w + .5;
  }
  const mirror = town.clone(); mirror.scale.y = -1; world.add(mirror);

  flat(world, 90, 30, '#8d8b83', 0, -.012, -19.4);                                      // arka zemin
  const road = flat(world, 90, 14, '#525a66', 0, -.006, 2.6, { transparent: true, opacity: .8, depthWrite: false });
  road.renderOrder = -98; road.userData.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  flat(world, 90, .12, '#d9d4c2', 0, .002, 1.55);
  for (let x = -20; x < 20; x += 1.8) flat(world, .9, .12, '#d9d4c2', x, .003, 3.4);
  box(world, 90, .16, 2.4, '#a9a494', 0, .0, -5.6, .06);                                // kaldirim
  for (let x = -20; x < 20; x += 1.5) flat(world, .04, 2.35, '#827e72', x, .085, -5.6);
  const p = rng(5);
  for (let i = 0; i < 16; i++) {                                                        // su birikintileri
    const m = flat(world, 1, 1, '#93b4ca', p() * 16 - 8, .006 + i * .0001, p() * 6 - 2.8, { transparent: true, opacity: .6, depthWrite: false });
    m.renderOrder = -97; m.geometry = new THREE.CircleGeometry(.5, 32); m.scale.set(.7 + p() * 1.3, .35 + p() * .6, 1);
  }
  for (const x of [-9, -5.4, 5.3, 8.8]) {                                               // agaclar
    cyl(world, .13, 1.8, '#8a6248', x, .9, -5);
    ball(world, .72, '#57874c', x, 2.3, -5); ball(world, .52, '#66975a', x - .55, 1.95, -4.8); ball(world, .5, '#4a7743', x + .55, 2.0, -5.1);
  }
  for (const x of [-7.2, -.9, 7]) {                                                     // sokak lambalari
    cyl(world, .06, 3.3, '#4a5563', x, 1.65, -4.6); box(world, .6, .12, .24, '#4a5563', x + .24, 3.32, -4.6, .06); box(world, .3, .08, .18, '#fff3c4', x + .34, 3.21, -4.6, .04);
  }
  car(world, -10.5, -3.9, '#4f7d8c'); car(world, 9.8, -3.9, '#b0503f');
  for (const x of [-4, 3.4]) { box(world, 1.6, .12, .5, '#8a6248', x, .55, -4.9); box(world, 1.6, .4, .1, '#8a6248', x, .95, -5.15); for (const d of [-.65, .65]) box(world, .1, .5, .45, '#3d4652', x + d, .3, -4.9, .05); }
  for (const x of [-2.2, 6.1]) { cyl(world, .17, .6, '#b23b32', x, .38, -4.7); ball(world, .17, '#c4483d', x, .72, -4.7); }
  cyl(world, .07, 3.2, '#2f3742', 2.2, 1.6, -4.55); box(world, .34, .86, .26, '#20262e', 2.2, 3.4, -4.55); ['#e0574b', '#e9b949', '#57c27a'].forEach((c, i) => lit(ball(world, .09, c, 2.2, 3.66 - i * .26, -4.38)));
  for (const x of [-12, -6, 0, 6, 12]) { box(world, .7, .42, .7, '#8c6f55', x + 1.4, .3, -6.2); ball(world, .34, '#57874c', x + 1.4, .75, -6.2); }
  return [sky, world];
}

export function clinic3d(scene) {
  const room = new THREE.Group(); scene.add(room);
  flat(room, 30, 16, '#6f8b8e', 0, -.01, 2);
  for (let x = -12; x <= 12; x += 1.4) flat(room, .035, 16, '#5b7578', x, -.004, 2);
  for (let z = -5; z <= 9; z += 1.4) flat(room, 30, .035, '#5b7578', 0, -.003, z);
  box(room, 17, 9, .2, '#a9c0be', 0, 4.5, -6, 0);                                       // arka duvar
  for (const s of [-1, 1]) box(room, .2, 9, 14, '#93acab', s * 7.4, 4.5, 1, .08);       // yan duvarlar
  box(room, 16.6, .22, .08, '#8fa9ad', 0, .11, -5.86, .05);                             // supurgelik
  box(room, 4.6, 2.8, .16, '#d5dedc', -4.1, 3.4, -5.88); box(room, 4.3, 2.5, .08, '#88b4cf', -4.1, 3.4, -5.78, .05); box(room, .12, 2.5, .08, '#d5dedc', -4.1, 3.4, -5.72, 0);
  box(room, 4.9, .14, .45, '#d5dedc', -4.1, 1.93, -5.7, .06);                           // denizlik
  box(room, 2.6, .14, 1.1, '#d5dedc', 4.7, 1.25, -4.9); for (const x of [3.55, 5.85]) box(room, .14, 1.2, .9, '#7c8894', x, .6, -4.9, .05);   // masa
  box(room, 1.2, .8, .1, '#2b3039', 4.5, 1.85, -5.0); box(room, 1.05, .65, .04, '#7fd8c8', 4.5, 1.85, -4.93, 0); box(room, .12, .2, .12, '#2b3039', 4.5, 1.42, -5.0, .04);
  box(room, 1.5, 3.2, .9, '#8fa9ad', -.9, 1.6, -5.4); for (const y of [.9, 1.9, 2.9]) box(room, 1.3, .05, .05, '#5b7578', -.9, y, -4.93, 0);   // dolap
  for (const x of [-2.4, 2.4]) box(room, 1.9, .08, .8, '#fff6dc', x, 5.3, -4, .06);     // tavan lambalari
  cyl(room, .28, .55, '#b8895f', -6.4, .28, -4.8); ball(room, .5, '#6fae62', -6.4, 1.0, -4.8);
  for (const [x, c] of [[1.3, '#c9a15e'], [2.9, '#b9806a']]) { box(room, 1.1, 1.4, .06, '#d5dedc', x, 3.5, -5.86, .05); box(room, .9, 1.2, .03, c, x, 3.5, -5.82, 0); }
  box(room, 2.4, .5, .9, '#4f7d8c', -5.6, .55, -5.0); box(room, 2.4, .8, .2, '#4f7d8c', -5.6, 1.05, -5.4);
  return [room];
}
