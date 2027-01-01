// sets.js : on izleme icin boyali arka planlar ve aksesuarlar (cizgi film tarzi, kalin kontur).
import { card, rng, vgrad, rrect } from '/engine/src/layer.js';

const INK = '#0b0710';
function box(g, x, y, w, h, r, fill, lw = 8) { rrect(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); } }

export function city(scene) {
  const G = [];
  G.push(card(scene, 70, 30, (g, w, h) => {      // gunduz gokyuzu
    g.fillStyle = vgrad(g, 0, 0, h, [[0, '#8fb4cf'], [.55, '#d6e6ee'], [1, '#f1f1ea']]); g.fillRect(0, 0, w, h);
    const r = rng(3); g.fillStyle = 'rgba(238,243,247,.92)';
    for (let i = 0; i < 14; i++) { const x = r() * w, y = h * (.12 + r() * .25); for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + j * 45, y - (j % 2) * 18, 55, 30, 0, 0, 7); g.fill(); } }
  }, { px: 40, pos: [0, 4, -18], order: -100 }));
  const row = (z, W, H, y, cols, seed, order, px, blur) => G.push(card(scene, W, H, (g, w, h) => {
    const r = rng(seed); let x = -20; g.filter = `blur(${blur}px)`;
    while (x < w) {
      const bw = w * (.07 + r() * .05), bh = h * (.45 + r() * .5);
      box(g, x, h - bh, bw, bh + 20, 8, cols[Math.floor(r() * cols.length)], 5);
      for (let yy = h - bh + 24; yy < h - 130; yy += 70) for (let xx = x + 22; xx < x + bw - 46; xx += 58) box(g, xx, yy, 34, 42, 5, '#bfe3f5', 4);
      box(g, x + 18, h - 96, bw - 36, 100, 6, '#8fb7c4', 4);                      // vitrin
      box(g, x + 8, h - 118, bw - 16, 30, 8, r() < .5 ? '#e07a5f' : '#4f9d8f', 4);  // tente
      x += bw + 4;
    }
  }, { px, pos: [0, y, z], order }));
  row(-13, 46, 8, 3.9, ['#c9d8df', '#d9d3c3', '#bfd3c9'], 11, -90, 55, 3);
  row(-7, 34, 5.4, 2.7, ['#efd9b0', '#cfe0c3', '#f2c6a7', '#bcd8e6', '#e8e2d0'], 29, -80, 90, 1.5);
  for (const x of [-9, -5.2, 4.6, 8.8]) G.push(card(scene, 2.2, 3.6, (g, w, h) => {   // agac
    box(g, w * .45, h * .55, w * .1, h * .45, 6, '#8a6248', 6);
    for (const [a, b, c] of [[.34, .42, .26], [.66, .42, .26], [.5, .28, .3], [.5, .5, .27]]) { g.beginPath(); g.arc(w * a, h * b, w * c, 0, 7); g.fillStyle = '#6fae62'; g.fill(); }
  }, { px: 90, pos: [x, 2.0, -4.2], order: -60 }));
  G.push(card(scene, 34, 5, (g, w, h) => {      // kaldirim + islak yol
    const u = h / 5;
    g.fillStyle = '#d8d2c4'; g.fillRect(0, 0, w, u * .5); g.fillStyle = INK; g.fillRect(0, u * .5, w, 6);
    g.fillStyle = vgrad(g, 0, u * .5, h, [[0, '#8b919b'], [1, '#666c77']]); g.fillRect(0, u * .5 + 6, w, h);
    const r = rng(5), tints = ['210,232,248', '245,225,185', '190,215,225', '235,190,165'];
    for (let i = 0; i < 90; i++) {                 // binalarin islak yoldaki dikey yansimalari
      const x = r() * w, y = u * (.58 + r() * .25), len = u * (.5 + r() * 1.6), bw = 12 + r() * 46, c = tints[i % 4];
      g.fillStyle = vgrad(g, 0, y, y + len, [[0, `rgba(${c},.42)`], [1, `rgba(${c},0)`]]); g.fillRect(x, y, bw, len);
    }
    for (let i = 0; i < 16; i++) {                 // su birikintileri
      const x = r() * w, y = u * (.95 + r() * 1.5), rx = 90 + r() * 190, ry = 12 + r() * 17;
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = 'rgba(200,228,248,.7)'; g.fill();
      g.beginPath(); g.ellipse(x, y, rx * .55, ry * .5, 0, 0, 7); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
    }
    g.fillStyle = '#fbf6e6'; for (let x = 40; x < w; x += u * 1.6) g.fillRect(x, u * 1.65, u * .8, u * .09);
  }, { px: 100, pos: [0, 0.42 - 2.5, -0.35], order: -10 }));
  return G;
}

export function bus(scene) {   // on tarafi sola bakar
  const m = card(scene, 8, 4.2, (g, w, h) => {
    const u = w / 8;
    box(g, u * .2, h * .06, u * 7.6, h * .76, u * .35, '#e7a23a', 11);
    box(g, u * .2, h * .58, u * 7.6, h * .1, 0, '#b8532f', 7);
    box(g, u * .38, h * .16, u * 1.15, h * .34, u * .16, '#a9d6ee');
    for (let i = 0; i < 5; i++) box(g, u * (1.8 + i * 1.15), h * .16, u * .95, h * .28, u * .1, '#8fc0e0');
    box(g, u * .06, h * .575, u * .42, h * .12, 14, '#5b5668');          // on tampon
    box(g, u * .3, h * .47, u * .26, h * .08, 10, '#fff3c4', 6);        // far
    for (const x of [1.5, 6.1]) { g.beginPath(); g.arc(u * x, h * .82, u * .58, 0, 7); g.fillStyle = '#17131f'; g.fill(); g.lineWidth = 10; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.arc(u * x, h * .82, u * .23, 0, 7); g.fillStyle = '#8d879c'; g.fill(); g.stroke(); }
  }, { px: 130, order: 20 });
  return m;
}

export function clinic(scene) {
  const G = [];
  G.push(card(scene, 40, 20, (g, w, h) => { g.fillStyle = vgrad(g, 0, 0, h, [[0, '#dcebee'], [1, '#eef4f2']]); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,95,115,.25)'; for (let x = 0; x < w; x += 320) g.fillRect(x, 0, 8, h); }, { px: 50, pos: [0, 5, -6], order: -100 }));
  G.push(card(scene, 4.6, 2.8, (g, w, h) => { box(g, 6, 6, w - 12, h - 12, 24, '#a9d8f2', 12);
    const r = rng(9); g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 40; i++) g.fillRect(30 + r() * (w - 60), h * .45 + r() * h * .45, 12, 16);
    g.strokeStyle = '#e8eef0'; g.lineWidth = 16; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w / 2, h - 6); g.stroke(); }, { px: 100, pos: [-4.6, 3.4, -5.6], order: -90 }));
  G.push(card(scene, 34, 5, (g, w, h) => { const u = h / 5; g.fillStyle = '#9fb7b9'; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.fillRect(0, 0, w, 7);
    g.strokeStyle = 'rgba(20,35,45,.35)'; g.lineWidth = 6; for (let x = 0; x < w; x += u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - u * .8, h); g.stroke(); } }, { px: 100, pos: [0, 0.42 - 2.5, -0.35], order: -10 }));
  return G;
}

/** test duzenegi: load 0..1 gosterge, bend 0..1 cerceve egilmesi, lift = plakanin yuksekligi */
export function rig(scene) {
  const m = card(scene, 3.6, 4, () => {}, { px: 150, order: 10 });
  const P = m.userData.paint, g = P.g, w = P.w, h = P.h, u = w / 3.6;
  m.userData.set = ({ load = 0, bend = 0, lift = 0 }) => {
    g.clearRect(0, 0, w, h);
    const post = (x, dir) => { g.lineCap = 'round'; for (const [lw, c] of [[46, INK], [30, '#7c8894']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(x, h - 16); g.quadraticCurveTo(x + dir * bend * u * .75, h * .6, x + dir * bend * u * .18, h * .26 + bend * u * .2); g.stroke(); } };
    post(u * .55, 1); post(u * 3.05, -1);
    g.lineWidth = 38; g.strokeStyle = INK; g.beginPath(); g.moveTo(u * .55 + bend * u * .18, h * .26 + bend * u * .2); g.quadraticCurveTo(w / 2, h * .26 + bend * u * .9, u * 3.05 - bend * u * .18, h * .26 + bend * u * .2); g.stroke();
    g.lineWidth = 22; g.strokeStyle = '#98a4b0'; g.stroke();
    const py = h - u * (.55 + lift);
    box(g, u * .95, py, u * 1.7, u * .28, 18, '#3d4652');
    for (const x of [.95, 2.3]) box(g, u * x, py - u * .14, u * .35, u * .56, 14, '#2b3039');
    box(g, u * .9, 10, u * 1.8, u * .62, 20, '#1e2733');
    g.fillStyle = load > .8 ? '#ff5544' : load > .45 ? '#ffc107' : '#5fe08a';
    g.fillRect(u * 1.0, u * .3, u * 1.6 * load, u * .18);
    g.font = `700 ${u * .2}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#e8eef4'; g.fillText(`FORCE  ${(1 + 9 * load).toFixed(1)}×`, u * 1.8, u * .23);
    P.tex.needsUpdate = true;
  };
  m.userData.set({});
  return m;
}

/** Dunya koordinatinda efekt katmani. draw(g, X, Y, u): X/Y dunya->piksel, u = piksel/birim. */
export function fxLayer(scene) {
  const u = 100, W = 18, H = 8, cy = 2.5;
  const m = card(scene, W, H, () => {}, { px: u, order: 60, noDepth: true });
  m.position.set(0, cy, .05);
  const P = m.userData.paint;
  const X = x => (x + W / 2) * u, Y = y => (cy + H / 2 - y) * u;
  return { mesh: m, draw(fn) { P.g.clearRect(0, 0, P.w, P.h); P.g.save(); fn(P.g, X, Y, u); P.g.restore(); P.tex.needsUpdate = true; } };
}
