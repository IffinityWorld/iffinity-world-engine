// volume.js : onayli 2B cizime hacim verir. Cizim degismez: dokusu aynen kalir, yuzey siluet kenarindan ice dogru
// kabarir (mesafe donusumu), arkasi da kapanir. Uzerine yumusak isik, sicak kenar isigi ve yere dusen golge eklenir.
import * as THREE from 'three';

/** alfa izgarasindan kenara uzaklik (hucre cinsinden), 3-4 chamfer. */
export function distanceField(alpha, W, H, cut = 128) {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = alpha[i] > cut ? 1e6 : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
  return d;
}
/** yarim daire profili: kenarda 0, R kadar icte R. */
export const bulge = (d, R) => { const k = Math.min(d, R); return Math.sqrt(k * (2 * R - k)); };

const flat = (tex, color, opacity) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { map: { value: tex }, color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float opacity; varying vec2 v; void main(){ float a = texture2D(map, v).a; if (a < 0.02) discard; gl_FragColor = vec4(color, a * opacity); }',
});

/** mesh: layer.js karti. Dondurulen update() her cizimden sonra cagrilir. */
export function volumize(scene, mesh, { radius = .2, rim = null, shadow = .28, cols = 150, floor = 0 } = {}) {
  const P = mesh.userData.paint, w = mesh.userData.w, h = mesh.userData.h;
  const rows = Math.round(cols * h / w), W = cols + 1, H = rows + 1, cell = w / cols;
  const geo = new THREE.PlaneGeometry(w, h, cols, rows);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(W * H * 3).fill(1), 3));
  mesh.geometry.dispose(); mesh.geometry = geo;
  Object.assign(mesh.material, { vertexColors: true, depthWrite: true, alphaTest: .06 }); mesh.material.needsUpdate = true;
  const order = mesh.renderOrder;
  const back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: P.tex, color: 0x777777, transparent: true, alphaTest: .3, side: THREE.DoubleSide }));
  back.scale.z = -1; back.renderOrder = order - .1; mesh.add(back);
  if (rim) { const r = new THREE.Mesh(geo, flat(P.tex, rim, .95)); r.position.set(.024, .02, -.03); r.renderOrder = order - .2; mesh.add(r); }
  let cast = null;
  if (shadow) { cast = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(P.tex, '#05070c', shadow)); cast.renderOrder = -50; scene.add(cast); }

  const small = document.createElement('canvas'); small.width = W; small.height = H;
  const g = small.getContext('2d', { willReadFrequently: true });
  const pos = geo.attributes.position, col = geo.attributes.color, alpha = new Uint8Array(W * H);
  const R = radius / cell, L = new THREE.Vector3(.55, .65, .52).normalize();
  return {
    update() {
      g.clearRect(0, 0, W, H); g.drawImage(P.canvas, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data;
      for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
      const d = distanceField(alpha, W, H);
      const z = new Float32Array(W * H);
      for (let i = 0; i < z.length; i++) z[i] = bulge(d[i], R) * cell;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        pos.setZ(i, z[i]);
        const nx = -(z[y * W + Math.min(W - 1, x + 1)] - z[y * W + Math.max(0, x - 1)]) / (2 * cell);
        const ny = (z[Math.min(H - 1, y + 1) * W + x] - z[Math.max(0, y - 1) * W + x]) / (2 * cell);   // satirlar asagi dogru
        const lit = (nx * L.x + ny * L.y + L.z) / Math.hypot(nx, ny, 1) / L.z;                        // duz yuzey = 1
        const s = Math.max(.55, Math.min(1.45, .25 + .75 * lit));
        col.setXYZ(i, s * (s > 1 ? 1.04 : .97), s, s * (s > 1 ? .94 : 1.04));
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      if (cast) {   // ayaktan geriye dogru yatik golge
        cast.visible = mesh.visible;
        cast.rotation.set(-Math.PI / 2, 0, 0); cast.scale.set(1, .42, 1);
        cast.position.set(mesh.position.x, floor + .015, mesh.position.z - .42 * h * .42);
      }
    },
    hide() { if (cast) cast.visible = false; },
  };
}
