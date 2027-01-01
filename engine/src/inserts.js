// inserts.js : olayin kendisini gosteren yakin planlar (el, tekerlek, ayakkabi...). Karakterin tamami gorunmez.
// drawInsert(g, ad, u, dur): 1920x1080 tuval, u = planin basindan beri saniye. Arka plan o anki sahnenin bulanik halidir.
const INK = '#08040b', W = 1920, H = 1080;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { const k = clamp(x); return k * k * (3 - 2 * k); };
const rand = i => { const s = Math.sin(i * 91.7) * 43758.5453; return s - Math.floor(s); };

function fillStroke(g, fill, lw = 12) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
function box(g, x, y, w, h, r, fill, lw) { g.beginPath(); g.roundRect(x, y, w, h, r); fillStroke(g, fill, lw); }
function grad(g, x0, y0, x1, y1, a, b) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; }
function capsule(g, a, b, w, fill, rim) {
  g.lineCap = 'round';
  g.strokeStyle = INK; g.lineWidth = w + 20; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
  g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  if (rim) { g.strokeStyle = rim; g.lineWidth = w * .12; g.beginPath(); g.moveTo(a[0], a[1] - w * .32); g.lineTo(b[0], b[1] - w * .32); g.stroke(); }
}
/** Alex'in eli: (x,y) avuc merkezi, dir = parmak yonu, curl 0 acik .. 1 yumruk. */
function hand(g, x, y, dir, curl = 0, shake = 0, t = 0) {
  g.save(); g.translate(x + Math.sin(t * 47) * shake, y + Math.cos(t * 39) * shake); g.rotate(dir);
  capsule(g, [-900, 40], [-170, 10], 240, '#3d1c49', '#8a4fa0');                 // kol (mor kapuson)
  box(g, -420, -75, 120, 120, 16, '#fb921c');                                    // turuncu yama
  box(g, -215, -130, 95, 270, 30, '#25102e');                                    // manset
  const skin = grad(g, 0, -150, 0, 170, '#3a2a40', '#150b19');
  box(g, -140, -125, 270, 250, 95, skin);
  for (let i = 0; i < 4; i++) {
    const y0 = -92 + i * 63, a = curl * 2.1, mid = [110 + 120 * Math.cos(a * .45), y0 + 30 * Math.sin(a * .45)];
    const tip = [mid[0] + 105 * Math.cos(a), mid[1] + 80 * Math.sin(a)];
    capsule(g, [80, y0], mid, 56, '#24162a', '#6d4a7a'); capsule(g, mid, tip, 50, '#24162a', '#6d4a7a');
  }
  capsule(g, [-40, 110], [80 - 30 * curl, 205 - 70 * curl], 72, '#2a1a31', '#6d4a7a');
  g.restore();
}
function sparks(g, x, y, k, n = 40, spread = 520) {
  if (k <= 0 || k >= 1) return;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = rand(i) * Math.PI * 2, d = (80 + rand(i + 7) * spread) * k, len = 70 * (1 - k);
    g.strokeStyle = i % 3 ? `rgba(255,214,110,${1 - k})` : `rgba(255,255,240,${1 - k})`; g.lineWidth = 9 * (1 - k) + 2;
    g.beginPath(); g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.lineTo(x + Math.cos(a) * (d + len), y + Math.sin(a) * (d + len)); g.stroke();
  }
}
function road(g, y, u, speed) {
  g.fillStyle = grad(g, 0, y, 0, H, '#4a525e', '#252a33'); g.fillRect(0, y, W, H - y);
  g.fillStyle = 'rgba(190,215,235,.18)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(((rand(i) * 2600 - u * speed) % 2600 + 2600) % 2600 - 300, y + 60 + rand(i + 3) * (H - y - 90), 90 + rand(i + 9) * 160, 10 + rand(i + 5) * 16, 0, 0, 7); g.fill(); }
}

const DRAW = {
  wheel(g, u) {                       // kayan otobus tekerlegi
    road(g, 830, u, 2600);
    const x = 1250 - u * 240, y = 560, spin = u * 3;
    box(g, x - 780, -140, 1900, 520, 60, grad(g, 0, 0, 0, 400, '#f0b24a', '#c8842a'), 16);
    box(g, x - 780, 250, 1900, 90, 10, '#a84a2c');
    g.beginPath(); g.arc(x, y, 320, 0, 7); fillStroke(g, '#15131a', 18);
    g.beginPath(); g.arc(x, y, 170, 0, 7); fillStroke(g, grad(g, x - 170, y - 170, x + 170, y + 170, '#d5d8e0', '#6d6a78'), 14);
    for (let i = 0; i < 6; i++) { const a = spin + i * Math.PI / 3; g.beginPath(); g.arc(x + Math.cos(a) * 95, y + Math.sin(a) * 95, 30, 0, 7); fillStroke(g, '#3d3a48', 8); }
    for (let i = 0; i < 90; i++) {                                           // su puskurmesi
      const q = (u * 2.6 + rand(i)) % 1; g.fillStyle = `rgba(215,235,250,${.8 * (1 - q)})`;
      g.beginPath(); g.arc(x + 180 + q * 820 * (.4 + rand(i + 2)), 850 - Math.sin(q * 3.1) * 340 * rand(i + 4), 6 + rand(i + 6) * 16, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(8,8,12,.75)'; g.lineWidth = 46; g.beginPath(); g.moveTo(x + 120, 872); g.lineTo(W + 100, 876); g.stroke();
  },
  bumper(g, u) {                      // tek el tamponu yakalar
    road(g, 880, u, Math.max(0, 1.1 - u) * 1800);
    const hit = 1.1, q = ease(u / hit), after = u - hit, x = 2150 - q * 1060 + (after > 0 ? -50 * ease(after / .5) : 0);
    box(g, x + 90, -100, 1500, 720, 70, grad(g, 0, -100, 0, 620, '#f0b24a', '#bd7b26'), 16);
    box(g, x + 200, 40, 1200, 300, 40, '#a9d0e4', 14);
    const dent = after > 0 ? 70 * ease(after / .15) : 0;
    g.beginPath(); g.moveTo(x, 520); g.lineTo(x + 700, 520); g.lineTo(x + 700, 760); g.lineTo(x, 760); g.quadraticCurveTo(x + dent * 2.2, 640, x, 520); g.closePath(); fillStroke(g, grad(g, 0, 520, 0, 760, '#8d8998', '#3f3b4a'), 16);
    hand(g, 150 + ease(u / .9) * 700 + (after > 0 ? -50 * ease(after / .5) + dent * .6 : 0), 640, 0, after > 0 ? .35 : 0, after > 0 && after < 1 ? 7 * (1 - after) : 0, u);
    sparks(g, x + 40, 640, after / .7, 60, 700);
    if (after > 0 && after < .5) { g.strokeStyle = `rgba(235,246,255,${1 - after * 2})`; g.lineWidth = 18 * (1 - after * 2); g.beginPath(); g.ellipse(x + 30, 640, 60 + after * 900, 90 + after * 1100, 0, 0, 7); g.stroke(); }
  },
  shoes(g, u) {                       // ayakkabilar islak yolda geri kayar
    road(g, 700, u, -500);
    const dx = -ease(u / 1.6) * 330;
    for (const [x, s] of [[1180, 1], [760, .92]]) {
      const X = x + dx;
      capsule(g, [X - 120, -80], [X - 20, 660], 150 * s, '#17121c', '#4a3a55');
      g.beginPath(); g.moveTo(X - 150, 800); g.quadraticCurveTo(X - 150, 640, X - 20, 640); g.quadraticCurveTo(X + 210, 650, X + 220, 800); g.closePath(); fillStroke(g, grad(g, 0, 640, 0, 800, '#3a2a44', '#110b16'), 14);
      for (let i = 0; i < 26; i++) { const q = (u * 3.4 + rand(i + x)) % 1; g.fillStyle = i % 2 ? `rgba(255,205,100,${1 - q})` : `rgba(210,235,250,${.8 * (1 - q)})`; g.beginPath(); g.arc(X + 180 + q * 420, 795 - Math.sin(q * 3.1) * 190 * rand(i), 11 * (1 - q) + 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(8,8,12,.65)'; g.lineWidth = 34; g.beginPath(); g.moveTo(X + 220, 815); g.lineTo(x + 240, 815); g.stroke();
    }
  },
  palm(g, u) {                        // kendi eline bakis: titreyen acik el
    const grow = 1 + .04 * ease(u / 2);
    g.translate(960, 560); g.scale(grow, grow); g.translate(-960, -560);
    hand(g, 1000, 590, -1.25, .06 + .05 * Math.sin(u * 5), 6, u);
    g.strokeStyle = 'rgba(255,190,90,.55)'; g.lineWidth = 10; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = -2.9 + i * .33, r = 470 + 30 * Math.sin(u * 7 + i); g.beginPath(); g.moveTo(1040 + Math.cos(a) * r, 450 + Math.sin(a) * r); g.lineTo(1040 + Math.cos(a) * (r + 80), 450 + Math.sin(a) * (r + 80)); g.stroke(); }
  },
  cup(g, u) {                         // parmaklar arasinda ezilen bardak
    g.fillStyle = grad(g, 0, 710, 0, H, '#8a6a4a', '#5a422f'); g.fillRect(0, 712, W, 380);
    const k = ease((u - 1.2) / .25), w = 300 - 170 * k, x = 1060, y = 440;
    g.beginPath(); g.moveTo(x - w / 2 - 30 * (1 - k), y - 240); g.lineTo(x + w / 2 + 30 * (1 - k), y - 240); g.quadraticCurveTo(x + w / 2 - 105 * k, y, x + w / 2 - 30, y + 270); g.lineTo(x - w / 2 + 30, y + 270); g.quadraticCurveTo(x - w / 2 + 105 * k, y, x - w / 2 - 30 * (1 - k), y - 240); g.closePath(); fillStroke(g, grad(g, x - 150, 0, x + 150, 0, '#fbf6ea', '#c9c0ae'), 14);
    box(g, x - w * .3, y + 40, w * .6, 110, 12, '#b75c43', 10);
    if (u > 1.2) for (let i = 0; i < 60; i++) {
      const q = u - 1.2, a = -2.8 + rand(i) * 2.5, v = 380 + rand(i + 1) * 800, px = x + Math.cos(a) * v * q, py = y - 240 + Math.sin(a) * v * q + 1500 * q * q;
      if (py < 760) { g.beginPath(); g.arc(px, py, 10 + rand(i + 2) * 18, 0, 7); fillStroke(g, '#6b4025', 5); }
    }
    hand(g, 640 + 80 * k, 520, 0, .42 + .2 * k, u > 1.2 && u < 1.8 ? 8 : 0, u);
  },
  handle(g, u) {                      // kapi kolu burkulur
    box(g, 520, -40, 1500, 1160, 0, grad(g, 520, 0, 1920, 0, '#8b664b', '#5f4330'), 16);
    for (const y of [90, 690]) box(g, 900, y, 760, 330, 24, '#7a583f', 12);
    const k = ease((u - .8) / .6);
    box(g, 800, 390, 170, 300, 40, grad(g, 800, 390, 970, 690, '#f0d48a', '#a8843c'), 14);
    g.save(); g.translate(885, 520); g.rotate(.85 * k);
    g.beginPath(); g.moveTo(-30, -40); g.quadraticCurveTo(170, -40 - 120 * k, 360, -40 + 60 * k); g.lineTo(360, 45 + 60 * k); g.quadraticCurveTo(170, 45 - 120 * k, -30, 45); g.closePath(); fillStroke(g, grad(g, 0, -40, 0, 45, '#f6dd98', '#a8843c'), 14);
    g.restore();
    const tip = [885 + Math.cos(.85 * k) * 320, 520 + Math.sin(.85 * k) * 320];
    g.save(); g.translate(tip[0] + 140, tip[1] + 10); g.scale(-1, 1); hand(g, 0, 0, .3 * k, .7, k > 0 && k < 1 ? 7 : 0, u); g.restore();
    if (k > .7) { g.strokeStyle = INK; g.lineWidth = 8; for (const [a, b] of [[[800, 690], [730, 800]], [[800, 690], [880, 830]], [[970, 390], [1060, 300]]]) { g.beginPath(); g.moveTo(...a); g.lineTo((a[0] + b[0]) / 2 + 30, (a[1] + b[1]) / 2); g.lineTo(...b); g.stroke(); } }
  },
};

let bg;
export function drawInsert(g, name, u) {
  bg ??= document.createElement('canvas'); bg.width = 480; bg.height = 270;
  const b = bg.getContext('2d'); b.filter = 'blur(7px) brightness(.55) saturate(.9)'; b.drawImage(g.canvas, -14, -8, 508, 286);
  g.save(); g.drawImage(bg, 0, 0, W, H);
  const push = 1 + .025 * Math.min(u, 3); g.translate(960, 540); g.scale(push, push); g.translate(-960, -540);
  if (name === 'bumper' && u > 1.1 && u < 1.6) g.translate(Math.sin(u * 90) * 22 * (1.6 - u), Math.cos(u * 71) * 18 * (1.6 - u));
  DRAW[name](g, u);
  g.restore();
}

/** Isinlanma gecisi: kesmenin iki yaninda merkeze dogru hizli iz. k: 0..1 siddet. */
export function whip(g, k) {
  if (k <= .01) return;
  bg ??= document.createElement('canvas'); bg.width = 960; bg.height = 540;
  const b = bg.getContext('2d'); b.filter = 'none'; b.drawImage(g.canvas, 0, 0, 960, 540);
  g.save();
  for (let i = 1; i <= 6; i++) { const s = 1 + i * .07 * k; g.globalAlpha = .34; g.drawImage(bg, 960 - 960 * s, 540 - 540 * s, 1920 * s, 1080 * s); }
  g.globalAlpha = .28 * k * k; g.fillStyle = '#eaf2ff'; g.fillRect(0, 0, W, H);
  g.restore();
}
