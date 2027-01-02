// chars3d.js — Alex, Maya ve Eli'nin gercek 3B modelleri.
// Tum olculer onayli ON cizimlerin piksel koordinatlaridir (characters/toon/<ad>/front.png): goz, vizor, sac ucu,
// yama, atki cizimde neredeyse modelde de oradadir. Renkler cizimlerden alinmistir. Tasarim degistirilmez.
import * as THREE from 'three';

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
// kontur: arka yuzu normal boyunca sisirilmis murekkep kabugu
function hull(width) {
  const m = new THREE.MeshBasicMaterial({ color: '#08040a', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'hull' + width;
  return m;
}

function builder(cx) {
  const root = new THREE.Group();
  const P = (px, py, z = 0) => V((px - cx) / S, (GROUND - py) / S, z / S);
  function add(geo, color, outline = 6) {
    const m = new THREE.Mesh(geo, flat(color)); root.add(m);
    if (outline) m.add(new THREE.Mesh(geo, hull(outline / S)));
    return m;
  }
  // elipsoid (piksel merkez + yaricaplar); keep(px, py, z) false ise ucgen atilir (yuz acikligi vb.)
  function ball(px, py, z, rx, ry, rz, color, { outline = 6, keep, deform, rotZ = 0 } = {}) {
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
    return add(g, color, outline);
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

// ---------------------------------------------------------------- ALEX
function alex() {
  const k = builder(205), HAIR = '#321a34', SKIN = '#fbd5cd', VIS = '#fb921c', INK = '#1a0a10', JK = '#361a44', JD = '#28123a';
  k.ball(208, 245, 0, 104, 95, 92, SKIN);
  const face = k.front(208, 245, 0, 104, 95, 92);
  // vizor: bas cevresinde egik bant (on turuncu, arkasi koyu kayis)
  const band = (a0, a1, color, r) => {
    const N = 60, R = 8, pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N, x = Math.sin(a), z = Math.cos(a), tilt = -14 * x;
      for (let j = 0; j <= R; j++) { const y = 232 + 59 * j / R + tilt, s = Math.sqrt(Math.max(.15, 1 - ((y - 245) / 95) ** 2)), q = k.P(208 + x * 104 * r * s, y, z * 92 * r * s); pos.push(q.x, q.y, q.z); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const b = i * (R + 1) + j, c = b + R + 1; idx.push(b, b + 1, c, c, b + 1, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); k.add(g, color, 0);
    for (const o of [0, R]) k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: N + 1 }, (_, i) => V(pos[(i * (R + 1) + o) * 3], pos[(i * (R + 1) + o) * 3 + 1], pos[(i * (R + 1) + o) * 3 + 2]))), 90, 4.5 / S, 6), '#08040a', 0);
  };
  band(-1.25, 1.25, VIS, 1.05); band(1.25, Math.PI * 2 - 1.25, '#24101f', 1.05);
  const vis = (x, y) => face(x, y) * 1.05 + 4;
  for (const [x, y] of [[173, 272], [254, 262]]) { k.decal(oval(x, y, 14, 22), vis, INK, { lift: 3 }); }
  k.stroke([[148, 259], [187, 252]], vis, INK, 9, 6); k.stroke([[240, 247], [277, 241]], vis, INK, 9, 6);
  k.decal(oval(219, 321, 15, 9), face, '#b8505c', { line: 5 });
  // sac: yuz acikligi birakilan kubbe + tutamlar
  k.ball(200, 198, -14, 132, 128, 122, HAIR, { keep: (px, py, z) => !(z > 22 && py > 212) && !(py > 300 && z > -50) });
  const T = (a, b, c, w, shine) => k.tuft(a, b, c, w, HAIR, { shine });
  const PINK = '#d050c8', ROSE = '#e8789c', PEACH = '#f09070';
  // ust ve yan dikenler (uclar cizimdeki silueti verir)
  T([160, 140, 20], [120, 80, 20], [48, 98, 10], 40, PINK);
  T([190, 120, 0], [150, 60, 0], [90, 92, -10], 42, PINK);
  T([215, 125, 0], [260, 70, 0], [208, 38, 0], 38, ROSE);
  T([250, 140, 10], [300, 120, 10], [334, 70, 0], 32, ROSE);
  T([270, 160, -20], [320, 120, -20], [356, 135, -20], 30, ROSE);
  T([275, 170, 0], [350, 150, 0], [374, 197, -5], 38, PEACH);
  T([270, 190, -20], [345, 180, -20], [376, 250, -20], 36, PEACH);
  T([140, 160, 0], [70, 130, 0], [10, 170, -10], 40, PINK);
  T([125, 190, -10], [60, 190, -10], [6, 258, -20], 40, PINK);
  T([130, 210, -20], [80, 240, -20], [68, 310, -30], 38, PINK);
  T([140, 230, -5], [90, 280, -5], [103, 310, -10], 28);
  T([275, 220, -30], [325, 250, -30], [340, 308, -34], 30);
  // percem: vizorun ustune dusen sivri tutamlar
  T([190, 140, 80], [135, 165, 108], [108, 258, 60], 34);
  T([215, 135, 82], [185, 175, 120], [158, 247, 103], 32);
  T([240, 135, 70], [220, 165, 100], [186, 226, 106], 24);
  T([255, 135, 70], [235, 160, 96], [227, 216, 102], 20);
  T([262, 150, 55], [292, 170, 70], [310, 218, 42], 24);
  T([275, 150, 20], [328, 180, 5], [332, 262, -18], 30);
  T([160, 150, 55], [95, 190, 45], [90, 266, 12], 32);
  // arka sac
  for (let i = -3; i <= 3; i++) T([205 + i * 30, 180, -100], [205 + i * 48, 250, -145], [205 + i * 40, 322 + (i % 2) * 14, -95], 38);
  for (const s of [-1, 1]) T([205 + s * 80, 190, -60], [205 + s * 150, 215, -80], [205 + s * 150, 295, -70], 36);
  T([205, 120, -70], [205, 110, -150], [185, 190, -175], 38, PINK); T([250, 140, -80], [300, 150, -140], [330, 215, -130], 34);
  // govde
  const body = k.loft([[392, 205, 66, 54], [430, 205, 82, 64], [500, 205, 90, 70], [580, 205, 100, 76], [636, 205, 103, 78]], JK);
  k.decal([[190, 405], [232, 405], [230, 636], [172, 636]], body.z, '#1d0d22', { lift: 2, line: 4 });
  for (const x of [[176, 172], [234, 244]]) k.stroke([[x[0], 408], [x[1], 634]], body.z, '#08040a', 5, 4);
  for (const q of [[[182, 442], [197, 442], [187, 498], [172, 497]], [[122, 602], [146, 606], [142, 620], [119, 615]], [[261, 611], [299, 606], [302, 619], [263, 625]]]) k.decal(q, body.z, VIS, { lift: 4, line: 3 });
  for (const q of [[[142, 420], [164, 418], [158, 560], [136, 556]], [[252, 416], [276, 418], [290, 560], [266, 564]]]) k.decal(q, body.z, '#2a1420', { lift: 4, line: 4 });
  k.decal([[186, 438], [199, 438], [190, 498], [176, 497]], body.z, VIS, { lift: 6 });
  // yaka / kapusonun onu
  const col = k.loft([[348, 206, 92, 74], [372, 206, 104, 86], [400, 206, 100, 84], [412, 206, 88, 74]], JD);
  k.stroke([[130, 358], [140, 380], [120, 402]], col.z, '#a23ad8', 7); k.stroke([[282, 358], [292, 372], [308, 396]], col.z, '#a23ad8', 7);
  k.stroke([[118, 405], [165, 412], [206, 422], [250, 412], [296, 402]], col.z, '#08040a', 5, 2);
  // sirtta inen kapuson
  k.ball(205, 405, -72, 82, 68, 38, JD, { deform: (x, y, z) => [x * (y < 0 ? 1 + y / 68 * .75 : 1), y, z] });
  // kollar, manset, yama, el
  for (const s of [-1, 1]) {
    k.limb([205 + s * 80, 430, 0], [205 + s * 118, 558, 4], 25, 33, JK);
    k.limb([205 + s * 116, 548, 4], [205 + s * 124, 575, 5], 35, 36, JD);
    k.ball(205 + s * 128, 630, 8, 37, 39, 37, '#1c0d1e');
    k.limb([205 + s * 122, 570, 5], [205 + s * 126, 605, 8], 16, 16, '#1c0d1e');
  }
  k.decal([[305, 467], [326, 462], [335, 492], [314, 497]], () => 40, VIS, { lift: 0, line: 4 });
  k.stroke([[127, 434], [103, 487], [82, 545]], () => 28, '#a844d0', 6);
  // bacak ve ayakkabi
  for (const s of [-1, 1]) { k.limb([208 + s * 40, 630, 0], [208 + s * 90, 870, 0], 17, 17, '#1c0d1e'); k.shoe(208 + s * 112, 61, '#221024'); }
  return k.root;
}

// ---------------------------------------------------------------- MAYA
function maya() {
  const k = builder(189), HOOD = '#57694f', HD = '#48594a', RIM = '#7f9066', SKIN = '#f8dbd2', HAIR = '#1d141f', INK = '#1a0a0d';
  k.ball(188, 250, 42, 93, 90, 90, SKIN);
  const face = k.front(188, 250, 42, 93, 90, 90);
  for (const [x, y] of [[153, 270], [235, 265]]) k.decal(oval(x, y, 17, 25), face, INK, { lift: 3 });
  k.stroke([[113, 248], [171, 243]], face, INK, 9, 6); k.stroke([[208, 237], [269, 234]], face, INK, 9, 6);
  k.decal(oval(194, 319, 13, 10), face, '#b8505c', { line: 5 }); k.decal(oval(193, 290, 3.5, 4), face, '#a77f79', { lift: 3 });
  // kapuson icindeki koyu sac
  k.ball(188, 238, -12, 132, 122, 108, HAIR, { outline: 0, keep: (px, py, z) => !(z > 30 && ((px - 188) / 92) ** 2 + ((py - 265) / 94) ** 2 < 1) && !(z > 60 && py > 270) && py < 350 });
  const T = (a, b, c, w) => k.tuft(a, b, c, w, HAIR);
  T([200, 160, 112], [140, 180, 142], [105, 262, 104], 30);
  T([215, 160, 114], [190, 190, 145], [160, 240, 133], 24);
  T([228, 160, 114], [250, 190, 140], [274, 236, 114], 24);
  T([240, 165, 100], [285, 200, 108], [292, 285, 70], 22);
  // kapuson: onu acik, ustu sivri kabuk
  const hoodKeep = (px, py, z) => !(z > 24 && ((px - 188) / 134) ** 2 + ((py - 252) / 108) ** 2 < 1) && !(z > 72 && py < 350);
  k.ball(188, 230, -14, 174, 156, 140, HOOD, { keep: hoodKeep, deform: (x, y, z) => { const u = Math.abs(x / 174), v = Math.abs(y / 156), q = y > 0 ? Math.hypot(u, v) / Math.pow(u ** 1.5 + v ** 1.5 || 1, 1 / 1.5) : 1; return [x * q, y * q + Math.max(0, y / 156) ** 6 * 14, z]; } });
  const rim = () => 82;
  const arc = (rx, ry, a0, a1) => Array.from({ length: 61 }, (_, i) => { const a = a0 + (a1 - a0) * i / 60; return [188 + Math.cos(a) * rx, 252 + Math.sin(a) * ry]; });
  k.stroke(arc(137, 113, 0, Math.PI * 2), rim, '#08040a', 13, 0);
  k.stroke(arc(146, 121, Math.PI - .35, Math.PI * 2 + .35), rim, RIM, 7, 3);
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

// ---------------------------------------------------------------- ELI
function eli() {
  const k = builder(256), HAIR = '#4a2e2b', HL = '#68423a', SKIN = '#fdd0b8', JK = '#2f5a55', SC = '#74b044', INK = '#0b0508';
  k.ball(256, 255, 0, 98, 88, 90, SKIN);
  const face = k.front(256, 255, 0, 98, 88, 90);
  for (const s of [-1, 1]) { k.ball(256 + s * 118, 297, -6, 28, 34, 16, SKIN); k.ball(256 + s * 120, 298, 8, 13, 18, 5, '#e9a58c', { outline: 0 }); }
  for (const [x, y] of [[208, 277], [311, 276]]) k.decal(oval(x, y, 11, 27), face, INK, { lift: 3 });
  k.stroke([[187, 249], [223, 246]], face, INK, 11, 6); k.stroke([[294, 243], [330, 242]], face, INK, 11, 6);
  k.ball(256, 200, -16, 142, 125, 118, HAIR, { keep: (px, py, z) => !(z > 14 && py > 202) && !(py > 292 && z > -50) });
  const T = (a, b, c, w, shine) => k.tuft(a, b, c, w, HAIR, { shine });
  T([250, 110, 0], [330, 40, 0], [234, 24, 0], 36, HL);
  T([200, 120, 10], [150, 70, 10], [90, 86, 0], 42, HL);
  T([310, 120, 10], [350, 60, 0], [405, 86, 0], 36, HL);
  T([150, 160, 10], [100, 130, 0], [56, 184, -10], 40, HL);
  T([145, 200, 0], [90, 200, 0], [58, 256, -10], 38);
  T([150, 220, 10], [105, 240, 10], [83, 294, 0], 30);
  T([360, 160, 10], [420, 130, 0], [442, 192, -10], 40, HL);
  T([370, 200, 0], [420, 200, 0], [436, 256, -10], 38);
  T([360, 220, -25], [405, 240, -25], [395, 302, -30], 30);
  // percem
  T([270, 110, 80], [180, 140, 125], [150, 260, 84], 44);
  T([285, 112, 85], [230, 155, 128], [200, 226, 105], 34);
  T([300, 110, 88], [290, 170, 125], [236, 259, 104], 30);
  T([305, 115, 80], [340, 150, 90], [362, 222, 35], 28);
  T([330, 130, 20], [398, 170, 0], [392, 260, -22], 30);
  T([170, 140, 60], [118, 190, 45], [124, 262, 8], 32);
  for (let i = -3; i <= 3; i++) T([256 + i * 32, 180, -95], [256 + i * 48, 250, -140], [256 + i * 36, 318 + (i % 2) * 12, -88], 40);
  T([256, 110, -70], [256, 100, -150], [230, 180, -172], 40, HL);
  // ceket, gomlek, cep
  const body = k.loft([[420, 256, 72, 58], [480, 256, 88, 66], [560, 256, 100, 72], [662, 256, 112, 78]], JK);
  k.decal([[246, 428], [284, 428], [293, 622], [248, 624]], body.z, '#e6d3b5', { lift: 2, line: 6 });
  k.decal([[247, 622], [294, 620], [296, 662], [247, 662]], body.z, '#29222c', { lift: 2 });
  for (const q of [[[180, 430], [160, 640]], [[215, 434], [205, 642]], [[165, 585], [222, 592]]]) k.stroke(q, body.z, '#08040a', 5, 4);
  k.stroke([[322, 572], [360, 566], [368, 645], [326, 650], [322, 572]], body.z, '#08040a', 5, 4);
  // atki
  const ring = (py, rx, rz, r) => { const c = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return k.P(256 + Math.sin(a) * rx, py + Math.sin(a) * 4, Math.cos(a) * rz); }), true); k.add(new THREE.TubeGeometry(c, 80, r / S, 20, true), SC, 7); };
  ring(372, 68, 55, 28); ring(402, 72, 62, 26);
  k.stroke([[200, 386], [250, 396], [296, 392]], (x) => 88 * Math.sqrt(Math.max(.1, 1 - ((x - 256) / 100) ** 2)), '#27461f', 7, 2);
  const tail = (x, y) => Math.max(body.z(x, y), 66) + 8;
  k.decal([[296, 432], [340, 426], [356, 510], [302, 522]], tail, SC, { lift: 3, line: 7 });
  for (const x of [308, 328, 346]) k.stroke([[x, 516], [x + 3, 544]], tail, SC, 11, 5);
  const bk = (x, y) => -(body.z(x, y)) - 10;
  k.decal([[228, 420], [284, 420], [296, 590], [220, 590]], bk, SC, { lift: 0, line: 7 });
  for (const x of [228, 248, 268, 286]) k.stroke([[x, 590], [x, 618]], bk, SC, 11, 0);
  for (const s of [-1, 1]) {
    k.limb([256 + s * 80, 445, 0], [256 + s * 140, 590, 4], 25, 36, JK);
    k.limb([256 + s * 139, 586, 4], [256 + s * 148, 622, 5], 33, 32, '#28504c');
    k.ball(256 + s * 154, 662, 8, 32, 34, 32, SKIN);
    k.limb([256 + s * 40, 650, 0], [256 + s * 68, 875, 0], 19, 19, '#29222c');
    k.shoe(256 + s * 88, 62, '#2c2630');
  }
  return k.root;
}

export const makeChar3d = name => ({ alex, maya, eli })[name]();
