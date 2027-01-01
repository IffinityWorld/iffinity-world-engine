// inserts3d.js : 3 boyutlu olay yakin planlari. Kural: el nesneye DEGER. Parmak eklemleri nesnenin yuzeyinden
// hesaplanir (silindir yaricapi + parmak yaricapi); nesne ezilir/donerse el de ayni fonksiyonu kullanir.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { const k = clamp(x); return k * k * (3 - 2 * k); };
const rand = i => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
let gradient;
const toon = (c, o = {}) => {
  if (!gradient) { gradient = new THREE.DataTexture(new Uint8Array([95, 170, 225, 255]), 4, 1, THREE.RedFormat); gradient.needsUpdate = true; }
  return new THREE.MeshToonMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), gradientMap: gradient, ...o });
};
const ink = new THREE.MeshBasicMaterial({ color: 0x07040a, side: THREE.BackSide });
const add = (g, geo, mat, line = 0) => { const m = new THREE.Mesh(geo, mat); g.add(m); if (line) { const e = new THREE.Mesh(geo, ink); e.scale.setScalar(1 + line); m.add(e); } return m; };
const box = (g, w, h, d, c, x, y, z, line = .025) => { const m = add(g, new THREE.BoxGeometry(w, h, d), toon(c), line); m.position.set(x, y, z); return m; };
const ball = (g, r, c, x, y, z, line = .06) => { const m = add(g, new THREE.SphereGeometry(r, 24, 18), toon(c), line); m.position.set(x, y, z); return m; };

/** iki nokta arasinda yuvarlak uclu boru (parmak, kol, bacak). set(a, b) ile tasinir. */
function limb(g, r, color) {
  const mat = toon(color), h = new THREE.Group(); g.add(h);
  const parts = [new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), new THREE.SphereGeometry(1, 20, 14), new THREE.SphereGeometry(1, 20, 14)];
  const ms = parts.map(p => add(h, p, mat)), es = parts.map(p => add(h, p, ink)), o = .03;
  const cur = { a: V(0, 0, 0), b: V(0, 1, 0) };
  const api = {
    set(a, b) {
      cur.a.copy(a); cur.b.copy(b);
      const d = b.clone().sub(a), len = d.length() || 1e-4, q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), mid = a.clone().add(b).multiplyScalar(.5);
      for (const [list, e] of [[ms, 0], [es, o]]) {
        list[0].position.copy(mid); list[0].quaternion.copy(q); list[0].scale.set(r + e, len, r + e);
        list[1].position.copy(a); list[1].scale.setScalar(r + e); list[2].position.copy(b); list[2].scale.setScalar(r + e);
      }
    },
    group: h,
  };
  return api;
}

const SKIN = '#46304f', SLEEVE = '#5b2d6d', CUFF = '#341a40', PATCH = '#ff9a1f';
const FR = .118;                                                    // parmak yaricapi (ince: aralarda bosluk kalir)
const TONES = [SKIN, '#594064', SKIN, '#594064'];                  // komsu parmaklar farkli ton: yapisik gorunmez

/** Alex'in eli. pose(noktalar): fingers 4x[4 nokta], thumb [3 nokta], wrist, elbow. */
function makeHand(g) {
  const h = new THREE.Group(); g.add(h);
  const fingers = [0, 1, 2, 3].map(i => [limb(h, FR, TONES[i]), limb(h, FR * .93, TONES[i]), limb(h, FR * .85, TONES[i])]);
  const thumb = [limb(h, FR * 1.15, SKIN), limb(h, FR, SKIN)];
  const web = [0, 1, 2, 3].map(() => limb(h, FR * 1.12, SKIN)), heel = limb(h, .27, SKIN);
  const cuff = limb(h, .4, CUFF), arm = limb(h, .44, SLEEVE), patch = add(h, new THREE.BoxGeometry(.34, .34, .1), toon(PATCH), .08);
  return {
    group: h,
    pose({ fingers: F, thumb: T, wrist, elbow, camera = V(0, 0, 1) }) {
      F.forEach((p, i) => { fingers[i].forEach((s, j) => s.set(p[j], p[j + 1])); web[i].set(wrist, wrist.clone().lerp(p[0], .92)); });
      thumb[0].set(T[0], T[1]); thumb[1].set(T[1], T[2]); heel.set(wrist, T[0]);
      const dir = elbow.clone().sub(wrist).normalize(), end = wrist.clone().addScaledVector(dir, 7);
      cuff.set(wrist.clone().addScaledVector(dir, .18), wrist.clone().addScaledVector(dir, .6)); arm.set(wrist.clone().addScaledVector(dir, .75), end);
      patch.position.copy(wrist.clone().addScaledVector(dir, 1.7)).addScaledVector(camera, .44); patch.lookAt(patch.position.clone().add(camera));
    },
  };
}

/** yatay cubuk (x ekseni) kavrama: parmaklar ustten dolanir. open 1 = acik el. */
function gripBar(R, xs, open) {
  const r = R + FR * .93, P = (x, deg) => { const a = deg * Math.PI / 180; return V(x, Math.cos(a) * r, Math.sin(a) * r); };   // 0 = ust, 90 = on
  const step = (2 * Math.asin(Math.min(1, .38 / (2 * r)))) * 180 / Math.PI;
  const fingers = xs.map((x, i) => [0, 1, 2, 3].map(j => { const p = P(x, -18 + j * step + i * 2); p.y += open * (.25 + j * .16); p.z += open * j * .14; return p; }));
  const wrist = V(xs[1] + .15, r * .75 + .1 + open * .2, -r - .55);
  const t0 = P(xs[0] - .18, -75), t1 = P(xs[0] - .02, -140 + open * 40), t2 = P(xs[0] + .22, -180 + open * 60);
  return { fingers, thumb: [t0, t1, t2], wrist };
}

function floor(g, y, color, w = 60, d = 30) { const m = add(g, new THREE.PlaneGeometry(w, d), toon(color)); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; }
function puddles(g, y) { for (let i = 0; i < 16; i++) { const m = add(g, new THREE.CircleGeometry(.5, 32), new THREE.MeshBasicMaterial({ color: 0x8fb2c9, transparent: true, opacity: .45, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.scale.set(.6 + rand(i) * 1.6, .3 + rand(i + 1) * .6, 1); m.position.set(rand(i + 2) * 14 - 7, y + .004, rand(i + 3) * 8 - 4); } }
function drops(g, n, color, r) { return [...Array(n)].map((_, i) => ball(g, r * (.5 + rand(i)), color, 0, 0, 0, .12)); }
function sparks(g) {
  const list = [...Array(46)].map((_, i) => add(g, new THREE.CylinderGeometry(.018, .005, 1, 6), new THREE.MeshBasicMaterial({ color: i % 3 ? 0xffc94d : 0xfff6d8 })));
  return (at, k, spread = 2.4) => list.forEach((m, i) => {
    m.visible = k > 0 && k < 1; if (!m.visible) return;
    const dir = V(rand(i) - .5, rand(i + 5) - .35, rand(i + 9) - .2).normalize(), d = (.3 + rand(i + 2) * spread) * Math.sqrt(k);
    m.position.copy(at).addScaledVector(dir, d); m.position.y -= k * k * .8; m.quaternion.setFromUnitVectors(UP, dir); m.scale.set(1, .35 * (1 - k) + .04, 1);
  });
}
function label(text, w, h, color, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = color; g.font = `700 ${c.height * .7}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
}

// ------------------------------------------------------------------ planlar
// her plan: build(g) -> (u) => { pos, look, fov?, focus?: Vector3 }
const PLANS = {
  wheel(g) {                                  // kayan otobus tekerlegi
    floor(g, 0, '#4c5562'); puddles(g, 0);
    const bus = new THREE.Group(); g.add(bus);
    box(bus, 9, 2.6, 1.6, '#e8a63c', 1.2, 2.9, -1.1); box(bus, 9.04, .4, 1.64, '#a84a2c', 1.2, 1.8, -1.1);
    for (let i = 0; i < 5; i++) box(bus, 1.2, .9, .06, '#8fc0da', -2 + i * 1.5, 3.6, -.28);
    const wheel = new THREE.Group(); bus.add(wheel); wheel.position.set(0, 1.15, 0);
    const tyre = add(wheel, new THREE.TorusGeometry(.82, .33, 20, 48), toon('#221e29'), 0); add(wheel, new THREE.TorusGeometry(.82, .36, 14, 48), ink);
    const hub = add(wheel, new THREE.CylinderGeometry(.55, .55, .36, 32), toon('#c3c7d2'), .05); hub.rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) ball(wheel, .09, '#4a4656', Math.cos(i * Math.PI / 3) * .3, Math.sin(i * Math.PI / 3) * .3, .22);
    const water = drops(g, 70, '#dcefff', .06), skid = box(g, 8, .02, .42, '#14141a', 4, .012, 0, 0);
    return u => {
      const x = 1.6 - u * 1.5; bus.position.x = x; wheel.rotation.z = u * 2.2; bus.rotation.z = Math.sin(u * 30) * .004; skid.position.x = x + 4;
      water.forEach((m, i) => { const q = (u * 1.9 + rand(i)) % 1; m.position.set(x + .5 + q * (1.5 + rand(i + 1) * 3), .15 + Math.sin(q * 3.1) * 1.6 * rand(i + 2), .3 + (rand(i + 3) - .3) * 1.4); m.scale.setScalar(1 - q); });
      return { pos: V(-2.4, 1.5, 6.2), look: V(.2, 1.35, 0), focus: V(x, 1.15, .4) };
    };
  },
  bumper(g) {                                 // el tamponu yakalar
    floor(g, -2.4, '#4c5562'); puddles(g, -2.4);
    const bus = new THREE.Group(); g.add(bus);
    const R = .42, bar = add(bus, new THREE.CylinderGeometry(R, R, 7.4, 32), toon('#a4a2b2'), .03); bar.rotation.z = Math.PI / 2;
    box(bus, 7.2, 3.6, 1.4, '#e8a63c', 0, 2.3, -1.15); box(bus, 6.2, 1.6, .08, '#8fc0da', 0, 2.9, -.42); box(bus, 7.22, .34, 1.42, '#a84a2c', 0, .75, -1.14);
    for (const x of [-2.9, 2.9]) { ball(bus, .34, '#fff0b8', x, .2, -.5); const w = add(bus, new THREE.CylinderGeometry(1, 1, .8, 32), toon('#221e29'), .04); w.rotation.z = Math.PI / 2; w.position.set(x * 1.2, -1.4, -1.4); }
    const hand = makeHand(g), spark = sparks(g), dent = add(bus, new THREE.TorusGeometry(R + .02, .03, 8, 40), ink); dent.rotation.y = Math.PI / 2; dent.position.x = -.15;
    const HIT = .9;
    return u => {
      const a = u - HIT, z = u < HIT ? -9 * Math.pow(1 - u / HIT, 1.4) : .28 * Math.sin(Math.min(1, a / .45) * Math.PI) * Math.exp(-a);
      bus.position.set(0, 0, z); bus.rotation.x = a > 0 && a < .6 ? Math.sin(a * 22) * .02 * (1 - a / .6) : 0; dent.visible = a > 0;
      const open = u < HIT ? 1 - ease((u - HIT + .14) / .14) : 0, G = gripBar(R, [-.82, -.32, .18, .68], open);
      // el tampona ondan ulasir: temas aninda parmaklar cubugun yuzeyine oturur
      const reach = V(0, 0, 0).set(0, -(1 - ease(u / .6)) * 1.6, (1 - ease(u / .6)) * 1.4 + (u >= HIT ? z : 0));
      G.wrist.set(-.05, -.55 - open * .1, .95);                     // avuc on-altta: kol kameraya dogru
      const flip = p => V(p.x, p.y, p.z).add(reach);
      hand.pose({ fingers: G.fingers.map(f => f.map(p => flip(V(p.x, p.y, -p.z)))), thumb: [V(-.85, -.3, .62), V(-.55, -.56, .2), V(-.22, -.6, -.08)].map(flip), wrist: flip(G.wrist), elbow: flip(V(-1.9, -1.5, 2.2)), camera: V(.35, .5, .8).normalize() });
      spark(V(.5, .2, .4 + z), a / .7);
      const sh = a > 0 && a < .45 ? (1 - a / .45) * .1 : 0;
      return { pos: V(1.3 + Math.sin(u * 95) * sh, 1.6 + Math.cos(u * 77) * sh, 5.5), look: V(-.1, .15, 0), focus: V(0, .2, .5 + reach.z) };
    };
  },
  shoes(g) {                                  // ayakkabilar islak yolda geri kayar
    floor(g, 0, '#4c5562'); puddles(g, 0);
    const shoes = [[-.75, .35], [.85, -.35]].map(([x, z]) => {
      const s = new THREE.Group(); g.add(s); s.position.set(x, 0, z);
      const body = ball(s, .5, '#3a2450', .12, .34, 0, .05); body.scale.set(1.45, .72, .9);
      box(s, 1.5, .14, .92, '#d9d4e6', .14, .07, 0, .03); ball(s, .2, PATCH, -.46, .45, .2, .08).scale.set(1, .7, .7);
      limb(s, .27, '#241a2e').set(V(-.1, .5, 0), V(-.35, 4.2, 0));
      return { s, x, z };
    });
    const spark = drops(g, 60, '#ffd067', .045), water = drops(g, 40, '#dcefff', .05), marks = shoes.map(o => box(g, 1, .012, .3, '#15151c', 0, .008, o.z, 0));
    return u => {
      const dx = -1.5 * ease(u / 1.6), moving = u < 1.5;
      shoes.forEach((o, i) => { o.s.position.x = o.x + dx; const len = Math.max(.01, -dx); marks[i].scale.x = len; marks[i].position.x = o.x + .8 + dx + len / 2; });
      [spark, water].forEach((list, n) => list.forEach((m, i) => {
        const o = shoes[i % 2], q = (u * 3 + rand(i + n * 50)) % 1; m.visible = moving;
        m.position.set(o.x + dx + .8 + q * (.6 + rand(i) * 1.8), .06 + Math.sin(q * 3.1) * rand(i + 4) * (n ? .9 : .6), o.z + (rand(i + 8) - .5) * .9); m.scale.setScalar(1 - q);
      }));
      return { pos: V(2.6, 1.5, 5.4), look: V(-.3, .75, 0), focus: V(dx, .4, .3) };
    };
  },
  palm(g) {                                   // kendi eline bakis
    const hand = makeHand(g);
    return u => {
      const sh = V(Math.sin(u * 43) * .018, Math.cos(u * 37) * .018, 0), curl = .12 + .1 * Math.sin(u * 3.2);
      const F = [0, 1, 2, 3].map(i => { const x = -.6 + i * .4, fan = (i - 1.5) * .14, len = [.5, .58, .54, .44][i]; let p = V(x, .35, 0); const pts = [p.clone()]; for (let j = 1; j <= 3; j++) { const a = curl * j; p = p.clone().add(V(Math.sin(fan), Math.cos(a), Math.sin(a)).multiplyScalar(len * (1 - j * .1))); pts.push(p); } return pts.map(q => q.add(sh)); });
      hand.pose({ fingers: F, thumb: [V(-.55, -.25, .05), V(-1.02, .14, .18 + curl * .3), V(-1.22, .64, .3 + curl * .5)].map(q => q.add(sh)), wrist: V(0, -.75, 0).add(sh), elbow: V(.9, -3.4, .4), camera: V(0, 0, 1) });
      return { pos: V(.25, .35, 6.2 - .25 * ease(u / 2)), look: V(0, .1, 0), focus: V(0, .3, 0) };
    };
  },
  cup(g) {                                    // bardak el arasinda ezilir: parmaklar bardagin yuzeyinde
    floor(g, -1.6, '#8a664a', 60, 40).position.z = -14;
    const H = 2.0, R0 = y => .58 + .17 * ((y + H / 2) / H), YM = -.05;
    const R = (y, k) => R0(y) * (1 - .52 * k * Math.exp(-(((y - YM) / .52) ** 2)));
    const geo = new THREE.LatheGeometry([...Array(41)].map((_, i) => new THREE.Vector2(1, -H / 2 + i * H / 40)), 64);
    const base = geo.attributes.position.array.slice(), cupG = new THREE.Group(); g.add(cupG);
    const cup = add(cupG, geo, toon('#f4eee0', { side: THREE.DoubleSide })), line = add(cupG, geo, ink), sleeve = add(cupG, new THREE.BufferGeometry(), toon('#c06a4c'));
    const rim = add(cupG, new THREE.TorusGeometry(1, .06, 10, 64), toon('#fffaf0'), 0), coffee = add(cupG, new THREE.CircleGeometry(1, 48), toon('#6b3d22')); coffee.rotation.x = rim.rotation.x = -Math.PI / 2;
    const hand = makeHand(g), splash = drops(g, 60, '#7a4426', .055);
    const shape = k => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], r = R(y, k); p.setXYZ(i, x * r, y, z * r); }
      p.needsUpdate = true; geo.computeVertexNormals();
      line.scale.set(1.035, 1.012, 1.035);
      sleeve.geometry.dispose(); sleeve.geometry = new THREE.LatheGeometry([...Array(13)].map((_, i) => { const y = -.62 + i * .04; return new THREE.Vector2(R(y, k) + .018, y); }), 64);
      rim.scale.setScalar(R(H / 2, k)); rim.position.y = H / 2; coffee.scale.setScalar(R(H / 2 - .12, k) - .02); coffee.position.y = H / 2 - .12 + k * .16;
    };
    const OBJ = {
      cup: { body: '#f4eee0', band: '#c06a4c', drink: '#6b3d22', crush: true },
      can: { body: '#c9d2de', band: '#d6392f', drink: '#3a1c12', crush: true },
      bottle: { body: '#9fd4ef', band: '#2f6fb5', drink: '#dff3ff', crush: true },
      glass: { body: '#cfeaf2', band: '#cfeaf2', drink: '#f0a23c', crush: false },
    };
    let shown = '';
    return (u, o) => {
      const name = OBJ[o.object] ? o.object : 'cup', d = OBJ[name];
      if (name !== shown) { shown = name; const set = (m, c) => m.material.color.set(c).convertSRGBToLinear(); set(cup, d.body); set(sleeve, d.band); set(coffee, d.drink); splash.forEach(m => set(m, d.drink)); }
      const CR = d.crush ? o.at ?? 1.35 : 1e9, grab = ease(u / .8), k = ease((u - CR) / .35), open = 1 - grab;
      shape(k);
      // parmak eklemleri: bardagin o yukseklikteki yaricapi + parmak yaricapi  -> her zaman temas
      const P = (y, deg, off = 0) => { const a = deg * Math.PI / 180, r = R(y, k) + FR * .9 + off; return V(Math.cos(a) * r, y, Math.sin(a) * r); };   // 180 sol, 90 on
      const ys = [.36, .02, -.32, -.64], F = ys.map((y, i) => [188, 152, 118, 86].map((d, j) => P(y, d + i * 3, open * (.15 + j * .28))));
      const T = [P(-.35, 215, open * .3), P(-.12, 252, open * .45), P(.16, 290, open * .6)];
      const wrist = P(-.3, 200, .34 + open * .5), shift = V(-open * 1.4, 0, open * .3);
      hand.pose({ fingers: F.map(f => f.map(p => p.add(shift))), thumb: T.map(p => p.add(shift)), wrist: wrist.add(shift), elbow: V(-3.4, -1.3, 1.1).add(shift), camera: V(.2, .35, .9).normalize() });
      splash.forEach((m, i) => {
        const q = u - CR - .1 - rand(i + 3) * .12; m.visible = q > 0;
        if (q <= 0) return;
        const a = rand(i) * 6.28, v = .4 + rand(i + 1) * 1.6, y = H / 2 + (2.2 + rand(i + 2) * 2.4) * q - 7 * q * q;
        m.position.set(Math.cos(a) * v * q * 2, Math.max(-1.57, y), Math.sin(a) * v * q * 2); m.scale.set(1, y < -1.57 ? .25 : 1, 1);
      });
      return { pos: V(.9, 1.75, 6.6), look: V(-.15, .02, 0), focus: V(0, 0, .8) };
    };
  },
  handle(g) {                                 // kapi kolu: el kolun cocugu, birlikte doner
    box(g, 5.4, 8.5, .4, '#8b664b', 1.0, -.2, -.62); for (const y of [1.9, -2.2]) box(g, 3.6, 2.6, .1, '#77553d', 1.3, y, -.38);
    box(g, .5, 8.6, .5, '#d9cdb8', -1.95, -.2, -.6); box(g, 8, 9, .2, '#b9a58c', -5.6, 0, -.8);
    const plate = box(g, .72, 1.5, .14, '#d9b25c', -1.0, -.1, -.33);
    const pivot = new THREE.Group(); g.add(pivot); pivot.position.set(-1.0, 0, .12);
    const R = .19; limb(pivot, R, '#f0cf78').set(V(0, 0, 0), V(2.25, 0, 0)); limb(pivot, .14, '#d9b25c').set(V(0, 0, -.4), V(0, 0, 0));
    const hand = makeHand(pivot), cracks = [...Array(7)].map((_, i) => { const a = i * .9 + .3, m = box(g, .05, .5 + rand(i) * .5, .02, '#150d09', -1 + Math.cos(a) * .8, -.1 + Math.sin(a) * 1.15, -.36, 0); m.rotation.z = a - Math.PI / 2; return m; });
    return u => {
      const grab = ease(u / .7), turn = ease((u - .85) / .45), twist = ease((u - 1.5) / .3), open = 1 - grab;
      pivot.rotation.z = -.5 * turn - .62 * twist; pivot.position.y = -.12 * twist;
      const G = gripBar(R, [.86, 1.27, 1.68, 2.09], open), lift = V(0, open * .9, open * .5);
      hand.pose({ fingers: G.fingers.map(f => f.map(p => p.add(lift))), thumb: G.thumb.map(p => p.add(lift)), wrist: G.wrist.add(lift), elbow: V(4.3, 1.5, 1.2).add(lift), camera: V(0, .2, 1).normalize() });
      cracks.forEach(c => { c.visible = twist > .5; }); plate.rotation.z = -.18 * twist;
      const sh = u > 1.5 && u < 1.85 ? (1.85 - u) * .12 : 0;
      return { pos: V(1.5 + Math.sin(u * 90) * sh, .7 + Math.cos(u * 70) * sh, 7.2), look: V(.25, -.15, 0), focus: V(.4, 0, .2) };
    };
  },
  pinch(g) {                                  // iki parmakla yakalama: sinek, bozuk para, boncuk
    const hand = makeHand(g);
    const thing = new THREE.Group(); g.add(thing);
    const fly = new THREE.Group(), coin = new THREE.Group(); thing.add(fly, coin);
    const body = ball(fly, .17, '#2c2f3a', 0, 0, 0, .08); body.scale.set(1.35, 1, 1);
    ball(fly, .11, '#2c2f3a', -.27, .04, 0, .1); for (const z of [-.07, .07]) ball(fly, .065, '#c0392b', -.33, .07, z, .12);
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xdceeff, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false });
    const wings = [-1, 1].map(side => { const w = new THREE.Group(); fly.add(w); w.position.set(.14, .06, .1 + side * .08); const m = add(w, new THREE.CircleGeometry(.2, 24), wingMat); m.scale.set(.6, 1.5, 1); m.position.set(.2, .16, side * .06); m.rotation.z = -1.0; return w; });
    const legs = [...Array(6)].map((_, i) => { const l = limb(fly, .012, '#15161d'); return l; });
    const disc = add(coin, new THREE.CylinderGeometry(.34, .34, .12, 40), toon('#e9b93a'), .05); disc.rotation.x = Math.PI / 2;
    add(coin, new THREE.TorusGeometry(.24, .02, 8, 32), toon('#a97b12')).position.z = .07;
    const trail = [...Array(14)].map(() => add(g, new THREE.SphereGeometry(.018, 8, 6), new THREE.MeshBasicMaterial({ color: 0xbfc8da, transparent: true, opacity: .7 })));
    const path = u => V(-.5 + Math.sin(u * 5.3) * 1.25 + Math.sin(u * 11) * .25, .25 + Math.sin(u * 7.1) * .75 + Math.cos(u * 13) * .18, Math.sin(u * 4.1) * .6);
    return (u, o) => {
      const isFly = (o.object || 'fly') === 'fly', at = o.at ?? 1.2, close = ease((u - at + .16) / .16), come = ease((u - at + .6) / .5);
      fly.visible = isFly; coin.visible = !isFly;
      const held = isFly ? V(0, Math.sin(u * 38) * .012 * (u > at), 0) : V(0, 0, 0);
      const p = isFly && u < at ? path(u).lerp(V(0, 0, 0), ease((u - at + .3) / .3)) : held;
      thing.position.copy(p); thing.rotation.z = isFly && u < at ? Math.sin(u * 9) * .3 : 0;
      wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (u < at ? .5 + Math.sin(u * 140) * .55 : .35 + Math.max(0, Math.sin(u * 17)) * .25); });
      legs.forEach((l, i) => { const x = -.12 + (i % 3) * .12, z = i < 3 ? .1 : -.1, k = Math.sin(u * 24 + i * 2) * .05; l.set(V(x, -.12, z * .5), V(x + k, -.3, z * 1.7)); });
      trail.forEach((m, i) => { m.visible = isFly && u < at - .1 && u > i * .035; if (m.visible) m.position.copy(path(u - (i + 1) * .035)); });
      // temas: parmak ucu merkezi = nesnenin yuzeyi + parmak yaricapi
      const half = (isFly ? .17 : .34) + FR * .82, gap = half + (1 - close) * .55;
      const shift = V((1 - come) * 4.2, -(1 - come) * .8, 0), S = q => q.add(shift);
      const F = [
        [V(1.25, .55, .06), V(.75, .9, .04), V(.3, gap + .28, .02), V(0, gap, 0)],
        [V(1.32, .68, -.2), V(1.0, 1.26, -.24), V(.6, 1.42, -.28), V(.24, 1.28, -.3)],
        [V(1.6, .66, -.42), V(1.46, 1.42, -.5), V(1.12, 1.72, -.55), V(.76, 1.68, -.6)],
        [V(1.88, .52, -.62), V(1.94, 1.24, -.74), V(1.74, 1.66, -.82), V(1.42, 1.82, -.88)],
      ].map(f => f.map(S));
      hand.pose({ fingers: F, thumb: [V(1.25, -.52, .22), V(.55, -gap - .24, .12), V(0, -gap, 0)].map(S), wrist: S(V(1.95, .02, -.18)), elbow: S(V(4.6, -1.5, .9)), camera: V(0, .2, 1).normalize() });
      const pop = u > at && u < at + .3 ? (at + .3 - u) * .18 : 0;
      return { pos: V(.25, .6, 6.2 - .5 * ease((u - at) / .5) - pop), look: V(.25 + (1 - close) * -.1, .46, 0), focus: V(0, 0, 0) };
    };
  },
  press(g) {                                  // tek parmakla basma: dugme parmagin altinda coker
    floor(g, -1.6, '#8a664a', 60, 40).position.z = -14;
    box(g, 2.6, .5, 2.0, '#cfd3de', 0, -1.15, 0, .02);
    add(g, new THREE.CylinderGeometry(.72, .78, .16, 40), toon('#555a6b'), .03).position.set(0, -.84, 0);
    const cap = add(g, new THREE.CylinderGeometry(.55, .6, .34, 40), toon('#e0483a'), .04);
    const hand = makeHand(g), spark = sparks(g);
    return (u, o) => {
      const at = o.at ?? 1.0, down = ease((u - at) / .18), top = -.48 - down * .2;
      cap.position.set(0, top - .17, 0);
      const tipY = Math.max(top + FR * .82, top + FR * .82 + (at - u) * 1.6);          // temas: ucun alti = dugmenin ustu
      const d = tipY - (top + FR * .82), S = q => q.add(V(d * .5, d, 0));
      const dy = top + .48, F = [
        [V(.75, .45, .1), V(.4, .38, .08), V(.12, .02 + dy * .5, .03), V(0, top + FR * .82, 0)],
        [V(1.05, .52, -.22), V(.72, .74, -.26), V(.52, .42, -.24), V(.56, .14, -.2)],
        [V(1.34, .48, -.5), V(1.06, .76, -.58), V(.86, .46, -.56), V(.9, .18, -.52)],
        [V(1.6, .36, -.74), V(1.38, .62, -.86), V(1.2, .36, -.86), V(1.22, .12, -.82)],
      ].map(f => f.map(S));
      hand.pose({ fingers: F, thumb: [V(.95, -.05, .36), V(.5, -.12, .42), V(.3, -.2, .3)].map(S), wrist: S(V(1.75, .6, -.2)), elbow: S(V(4.2, 2.4, .6)), camera: V(0, .3, 1).normalize() });
      spark(V(0, top, .5), (u - at) / .6, 1.6);
      return { pos: V(-.6, 1.3, 6.0), look: V(.25, -.2, 0), focus: V(0, -.4, .2) };
    };
  },
  ruler(g) {                                  // tampon ile cocugun ayakkabisi arasi: 30 cm cetvel
    floor(g, 0, '#4c5562'); puddles(g, 0);
    const L = 3.0;                                                   // 30 cm = 3 birim
    const rul = box(g, L + .16, .08, .5, '#ffd84a', 0, .06, .45, .02);
    for (let i = 0; i <= 30; i++) { const m = box(g, .014, .005, i % 5 ? .12 : .22, '#221a08', -L / 2 + i * .1, .103, .45 - .19 + (i % 5 ? 0 : .05), 0); m.userData.keep = true; }
    for (const n of [0, 10, 20, 30]) { const t = label(String(n), .42, .2, '#221a08'); t.rotation.x = -Math.PI / 2; t.position.set(-L / 2 + n * .1, .105, .58); g.add(t); }
    // otobus tamponu (sag) ve cocugun ayakkabisi (sol) cetvelin iki ucuna degiyor
    const bar = add(g, new THREE.CylinderGeometry(.34, .34, 2.6, 32), toon('#a4a2b2'), .03); bar.rotation.x = Math.PI / 2; bar.position.set(L / 2 + .34, .55, 0);
    box(g, 2.4, 2.4, 1.4, '#e8a63c', L / 2 + 1.9, 1.9, -.5); const wh = add(g, new THREE.TorusGeometry(.6, .24, 18, 40), toon('#221e29')); wh.position.set(L / 2 + 1.9, .84, .25);
    const shoe = ball(g, .42, '#2f5a4e', -L / 2 - .61, .3, 0, .05); shoe.scale.set(1.45, .72, .9); box(g, 1.22, .12, .78, '#e8e4ee', -L / 2 - .61, .06, 0, .03);
    limb(g, .22, '#241a2e').set(V(-L / 2 - .7, .45, 0), V(-L / 2 - .9, 3.6, 0));
    return u => ({ pos: V(.1, 2.5 - .2 * ease(u / 3), 6.4), look: V(0, .45, 0), focus: V(0, .1, .45), mag: V(0, .1, .45) });
  },
};

export function createInserts(scene, at = V(0, 0, 16)) {
  const key = new THREE.DirectionalLight(0xfff0dc, 2.1); key.position.set(-4, 7, 9);
  const back = new THREE.DirectionalLight(0xffb070, 1.6); back.position.set(6, 3, -2);
  scene.add(key, back, new THREE.HemisphereLight(0xcfe0ff, 0x4a3a50, 1.35));
  const made = {}, LIFT = { palm: 1.6, cup: 1.6, handle: 3.0, bumper: 2.4, pinch: 2.6, press: 1.6 };   // yakin plan zeminin altini gormesin
  for (const [name, build] of Object.entries(PLANS)) { const g = new THREE.Group(); g.position.copy(at); g.position.y += LIFT[name] || 0; g.visible = false; scene.add(g); made[name] = { g, run: build(g) }; }
  return {
    hide() { for (const m of Object.values(made)) m.g.visible = false; },
    show(name, u, o = {}) {
      this.hide(); const m = made[name]; m.g.visible = true;
      const c = m.run(Math.max(0, u), o), p = m.g.position;
      return { pos: c.pos.add(p), look: c.look.add(p), focus: c.focus.add(p), mag: c.mag?.add(p) };
    },
  };
}
