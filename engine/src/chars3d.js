// chars3d.js — Alex, Maya ve Eli'nin gercek 3B modelleri.
// Tum olculer onayli ON cizimlerin piksel koordinatlaridir (characters/toon/<ad>/front.png): goz, vizor, sac ucu,
// yama, atki cizimde neredeyse modelde de oradadir. Renkler cizimlerden alinmistir. Tasarim degistirilmez.
import * as THREE from 'three';
import { artChar, quarterDrawing } from './artchar.js';

const S = 400, GROUND = 942;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// duz renk + tek golge tonu (cizim tarzi)
function flat(color) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvN = normalize(normalMatrix * normal);');
    sh.fragmentShader = 'varying vec3 vN;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', 'vec3 n = normalize(gl_FrontFacing ? vN : -vN);\ngl_FragColor.rgb *= mix(0.74, 1.0, smoothstep(-0.05, 0.05, dot(n, normalize(vec3(0.35, 0.5, 0.8)))));\n#include <dithering_fragment>');
  };
  return m;
}
// piksel bazinda kesim (puruzsuz kenar): py-z duzlemindeki elipsin icini atar
function notched(m, [py, z, ry, rz, zmax]) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = sh => {
    prev(sh);
    sh.vertexShader = 'varying vec3 vP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvP = position;');
    sh.fragmentShader = 'varying vec3 vP;\n' + sh.fragmentShader.replace('void main() {', `void main() {\n  if (pow((${(GROUND - py).toFixed(1)} - vP.y * ${S}.0) / ${ry.toFixed(1)}, 2.0) + pow((vP.z * ${S}.0 - ${z.toFixed(1)}) / ${rz.toFixed(1)}, 2.0) < 1.0) discard;\n  if (vP.z * ${S}.0 > ${zmax.toFixed(1)} && vP.y * ${S}.0 > ${(GROUND - 350).toFixed(1)}) discard;`);
  };
  m.customProgramCacheKey = () => key + 'notch';
  return m;
}
// kontur: arka yuzu normal boyunca sisirilmis murekkep kabugu
function hull(width) {
  const m = new THREE.MeshBasicMaterial({ color: '#08040a', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'hull' + width;
  return m;
}

// yalnizca DIS kontur: derinligi geriye itilmis kalin kabuk; karakterin kendi parcalari ustunu orter, silüette gorunur
function outer(width) {
  const m = hull(width);
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader
    .replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`)
    .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 back = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.7, 0.0));\ngl_Position.z = back.z / back.w * gl_Position.w;'); };
  m.customProgramCacheKey = () => 'outer' + width;
  return m;
}

function builder(cx, thick = 1) {
  const root = new THREE.Group();
  const P = (px, py, z = 0) => V((px - cx) / S, (GROUND - py) / S, z / S);
  function add(geo, color, outline = 6) {
    const m = new THREE.Mesh(geo, flat(color)); root.add(m);
    if (outline) m.add(new THREE.Mesh(geo, hull(outline / S)));
    if (outline && thick > 1) m.add(new THREE.Mesh(geo, outer(outline * thick / S)));
    return m;
  }
  // elipsoid (piksel merkez + yaricaplar); keep(px, py, z) false ise ucgen atilir (yuz acikligi vb.)
  function ball(px, py, z, rx, ry, rz, color, { outline = 6, keep, deform, rotZ = 0, cut } = {}) {
    const g = new THREE.SphereGeometry(1, 64, 48); const p = g.attributes.position, n = g.attributes.normal;
    const c = Math.cos(rotZ), s = Math.sin(rotZ);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * rx, y = p.getY(i) * ry, w = p.getZ(i) * rz;
      if (deform) [x, y, w] = deform(x, y, w);
      const X = x * c - y * s, Y = x * s + y * c, C = P(px, py, z);
      p.setXYZ(i, C.x + X / S, C.y + Y / S, C.z + w / S);
      const N = V(x / (rx * rx), y / (ry * ry), w / (rz * rz)).normalize(); n.setXYZ(i, N.x * c - N.y * s, N.x * s + N.y * c, N.z);
    }
    if (keep) {
      const idx = g.index.array, out = [];
      for (let i = 0; i < idx.length; i += 3) {
        const m = [0, 1, 2].reduce((a, k) => a.add(V(p.getX(idx[i + k]), p.getY(idx[i + k]), p.getZ(idx[i + k]))), V(0, 0, 0)).multiplyScalar(S / 3);
        if (keep(m.x + cx, GROUND - m.y, m.z)) out.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      g.setIndex(out);
    }
    const mesh = add(g, color, outline);
    if (cut) mesh.traverse(o => notched(o.material, cut));
    return mesh;
  }
  // halka kesitli govde: rows = [py, merkezPx, yariGenislik, yariDerinlik, merkezZ]
  function loft(rows, color, { outline = 6, caps = true } = {}) {
    const N = 56, pos = [], idx = [];
    rows.forEach(([py, px, w, d, z = 0]) => { for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, q = P(px + Math.sin(a) * w, py, z + Math.cos(a) * d); pos.push(q.x, q.y, q.z); } });
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N, c = a + N, e = b + N; idx.push(a, c, b, b, c, e); }
    if (caps) for (const [r, flip] of [[0, false], [rows.length - 1, true]]) {
      const [py, px, , , z = 0] = rows[r], q = P(px, py, z), k = pos.length / 3; pos.push(q.x, q.y, q.z);
      for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N; idx.push(...(flip ? [k, b, a] : [k, a, b])); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = add(g, color, outline);
    // yuzey fonksiyonu: on yuzde (px,py) noktasinin derinligi
    m.z = (px, py) => {
      let r = 0; while (r < rows.length - 2 && py > rows[r + 1][0]) r++;
      const a = rows[r], b = rows[r + 1], t = Math.max(0, Math.min(1, (py - a[0]) / (b[0] - a[0] || 1))), L = i => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t;
      const u = Math.max(-1, Math.min(1, (px - L(1)) / L(2)));
      return L(4) + L(3) * Math.sqrt(1 - u * u);
    };
    return m;
  }
  const front = (px0, py0, z0, rx, ry, rz) => (px, py) => { const q = 1 - ((px - px0) / rx) ** 2 - ((py - py0) / ry) ** 2; return z0 + rz * Math.sqrt(Math.max(q, .06)); };
  // on cizimden kopyalanan cokgeni yuzeye yapistirir (goz, vizor, yama, perçem)
  function decal(poly, surf, color, { lift = 2, line = 0 } = {}) {
    let tris = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], -p[1])), []).map(t => t.map(i => poly[i]));
    for (let k = 0; k < 4; k++) tris = tris.flatMap(([a, b, c]) => {
      const m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], ab = m(a, b), bc = m(b, c), ca = m(c, a);
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
    const pos = []; for (const t of tris) for (const [x, y] of t) { const q = P(x, y, surf(x, y) + lift); pos.push(q.x, q.y, q.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = add(g, color, 0);
    if (line) stroke([...poly, poly[0]], surf, '#08040a', line, lift + .5);
    return m;
  }
  function stroke(pts, surf, color, width, lift = 3) {
    const dense = []; pts.slice(0, -1).forEach((a, i) => { const b = pts[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1; for (let k = 0; k < n; k++) dense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
    dense.push(pts.at(-1));
    const path = new THREE.CatmullRomCurve3(dense.map(([x, y]) => P(x, y, surf(x, y) + lift)), false, 'catmullrom', 0);
    add(new THREE.TubeGeometry(path, dense.length * 2, width / 2 / S, 8), color, 0);
    for (const p of [path.points[0], path.points.at(-1)]) add(new THREE.SphereGeometry(width / 2 / S, 8, 6), color, 0).position.copy(p);
  }
  // kivrik, sivrilen tutam: noktalar [px,py,z]; w = kok yaricapi
  function tuft(a, b, c, w, color, { outline = 5, shine } = {}) {
    const curve = new THREE.QuadraticBezierCurve3(P(...a), P(...b), P(...c)), N = 24, M = 16, F = curve.computeFrenetFrames(N, false);
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const t = i / N, q = curve.getPoint(t), r = w / S * Math.pow(1 - t, .75) + .002;
      for (let j = 0; j < M; j++) { const a2 = j / M * Math.PI * 2, d = F.normals[i].clone().multiplyScalar(Math.cos(a2) * r).addScaledVector(F.binormals[i], Math.sin(a2) * r); pos.push(q.x + d.x, q.y + d.y, q.z + d.z); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const k = i * M + j, l = i * M + (j + 1) % M; idx.push(k, l, k + M, l, l + M, k + M); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, color, outline);
    if (shine) {                                   // cizimdeki pembe/turuncu sac isigi: tutamin ust kenari
      const pts = []; for (let i = 3; i <= N - 4; i++) { const t = i / N, q = curve.getPoint(t), r = w / S * Math.pow(1 - t, .75) + .002; const up = V(0, 1, .7).normalize(); const tan = curve.getTangent(t); up.addScaledVector(tan, -up.dot(tan)).normalize(); pts.push(q.addScaledVector(up, r * 1.02)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, Math.max(2.2, w * .11) / S, 6), shine, 0);
    }
  }
  // iki nokta arasinda sivrilen kapsul (kol, bacak)
  function limb(a, b, ra, rb, color, outline = 6) {
    const A = P(...a), B = P(...b), d = B.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(rb / S, ra / S, len, 32, 1, true); const m = add(g, color, outline);
    m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    ball(a[0], a[1], a[2] ?? 0, ra, ra, ra, color, { outline }); ball(b[0], b[1], b[2] ?? 0, rb, rb, rb, color, { outline });
    return m;
  }
  const shoe = (px, w, color) => {
    ball(px, 912, 14, w, 72, 92, color, { deform: (x, y, z) => [x, y < -30 ? -30 : y, z] });
  };
  return { root, P, add, ball, loft, front, decal, stroke, tuft, limb, shoe };
}

const oval = (px, py, rx, ry, n = 40) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [px + Math.cos(a) * rx, py + Math.sin(a) * ry]; });

// ---------------------------------------------------------------- MAYA
function maya(profile = false) {
  const k = builder(189, 2.4), HOOD = '#57694f', HD = '#48594a', RIM = '#7f9066', SKIN = '#f8dbd2', HAIR = '#1d141f', INK = '#1a0a0d';
  k.ball(188, 250, -12, 93, 90, 90, SKIN);
  const face = k.front(188, 250, -12, 93, 90, 90);
  for (const [x, y] of [[153, 270], [235, 265]]) k.decal(oval(x, y, 17, 25), face, INK, { lift: 3 });
  k.stroke([[113, 248], [171, 243]], face, INK, 9, 6); k.stroke([[208, 237], [269, 234]], face, INK, 9, 6);
  k.decal(oval(194, 319, 13, 10), face, '#b8505c', { line: 5 }); k.decal(oval(193, 290, 3.5, 4), face, '#a77f79', { lift: 3 });
  const cut = profile ? [262, 112, 80, 92, 82] : null;   // yan bakis: kapusonun yani acilir, yuz profili icinde gorunur
  // kapuson icindeki koyu sac
  k.ball(188, 238, -12, 132, 122, 108, HAIR, { outline: 0, keep: (px, py, z) => !(z > -24 && ((px - 188) / 92) ** 2 + ((py - 265) / 94) ** 2 < 1) && !(z > 30 && py > 270) && !(z > 56) && py < 350, cut });
  const T = (a, b, c, w) => k.tuft(a, b, c, w, HAIR);
  T([200, 160, 42], [140, 180, 66], [105, 262, 40], 30);
  T([215, 160, 44], [190, 190, 68], [160, 240, 70], 24);
  T([228, 160, 44], [250, 190, 66], [274, 236, 46], 24);
  T([240, 165, 46], [285, 200, 54], [292, 285, 16], 22);
  // kapuson: onu acik, ustu sivri kabuk
  const hoodKeep = (px, py, z) => !(z > 24 && ((px - 188) / 134) ** 2 + ((py - 252) / 108) ** 2 < 1) && !(z > 92 && py < 350);
  k.ball(188, 230, -14, 174, 156, 140, HOOD, { cut, keep: hoodKeep, deform: (x, y, z) => { const u = Math.abs(x / 174), v = Math.abs(y / 156), q = y > 0 ? Math.hypot(u, v) / Math.pow(u ** 1.5 + v ** 1.5 || 1, 1 / 1.5) : 1; return [x * q, y * q + Math.max(0, y / 156) ** 6 * 14, z]; } });
  const rim = () => 82;
  const arc = (rx, ry, a0, a1) => Array.from({ length: 61 }, (_, i) => { const a = a0 + (a1 - a0) * i / 60; return [188 + Math.cos(a) * rx, 252 + Math.sin(a) * ry]; });
  k.stroke(arc(137, 113, 0, Math.PI * 2), rim, '#08040a', 13, 0);
  k.stroke(arc(146, 121, Math.PI - .35, Math.PI * 2 + .35), rim, RIM, 7, 3);
  if (cut) for (const side of [-1, 1]) {              // acikligin murekkep kenari
    const pts = Array.from({ length: 49 }, (_, i) => { const a = Math.PI * (.5 + i / 48), py = cut[0] - Math.sin(a) * cut[2], z = cut[1] + Math.cos(a) * cut[3], q = 1 - ((py - 230) / 156) ** 2 - ((z + 14) / 140) ** 2;
      return k.P(188 + side * 174 * Math.sqrt(Math.max(q, .02)), py, z); }).filter(p => p.z * 400 <= 84);
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 6 / 400, 8), '#08040a', 0);
  }
  // yaka katlari
  const col = k.loft([[356, 189, 80, 66], [386, 189, 106, 84], [402, 189, 92, 78]], HD);
  k.decal([[120, 372], [189, 392], [259, 372], [189, 404]], col.z, HOOD, { lift: 4, line: 4 });
  // govde
  const body = k.loft([[392, 189, 66, 54], [430, 189, 76, 62], [520, 189, 84, 70], [598, 189, 93, 76]], HOOD);
  k.loft([[598, 189, 89, 74], [632, 189, 86, 72]], HD);
  for (const [x0, x1] of [[163, 156], [217, 224]]) { k.stroke([[x0, 394], [x1, 486]], body.z, '#08040a', 19, 8); k.stroke([[x0, 396], [x1, 482]], body.z, '#29222e', 9, 16); }
  for (const s of [-1, 1]) {
    k.limb([189 + s * 70, 428, 0], [189 + s * 126, 558, 4], 23, 33, HOOD);
    k.limb([189 + s * 125, 552, 4], [189 + s * 134, 584, 5], 34, 35, '#2c2a30');
    k.ball(189 + s * 132, 636, 8, 39, 41, 39, '#231a27');
    k.limb([189 + s * 132, 580, 5], [189 + s * 132, 610, 8], 17, 17, '#231a27');
    k.limb([189 + s * 36, 628, 0], [189 + s * 62, 870, 0], 18, 18, '#231a27');
    k.shoe(189 + s * 100, 69, '#2a2230');
  }
  return k.root;
}

// Maya: sekillerle modellendi (onaylandi). Alex ve Eli: onayli cizimin kendisinden (artchar.js).
async function mayaViews() {
  const root = new THREE.Group(), plain = maya(), profile = maya(true);
  const [left, right] = await quarterDrawing('maya', 189, GROUND, 14);   // capraz: kullanicinin cizimi, kalin dis kontur
  root.add(plain, profile, left, right);
  root.userData.setView = yaw => {
    const n = ((yaw % 360) + 540) % 360 - 180, a = Math.abs(n), quarter = a >= 20 && a < 65;
    profile.visible = a >= 65 && a < 115; left.visible = quarter && n >= 0; right.visible = quarter && n < 0;
    plain.visible = !profile.visible && !quarter;
    left.rotation.y = right.rotation.y = n * Math.PI / 180;               // cizim kameraya bakar
  };
  root.userData.setView(0);
  return root;
}
export const makeChar3d = async name => name === 'maya' ? mayaViews() : artChar(name);
