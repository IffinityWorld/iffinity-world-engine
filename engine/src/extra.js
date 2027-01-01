// extra.js : yardimci karakterler. Uc onayli karakterin cizim dili: kalin kontur, iri bas, oval goz,
// SIYAH kol-el-bacak-ayak. Turuncu vizor yok. Renkler bilerek sakin (ana karakter one ciksin).
import { card, rrect } from './layer.js';

export const INK = '#08060a';
export const LIMB = '#1c1a1f';
export const SKIN = { light: '#ffdcc6', fair: '#f4c5a0', tan: '#d69b70', brown: '#a86c47', deep: '#7b4b33' };
export const HAIR_STYLES = ['short', 'bob', 'long', 'bun', 'curly', 'spiky', 'bald', 'cap'];
export const TOPS = ['#5f86a8', '#8a9a7b', '#c07a6a', '#d5c295', '#6f8f94', '#9a8f86', '#b9c4cc', '#7d8a5c'];
const HAIRS = ['#2b201c', '#5a3a28', '#8a6a45', '#c9a46a', '#3b3b42', '#a9abb3'];

/** Tohuma bagli, tekrarlanabilir karakter tarifi: komsular birbirine benzemez. */
export function crowdSpec(i) {
  const skins = Object.values(SKIN);
  return {
    skin: skins[(i * 2 + 1) % skins.length],
    hair: HAIR_STYLES[(i * 3) % HAIR_STYLES.length],
    hairColor: HAIRS[(i * 5 + 1) % HAIRS.length],
    top: TOPS[(i * 3 + 2) % TOPS.length],
    glasses: i % 5 === 2, scarf: i % 4 === 1, bag: i % 3 === 0,
    height: [0.94, 0.86, 0.9, 0.82, 0.96][i % 5],
  };
}
export const DOCTOR = { skin: SKIN.tan, hair: 'short', hairColor: '#3b3b42', top: '#ffffff', coat: true, stethoscope: true, glasses: true, height: 0.96 };

const W = 640, H = 1100, GY = 1070, CX = 320, UNIT = 2.4 / 910;

function shape(g, fill, lw = 12) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
function rod(g, pts, width) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, c] of [[width + 16, INK], [width, LIMB]]) {
    g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(...pts[0]);
    if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]);
    g.stroke();
  }
}
function foot(g, x, side) {
  g.beginPath(); g.moveTo(x - 62, GY); g.lineTo(x + 62, GY); g.quadraticCurveTo(x + 66 + side * 6, GY - 70, x, GY - 72); g.quadraticCurveTo(x - 66 + side * 6, GY - 70, x - 62, GY); g.closePath(); shape(g, LIMB);
}
function mitten(g, x, y) { g.beginPath(); g.arc(x, y, 37, 0, Math.PI * 2); shape(g, LIMB); }

function hairBack(g, s, hy) {
  g.beginPath();
  if (s.hair === 'long') { rrect(g, CX - 158, hy - 90, 316, 320, 90); shape(g, s.hairColor); }
  else if (s.hair === 'bob') { rrect(g, CX - 160, hy - 100, 320, 230, 100); shape(g, s.hairColor); }
  else if (s.hair === 'bun') { g.arc(CX, hy - 165, 66, 0, Math.PI * 2); shape(g, s.hairColor); }
  else if (s.hair === 'curly') for (let i = 0; i < 11; i++) { const a = Math.PI * (0.85 + i * 0.13); g.beginPath(); g.arc(CX + Math.cos(a) * 140, hy + Math.sin(a) * 130, 56, 0, Math.PI * 2); shape(g, s.hairColor); }
}
function hairFront(g, s, hy, f) {
  if (s.hair === 'bald') return;
  g.beginPath();
  if (s.hair === 'cap') {
    g.arc(CX, hy - 30, 148, Math.PI, Math.PI * 2); g.closePath(); shape(g, s.top);
    g.beginPath(); rrect(g, CX - 40 + f * 90, hy - 52, 200, 34, 17); shape(g, s.top); return;
  }
  g.moveTo(CX - 150, hy + 20);
  g.bezierCurveTo(CX - 175, hy - 185, CX + 175, hy - 185, CX + 150, hy + 20);
  if (s.hair === 'spiky') { g.lineTo(CX + 105, hy - 55); g.lineTo(CX + 60, hy - 25); g.lineTo(CX + 25, hy - 75); g.lineTo(CX - 30, hy - 30); g.lineTo(CX - 60, hy - 80); g.lineTo(CX - 110, hy - 35); }
  else { g.quadraticCurveTo(CX + 90 + f * 30, hy - 105, CX - 20 + f * 30, hy - 72); g.quadraticCurveTo(CX - 100, hy - 45, CX - 150, hy + 20); }
  g.closePath(); shape(g, s.hairColor);
  if (s.hair === 'curly') for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(CX - 110 + i * 44, hy - 108 - Math.sin(i / 5 * Math.PI) * 34, 40, 0, Math.PI * 2); shape(g, s.hairColor, 8); }
}

/** pose: { lower (not defteri 0..1), clipboard, mouth, t } ; yuz hafif saga (f=1) bakar. */
export function drawExtra(g, s, pose = {}) {
  const t = pose.t || 0, b = Math.sin(t * 1.9 + (s.height || 1) * 20) * 3, f = 1;
  const hy = 330 + b, top = 455 + b, hem = s.coat ? 830 + b : 760 + b;
  for (const d of [-1, 1]) { rod(g, [[CX + d * 48, hem - 40], [CX + d * 82, GY - 55]], 34); foot(g, CX + d * 92, d); }
  hairBack(g, s, hy);
  // kollar (siyah) govdenin arkasindan cikar
  const up = pose.clipboard ? 1 - (pose.lower || 0) : 0;
  const handL = [CX - 165, 735 + b], handR = pose.clipboard ? [CX + 130 + 20 * (1 - up), 735 - 90 * up + b] : [CX + 165, 735 + b];
  // tepki hareketleri: act + ak (0..1)
  const ak = pose.ak || 0, mixP = (a, c) => [a[0] + (c[0] - a[0]) * ak, a[1] + (c[1] - a[1]) * ak];
  const ACT = { gasp: [[[-150, 640], [-30, 450]], [[170, 640], [95, 450]]], cheer: [[[-210, 400], [-170, 190]], [[215, 400], [185, 190]]],
    point: [null, [[230, 540], [300, 430]]], phone: [null, [[225, 590], [185, 450]]], push: [null, [[190, 650], [250, 690]]],
    flinch: [[[-190, 560], [-110, 300]], [[200, 560], [150, 300]]] }[pose.act] || [null, null];
  const elL = ACT[0] ? mixP([CX - 178, top + 150], [CX + ACT[0][0][0], ACT[0][0][1] + b]) : [CX - 178, top + 150];
  const elR = ACT[1] ? mixP([CX + 188, top + 150], [CX + ACT[1][0][0], ACT[1][0][1] + b]) : [CX + 188, top + 150];
  if (ACT[0]) handL.splice(0, 2, ...mixP(handL, [CX + ACT[0][1][0], ACT[0][1][1] + b]));
  if (ACT[1]) handR.splice(0, 2, ...mixP(handR, [CX + ACT[1][1][0], ACT[1][1][1] + b]));
  const raised = ak > .3 && pose.act && pose.act !== 'push';
  if (!raised) { rod(g, [[CX - 80, top + 60], elL, handL], 32); rod(g, [[CX + 80, top + 60], elR, handR], 32); }
  // govde
  g.beginPath(); g.moveTo(CX - 78, top); g.quadraticCurveTo(CX, top - 22, CX + 78, top);
  g.lineTo(CX + 122, hem); g.quadraticCurveTo(CX, hem + 26, CX - 122, hem); g.closePath(); shape(g, s.top);
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(CX + d * 62, top + 8); g.quadraticCurveTo(CX + d * 138, top + 30, CX + d * 156, top + 125); g.lineTo(CX + d * 102, top + 140); g.lineTo(CX + d * 70, top + 80); g.closePath(); shape(g, s.top, 10); }
  g.strokeStyle = INK; g.lineWidth = 8;
  g.beginPath(); g.moveTo(CX + 8, top + 40); g.lineTo(CX + 8, hem + 8); g.stroke();
  if (s.coat) { g.beginPath(); g.moveTo(CX - 48, top - 6); g.lineTo(CX + 8, top + 105); g.lineTo(CX + 62, top - 6); g.closePath(); shape(g, '#7fb3c8', 9); }
  if (!raised) mitten(g, ...handL);
  if (s.bag) { g.lineWidth = 16; g.strokeStyle = INK; g.beginPath(); g.moveTo(CX + 75, top + 5); g.lineTo(CX - 100, hem - 90); g.stroke(); g.beginPath(); rrect(g, CX - 165, hem - 110, 105, 96, 20); shape(g, '#7a5b45'); }
  if (s.vest) {                                   // yansiticili yelek (kurtarma ekibi)
    g.beginPath(); g.moveTo(CX - 66, top + 6); g.lineTo(CX - 98, hem - 20); g.lineTo(CX + 98, hem - 20); g.lineTo(CX + 66, top + 6); g.lineTo(CX, top + 90); g.closePath(); shape(g, '#d9862f', 9);
    g.strokeStyle = '#eee8c8'; g.lineWidth = 22; g.beginPath(); g.moveTo(CX - 90, hem - 90); g.lineTo(CX + 90, hem - 90); g.stroke();
  }
  if (s.tie) { g.beginPath(); g.moveTo(CX - 14, top + 14); g.lineTo(CX + 30, top + 14); g.lineTo(CX + 20, top + 190); g.lineTo(CX + 8, top + 214); g.lineTo(CX - 4, top + 190); g.closePath(); shape(g, '#8e3b3b', 7); }
  if (s.scarf) { g.beginPath(); rrect(g, CX - 105, top - 30, 210, 66, 32); shape(g, '#b5574d'); }
  // bas
  g.beginPath(); g.ellipse(CX, hy, 142, 132, 0, 0, Math.PI * 2); shape(g, s.skin);
  g.beginPath(); g.ellipse(CX - 138, hy + 30, 28, 36, 0, 0, Math.PI * 2); shape(g, s.skin, 10);
  hairFront(g, s, hy, f);
  if (s.helmet) { g.beginPath(); g.arc(CX, hy - 62, 150, Math.PI, Math.PI * 2); g.closePath(); shape(g, s.helmet); g.beginPath(); rrect(g, CX - 165, hy - 78, 340, 34, 17); shape(g, s.helmet, 9); }
  // gozler referanslardaki gibi: dolu siyah uzun oval + ustunde duz kas cizgisi (goz aki yok)
  const ex = [CX - 2, CX + 84], ey = hy + 22, wide = pose.expr === 'surprised' || pose.expr === 'scared', shut = pose.expr === 'happy' ? .8 : pose.blink || 0;
  const tilt = pose.expr === 'scared' || pose.expr === 'worried' ? 13 : pose.expr === 'angry' ? -15 : 0;
  g.lineCap = 'round';
  for (const x of ex) {
    g.fillStyle = INK; g.beginPath(); g.ellipse(x, ey, wide ? 18 : 16, Math.max(3, (wide ? 41 : 36) * (1 - shut)), 0, 0, Math.PI * 2); g.fill();
    const by = ey - (wide ? 54 : 34); g.strokeStyle = INK; g.lineWidth = 14; const side = x === ex[0] ? 1 : -1; g.beginPath(); g.moveTo(x - 29, by + 2 + tilt * side); g.lineTo(x + 29, by - 2 - tilt * side); g.stroke();
  }
  if (s.glasses) { g.lineWidth = 8; for (const x of ex) { g.beginPath(); g.arc(x, ey, 41, 0, Math.PI * 2); g.stroke(); } g.beginPath(); g.moveTo(ex[0] + 41, ey); g.lineTo(ex[1] - 41, ey); g.stroke(); }
  const open = wide ? 0.8 : pose.mouth || 0;
  g.fillStyle = '#b8505c'; g.lineWidth = 8; g.strokeStyle = INK;
  if (pose.expr === 'happy') { g.beginPath(); g.moveTo(CX + 14, hy + 76); g.quadraticCurveTo(CX + 46, hy + 132, CX + 80, hy + 76); g.closePath(); g.fill(); g.stroke(); }
  else if (pose.expr === 'angry' || pose.expr === 'worried') { g.beginPath(); g.moveTo(CX + 24, hy + 100); g.quadraticCurveTo(CX + 46, hy + 76, CX + 70, hy + 100); g.stroke(); }
  else { g.beginPath(); g.ellipse(CX + 46, hy + 90, wide ? 22 : 17, 7 + (wide ? 22 : 13) * open, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  if (s.stethoscope) {
    g.lineCap = 'round';
    for (const [w, c] of [[26, INK], [13, '#3f4b57']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(CX - 66, top + 2); g.bezierCurveTo(CX - 100, top + 190, CX - 10, top + 210, CX - 14, top + 120); g.moveTo(CX + 72, top + 2); g.bezierCurveTo(CX + 90, top + 130, CX + 62, top + 165, CX + 64, top + 215); g.stroke(); }
    g.beginPath(); g.arc(CX + 64, top + 242, 34, 0, Math.PI * 2); shape(g, '#cfd8df', 9);
  }
  if (pose.clipboard) { g.save(); g.translate(handR[0] + 20, handR[1] - 50); g.rotate(-0.15 + 0.35 * (pose.lower || 0)); g.beginPath(); rrect(g, -62, -85, 124, 160, 14); shape(g, '#b9874f'); g.beginPath(); rrect(g, -46, -62, 92, 120, 6); shape(g, '#fffdf5', 6); g.restore(); }
  if (raised) { rod(g, [[CX - 80, top + 60], elL, handL], 32); rod(g, [[CX + 80, top + 60], elR, handR], 32); mitten(g, ...handL); }
  if (pose.act === 'phone' && ak > .5) { g.beginPath(); rrect(g, handR[0] - 28, handR[1] - 95, 62, 108, 12); shape(g, '#222733', 8); g.beginPath(); g.arc(handR[0] - 8, handR[1] - 70, 9, 0, 7); g.fillStyle = '#cfe6ff'; g.fill(); }
  mitten(g, ...handR);
}

export function createExtra(parent, spec, { order = 24, facing = 1 } = {}) {
  const k = (spec.height ?? 0.9) * UNIT;
  const state = {};
  const mesh = card(parent, W * k, H * k, g => {
    g.save(); if ((state.facing ?? facing) < 0) { g.translate(W, 0); g.scale(-1, 1); }
    drawExtra(g, spec, state); g.restore();
  }, { px: 1 / k, order });
  return {
    mesh,
    setVisible(v) { mesh.visible = v; },
    set(pose) {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, pose);
      mesh.position.set(pose.x ?? 0, (pose.y ?? 0) + (GY - H / 2) * k, pose.z ?? 0);
      mesh.userData.paint.redraw();
    },
  };
}
