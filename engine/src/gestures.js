// gestures.js : hikayede tekrar kullanilan el-kol hareketleri (govde cizimi koordinatlarinda).
// panic: eller yanaklarda (korku) · flex: pazi gosterme · look: ellerine bakma.
// Onayli kol cizimi hareket sirasinda ayni renk ve kontur diliyle bukulmus kol olarak cizilir.
export const GESTURES = {
  panic: { near: { elbow: [62, 45], hand: [56, -108] }, far: { elbow: [135, 40], hand: [160, -104] }, tilt: -.08 },
  flex: { near: { elbow: [148, 34], hand: [222, -78] }, far: null, tilt: 0, bicep: true },
  lift: { near: { elbow: [104, 26], hand: [176, -88] }, far: { elbow: [150, 12], hand: [214, -108] }, tilt: -.05 },
  reach: { near: { elbow: [104, 48], hand: [224, 22] }, far: null, tilt: .04 },
  radio: { near: { elbow: [96, 62], hand: [120, -62] }, far: null, tilt: 0 },
  stop: { near: { elbow: [110, 20], hand: [196, -66] }, far: null, tilt: 0, open: true },
  look: { near: { elbow: [52, 88], hand: [142, 6] }, far: { elbow: [92, 70], hand: [192, -26] }, tilt: .2, open: true },
};
const REST = { elbow: [6, 112], hand: [10, 214] };
export const STYLE = {
  alex: { sleeve: '#35173f', cuff: '#25102e', hand: '#1d1021', patch: '#fb921c', neck: 362, width: 76 },
  maya: { sleeve: '#576852', cuff: '#435141', hand: '#f6d9cd', patch: null, neck: 372, width: 72 },
  eli: { sleeve: '#31594f', cuff: '#26463e', hand: '#fccfb7', patch: null, neck: 352, width: 82 },
};
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const INK = '#08040b';

function limb(g, a, b, w, color) {
  g.lineCap = 'round';
  for (const [lw, c] of [[w + 16, INK], [w, color]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
}

/** shoulder: govde cizimindeki omuz. which: 'near' | 'far'. k: 0 (kol asagida) .. 1 (hareket tam). */
export function drawArm(g, name, st, k, which, shoulder, pulse = 0) {
  const ges = GESTURES[name], to = ges?.[which];
  if (!to) return;
  const s = STYLE[st], far = which === 'far';
  const at = v => [shoulder[0] + v[0] + (far ? -18 : 0), shoulder[1] + v[1]];
  const sh = at([0, 0]), el = at(mix(REST.elbow, to.elbow, k)), hd = at(mix(REST.hand, to.hand, k));
  g.save(); if (far) g.filter = 'brightness(.7)';
  limb(g, sh, el, s.width * .8, s.sleeve);
  if (ges.bicep) {                                   // pazi kabarir
    const r = (20 + 34 * k) * (1 + .1 * pulse), c = [sh[0] + (el[0] - sh[0]) * .58, sh[1] + (el[1] - sh[1]) * .58 - r * .5];
    g.beginPath(); g.ellipse(c[0], c[1], r * 1.18, r, 0, 0, 7); g.fillStyle = s.sleeve; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
    limb(g, sh, el, s.width * .72, s.sleeve); g.strokeStyle = s.sleeve; g.lineWidth = s.width * .72; g.beginPath(); g.moveTo(...sh); g.lineTo(...el); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7; g.beginPath(); g.arc(c[0], c[1], r * .68, -2.4, -1.35); g.stroke();
    if (k > .8) { g.strokeStyle = '#ffd21f'; g.lineWidth = 9; for (const a of [-2.25, -1.57, -.9]) { const q = r * (1.45 + .25 * pulse); g.beginPath(); g.moveTo(c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q); g.lineTo(c[0] + Math.cos(a) * (q + 30), c[1] + Math.sin(a) * (q + 30)); g.stroke(); } }
  }
  limb(g, el, hd, s.width * .66, s.sleeve);
  if (s.patch) { const p = mix(sh, el, .45); g.save(); g.translate(...p); g.rotate(Math.atan2(el[1] - sh[1], el[0] - sh[0])); g.fillStyle = s.patch; g.strokeStyle = INK; g.lineWidth = 5; g.fillRect(-16, -15, 32, 30); g.strokeRect(-16, -15, 32, 30); g.restore(); }
  const dir = Math.atan2(hd[1] - el[1], hd[0] - el[0]);
  limb(g, mix(el, hd, .72), mix(el, hd, .8), s.width * .76, s.cuff);
  const palm = [hd[0] + Math.cos(dir) * 16, hd[1] + Math.sin(dir) * 16];
  if (ges.open) for (const d of [-.75, -.25, .25, .75]) limb(g, palm, [palm[0] + Math.cos(dir + d) * 46, palm[1] + Math.sin(dir + d) * 46], 13, s.hand);
  g.beginPath(); g.arc(palm[0], palm[1], s.width * .4, 0, 7); g.fillStyle = s.hand; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
  g.restore();
}
