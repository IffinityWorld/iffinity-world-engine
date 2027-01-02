// artchar.js — onayli cizimden 3B karakter (Alex, Eli). Sekil taklit edilmez: her parca (bas, govde, kollar,
// bacaklar) ON cizimdeki hattindan sisirilir, derinligi YAN cizimden alinir, uzerine cizimin KENDISI giydirilir.
// Kameraya gore on / yan / arka cizim secilir (setView). Olculer front.png pikselidir.
import * as THREE from 'three';
import { canvasArt, joint } from './yuz.js';

const S = 400, GROUND = 942, STEP = 3, OUT = 9;
// ON ve ARKA: front.png/back.png pikselleri. YAN: body/arm/foot.png pikselleri (rig.json ile ayni yerlesim).
const CFG = {
  alex: {
    cx: 205, headW: 185, ground: 942, neck: 347, hip: 648, legColor: '#1d1021', side: { shoulderX: 200, cx: 212, hip: 625, ankle: 872, foot: [120, 852], ground: 945, neck: 362, shoulder: 425 },
    armL: [[130, 408], [142, 445], [130, 520], [116, 600], [124, 694], [30, 694], [30, 540], [96, 436]],
    armR: [[278, 408], [312, 430], [392, 540], [392, 694], [286, 694], [296, 600], [280, 520], [268, 440]],
  },
  eli: {
    cx: 256, headW: 210, ground: 992, neck: 348, hip: 665, legColor: '#2c272d', side: { shoulderX: 248, cx: 268, hip: 640, ankle: 915, foot: [174, 896], ground: 993, neck: 362, shoulder: 440 },
    armL: [[168, 420], [178, 442], [162, 500], [146, 600], [141, 718], [48, 718], [48, 560], [120, 462]],
    armR: [[346, 420], [392, 466], [462, 560], [462, 718], [368, 718], [371, 600], [355, 500], [336, 442]],
  },
};

const load = async url => { const i = new Image(); i.src = url; await i.decode(); return i; };
function pixels(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data;
}
const inPoly = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
// maskenin kenarina uzaklik (piksel), iki gecisli
function distance(mask, W, H) {
  const d = new Float32Array(W * H); for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e6 : 0;
  const relax = (x, y, dx, dy, c) => { const i = y * W + x, X = x + dx, Y = y + dy, v = (X < 0 || Y < 0 || X >= W || Y >= H ? 0 : d[Y * W + X]) + c; if (v < d[i]) d[i] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { relax(x, y, -1, 0, 1); relax(x, y, 0, -1, 1); relax(x, y, -1, -1, 1.414); relax(x, y, 1, -1, 1.414); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { relax(x, y, 1, 0, 1); relax(x, y, 0, 1, 1); relax(x, y, 1, 1, 1.414); relax(x, y, -1, 1, 1.414); }
  return d;
}
const bbox = (data, W, H, y0, y1) => { let a = W, b = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 128) { a = Math.min(a, x); b = Math.max(b, x); } return [a, b]; };

const VERT = `uniform float grow; varying vec3 vN; varying vec2 vUv;
void main() { vUv = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * grow, 1.0); }`;
// yuzeyin yan kisimlarinda cizim esnemesin diye yumusatilmis renk kullanilir
const FRAG = `uniform sampler2D mask, art, soft; uniform float ink; varying vec3 vN; varying vec2 vUv;
void main() {
  float facing = abs(normalize(vN).z);
  if (facing > 0.45 && texture2D(mask, vUv).r < 0.5) discard;
  if (ink > 0.5) { gl_FragColor = vec4(0.031, 0.016, 0.039, 1.0); return; }
  vec4 sharp = texture2D(art, vUv), blur = texture2D(soft, vUv);
  vec4 c = mix(blur, sharp, smoothstep(0.04, 0.3, facing));
  gl_FragColor = vec4(c.a > 0.25 ? c.rgb : vec3(0.031, 0.016, 0.039), 1.0);
}`;

const tex = src => { const t = new THREE.Texture(src); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
const softened = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.filter = 'blur(9px)'; g.drawImage(img, 0, 0); return tex(c); };

// bir cizimin maskelenen parcasini siserir. Yerel eksenler: x = cizimde saga, y = yukari, z = derinlik.
function inflate(sheet, part, cx, ground, ox = 0, oy = 0) {
  const { data: F, W, H } = sheet, mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = F[(y * W + x) * 4 + 3] > 128 && part.in(x + ox, y + oy) ? 1 : 0;
  const d = distance(mask, W, H);
  const mc = document.createElement('canvas'); mc.width = W; mc.height = H;
  const mg = mc.getContext('2d'), md = mg.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { const v = d[i] > OUT * .6 ? 255 : 0; md.data.set([v, v, v, 255], i * 4); }
  mg.putImageData(md, 0, 0);
  const dist = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.max(0, d[y * W + x] - OUT * .6);
  const zAt = (x, y, s) => {                                   // on ve arka yuzeyin derinligi (kesit yuvarlak)
    const k = dist(x, y), R = Math.min(part.round, part.depth), q = Math.min(k / R, 1);
    return (part.zc || 0) + s * Math.sqrt(q * (2 - q)) * part.depth;
  };
  const nx = Math.ceil(W / STEP), ny = Math.ceil(H / STEP), pos = [], uv = [], idx = [], id = [new Map(), new Map()];
  const near = (i, j) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (dist((i + a) * STEP, (j + b) * STEP) > 0) return true; return false; };
  const vert = (i, j, s) => {
    const key = j * nx + i, m = id[s > 0 ? 0 : 1]; if (m.has(key)) return m.get(key);
    const x = i * STEP, y = j * STEP, edge = dist(x, y) <= 0;
    if (edge && s < 0 && id[0].has(key)) { m.set(key, id[0].get(key)); return m.get(key); }   // kenar ortak
    pos.push((x + ox - cx) / S, (ground - y - oy) / S, (edge ? part.zc || 0 : zAt(x, y, s)) / S); uv.push(x / W, 1 - y / H);
    m.set(key, pos.length / 3 - 1); return m.get(key);
  };
  for (const s of [1, -1]) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [[i, j], [i, j + 1], [i + 1, j], [i + 1, j + 1]];
    if (!c.every(([a, b]) => near(a, b))) continue;
    const [a, b, e, f] = c.map(([a, b]) => vert(a, b, s));
    if (s > 0) idx.push(a, b, e, e, b, f); else idx.push(a, e, b, e, f, b);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const maskTex = tex(mc);
  const mat = ink => new THREE.ShaderMaterial({ uniforms: { grow: { value: ink ? (part.grow || OUT) / S : 0 }, ink: { value: ink }, mask: { value: maskTex }, art: { value: sheet.art }, soft: { value: sheet.soft } },
    vertexShader: VERT, fragmentShader: FRAG, side: ink ? THREE.BackSide : THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat(0)); mesh.name = part.id; mesh.add(new THREE.Mesh(geo, mat(1)));
  return mesh;
}

// Capraz (3/4) bakis icin cizimin kendisi silindir gibi cevrilir: dis hat sabit kalir, yuz ve kiyafet ayrintilari
// donus yonune kayar. Yalnizca ARKA capraz icin kullanilir (onden capraz kullanicinin cizimidir).
function turned(sheet, C, cx, k) {
  const { data: src, W, H } = sheet, out = new ImageData(W, H), inv = [];
  const kAt = y => { const t = Math.max(0, Math.min(1, (y - C.neck + 24) / 48)); return k * (y < C.neck + 24 ? 1 - .65 * t : .35 * Math.max(0, (C.hip - y) / (C.hip - C.neck - 24))); };
  const back = (x, y) => { const q = kAt(y), t = (x - cx) / C.headW; return !q || Math.abs(t) >= 1 ? x : cx + C.headW * (1 - Math.sqrt(1 - 4 * q * (t - q))) / (2 * q); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.max(0, Math.min(W - 1.001, back(x, y))), i = Math.floor(u), f = u - i, a = (y * W + i) * 4, o = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) out.data[o + c] = src[a + c] * (1 - f) + src[a + 4 + c] * f;
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(out, 0, 0);
  return { sheet: { data: out.data, W, H, art: tex(cv), soft: softened(cv) }, back };
}

// CAPRAZ: kullanicinin cizdigi 3/4 gorunumun kendisi (quarter.png, yuzu sola donuk; saga donus aynalanir).
export async function quarterDrawing(name, cx, ground, grow) {
  const img = await load(`/characters/toon/${name}/quarter.png`);
  const face = canvasArt(img, name, 'quarter');
  const sheet = { data: pixels(img), W: img.width, H: img.height, art: face.tex, soft: softened(img) };
  const pair = [1, -1].map(dir => {
    const g = new THREE.Group(); g.add(inflate(sheet, { id: 'quarter', in: () => true, depth: 24, round: 24, grow }, cx, ground));
    g.scale.x = dir; return g;
  });
  pair.paint = face.paint; return pair;
}

// Yan gorunus: kullanicinin yan cizimi (govde + kol + ayak), bacaklar kalcadan ayaga silindir.
function buildSide(side, sheet, A, C, bodyParts, grow) {
  const upper = new THREE.Group(); side.add(upper);              // govde + kollar: yururken hafif inip cikar
  for (const part of bodyParts) upper.add(inflate(sheet.body, { ...part, grow }, A.cx, A.ground));
  const limbs = [];
  for (const s of [-1, 1]) {
    const armMesh = inflate(sheet.arm, { id: 'arm' + s, in: () => true, depth: 32, round: 32, zc: s * 84, grow }, A.cx, A.ground);
    const arm = joint(upper, armMesh, (A.shoulderX - A.cx) / S, (A.ground - A.shoulder) / S);
    const shoe = inflate(sheet.foot, { id: 'shoe' + s, in: () => true, depth: 48, round: 40, zc: s * 78, grow }, A.cx, A.ground, A.foot[0], A.foot[1]);
    side.add(shoe);
    const a = new THREE.Vector3(0, (A.ground - A.hip) / S, s * 40 / S), b = new THREE.Vector3(0, (A.ground - A.ankle) / S, s * 78 / S);
    const bones = [[17, C.legColor, 0], [17 + (grow || OUT), '#08040a', 1]].map(([r, color, order]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(r / S, r / S, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color, side: order ? THREE.BackSide : THREE.FrontSide }));
      side.add(leg); return leg;
    });
    // dx: ileri (+x), lift: yerden yukseklik, hipY: kalcanin inip cikmasi (dunya birimi)
    const step = (dx, lift, hipY) => {
      shoe.position.set(dx, lift, 0);
      const h = a.clone(); h.y += hipY; const f = b.clone(); f.x += dx; f.y += lift;
      const d = f.sub(h), mid = h.clone().addScaledVector(d, .5), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      for (const leg of bones) { leg.position.copy(mid); leg.quaternion.copy(q); leg.scale.y = d.length(); }
    };
    step(0, 0, 0); limbs.push({ s, arm, step });
  }
  return { upper, limbs };
}
function poseSide(upper, limbs, p, nearSide) {
  const R = Math.PI / 180, walking = p.walk != null, bob = walking ? 0.018 * Math.cos(p.walk * Math.PI * 4) : 0;
  upper.position.y = bob;
  for (const L of limbs) {
    const ph = walking ? (p.walk + (L.s > 0 ? .5 : 0)) % 1 : 0, ST = .6, stride = 150 / S;
    const u = (ph - ST) / (1 - ST), dx = !walking ? 0 : ph < ST ? stride * (.5 - ph / ST) : stride * (-.5 + u * u * (3 - 2 * u));
    L.step(dx, walking && ph >= ST ? (36 / S) * Math.sin(Math.PI * u) : 0, bob);
    L.arm.rotation.z = (walking ? -22 * R * Math.cos(ph * Math.PI * 2) : 0) + (L.s === nearSide ? (p.reach || 0) * R : 0);
  }
}

// Maya'nin yan gorunusu (on ve arka modeli sekillerden, yani chars3d.js'ten gelir)
export async function mayaSide(grow) {
  const A = { shoulderX: 160, cx: 167, hip: 625, ankle: 872, foot: [70, 846], ground: 945, shoulder: 420 }, C = { legColor: '#221d24' };
  const [body, arm, foot] = await Promise.all(['body', 'arm', 'foot'].map(n => load(`/characters/toon/maya/${n}.png`)));
  const sheet = {};
  for (const [k, img] of Object.entries({ body, arm, foot })) sheet[k] = { data: pixels(img), W: img.width, H: img.height, art: tex(img), soft: softened(img) };
  const face = canvasArt(body, 'maya', 'side'); sheet.body.art = face.tex;
  const side = new THREE.Group(), { upper, limbs } = buildSide(side, sheet, A, C, [{ id: 'body', in: () => true, depth: 80, round: 56 }], grow);
  side.userData.pose = p => { face.paint(p); poseSide(upper, limbs, p, 0); };
  return side;
}

export async function artChar(name) {
  const C = CFG[name], A = C.side, base = `/characters/toon/${name}/`;
  const names = ['front', 'back', 'body', 'arm', 'foot'];
  const imgs = await Promise.all(names.map(v => load(base + v + '.png')));
  const sheet = Object.fromEntries(names.map((v, i) => [v, { data: pixels(imgs[i]), W: imgs[i].width, H: imgs[i].height, art: tex(imgs[i]), soft: softened(imgs[i]) }]));
  const faces = { front: canvasArt(imgs[0], name, 'front'), body: canvasArt(imgs[2], name, 'side') };
  sheet.front.art = faces.front.tex; sheet.body.art = faces.body.tex;
  const root = new THREE.Group(), front = new THREE.Group(), back = new THREE.Group(), side = new THREE.Group();
  root.add(front, back, side);

  // ---- on ve arka: ayni parca sinirlari (arkada aynali)
  const parts = [
    { id: 'head', in: (x, y) => y <= C.neck + 6, depth: 100, round: 70 },
    { id: 'torso', in: (x, y) => y > C.neck - 8 && y <= C.hip && !inPoly(x, y, C.armL) && !inPoly(x, y, C.armR), depth: 58, round: 46 },
    { id: 'armL', in: (x, y) => inPoly(x, y, C.armL), depth: 34, round: 34, zc: 6 },
    { id: 'armR', in: (x, y) => inPoly(x, y, C.armR), depth: 34, round: 34, zc: 6 },
    { id: 'legL', in: (x, y) => y > C.hip - 14 && y <= 858 + C.ground - 942 && x < C.cx && !inPoly(x, y, C.armL), depth: 19, round: 19 },
    { id: 'legR', in: (x, y) => y > C.hip - 14 && y <= 858 + C.ground - 942 && x >= C.cx && !inPoly(x, y, C.armR), depth: 19, round: 19 },
    { id: 'shoeL', in: (x, y) => y > 850 + C.ground - 942 && x < C.cx, depth: 68, round: 46, zc: 14 },
    { id: 'shoeR', in: (x, y) => y > 850 + C.ground - 942 && x >= C.cx, depth: 68, round: 46, zc: 14 },
  ];
  const mid = s => { let a = s.W, b = 0; for (let y = 0; y < C.neck; y++) for (let x = 0; x < s.W; x++) if (s.data[(y * s.W + x) * 4 + 3] > 128) { a = Math.min(a, x); b = Math.max(b, x); } return (a + b) / 2; };
  const backCx = mid(sheet.back) + (C.cx - mid(sheet.front));
  const frontArm = {};
  for (const p of parts) {
    const fm = inflate(sheet.front, p, C.cx, C.ground);
    const top = p.id === 'armL' ? C.armL : p.id === 'armR' ? C.armR : null;
    if (top) { const [x, y] = [(top[0][0] + top.at(-1)[0]) / 2, (top[0][1] + top.at(-1)[1]) / 2 + 14]; frontArm[p.id] = joint(front, fm, (x - C.cx) / S, (C.ground - y) / S); }
    else front.add(fm);
    back.add(inflate(sheet.back, { ...p, zc: -(p.zc || 0), in: (x, y) => p.in(C.cx - (x - backCx), y) }, backCx, C.ground));
  }
  back.rotation.y = Math.PI;

  // ---- yan: cizimin yan gorunumu; derinlik ekseni karakterin genisligi olur
  const { upper, limbs } = buildSide(side, sheet, A, C, [
    { id: 'head', in: (x, y) => y <= A.neck + 4, depth: 108, round: 74 },
    { id: 'torso', in: (x, y) => y > A.neck - 10, depth: 68, round: 48 }]);
  side.rotation.y = -Math.PI / 2;

  // ---- capraz: dir = +1 yuz ekranda sola donuk, -1 saga; rear = arkadan capraz
  const quarter = (dir, rear) => {
    const g = new THREE.Group(), base = rear ? sheet.back : sheet.front, cx = rear ? backCx : C.cx;
    const T = turned(base, C, cx, dir * (rear ? .3 : -.37)), near = rear ? -dir : dir;
    const inPart = p => (x, y) => { const u = T.back(x, y); return p.in(rear ? C.cx - (u - backCx) : u, y); };
    for (const p of parts) {
      if (p.id.startsWith('shoe')) continue;
      const screen = (p.id.endsWith('L') ? -1 : 1) * (rear ? -1 : 1), limb = /^(arm|leg)/.test(p.id);
      const m = inflate(T.sheet, { ...p, in: inPart(p), zc: p.id.startsWith('arm') ? (screen === near ? 44 : -44) : p.zc }, cx, C.ground);
      if (limb) m.position.x = -screen * (p.id.startsWith('arm') ? (screen === near ? 22 : 16) : 8) / S;
      if (p.id === 'torso') m.scale.x = .86;
      g.add(m);
      if (p.id.startsWith('leg')) {                 // ayak yan cizimden: burnu donus yonune bakar
        const y = 852 + C.ground - 942; let sum = 0, n = 0;
        for (let x = 0; x < base.W; x++) if (base.data[(y * base.W + x) * 4 + 3] > 128 && inPart(p)(x, y)) { sum += x; n++; }
        if (!n) continue;
        const foot = inflate(sheet.foot, { id: 'foot', in: () => true, depth: 48, round: 40, zc: screen === near ? 40 : 14 }, A.cx, A.ground, A.foot[0], A.foot[1]);
        foot.scale.x = -dir; foot.position.set((sum / n - cx - screen * 6) / S, screen === near ? 0 : 10 / S, 0); g.add(foot);
      }
    }
    root.add(g); return g;
  };
  const pair = await quarterDrawing(name, C.cx, C.ground), [left, right] = pair;
  root.add(left, right);
  const quarters = { f1: left, f_1: right, b1: quarter(1, true), b_1: quarter(-1, true) };

  // yaw (derece): kamera karakteri hangi yandan goruyorsa o cizimden yapilan govde gosterilir
  root.userData.setView = yaw => {
    const n = ((yaw % 360) + 540) % 360 - 180, a = Math.abs(n), dir = n < 0 ? -1 : 1;
    front.visible = a < 20; side.visible = a >= 65 && a < 115; back.visible = a >= 160;
    const active = a >= 20 && a < 65 ? 'f' : a >= 115 && a < 160 ? 'b' : '';
    for (const [key, g] of Object.entries(quarters)) {
      g.visible = key === active + (dir < 0 ? '_1' : '1');
      g.rotation.y = n * Math.PI / 180;            // capraz cizim her zaman kameraya bakar
    }
  };
  root.userData.setView(0);

  // p: { walk (0..1 adim dongusu | null), raiseL, raiseR (on gorunuste kol, derece), reach (yan gorunuste yakin kol ileri, derece),
  //      blink, talk (0..1), expr }
  let nearSide = -1, held = null;
  root.userData.pose = (p = {}) => {
    faces.front.paint(p); faces.body.paint(p); pair.paint(p);
    const R = Math.PI / 180;
    frontArm.armL.rotation.z = -(p.raiseL || 0) * R; frontArm.armR.rotation.z = (p.raiseR || 0) * R;
    poseSide(upper, limbs, p, nearSide);
    if (held) held.mesh.rotation.z = -held.arm.rotation.z;          // bardak dik kalir
  };
  // yan gorunuste kameraya yakin ele nesne ver (yaw: 90 sola, -90 saga bakis)
  root.userData.hold = (mesh, yaw, hand) => {
    nearSide = yaw > 0 ? -1 : 1; const L = limbs.find(l => l.s === nearSide);
    const inner = L.arm.children[0];
    mesh.position.set((hand[0] - A.cx) / S - L.arm.position.x, (A.ground - hand[1]) / S - L.arm.position.y, nearSide * 125 / S);
    L.arm.add(mesh); held = { mesh, arm: L.arm, inner };
  };
  root.userData.pose();
  return root;
}
