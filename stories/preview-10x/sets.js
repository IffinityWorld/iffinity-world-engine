// sets.js : on izleme icin boyali arka planlar ve aksesuarlar (cizgi film tarzi, kalin kontur).
import { card, rng, vgrad, rrect } from '/engine/src/layer.js';

const INK = '#0b0710';
function box(g, x, y, w, h, r, fill, lw = 8) { rrect(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); } }

export function city(scene) {
  const G = [];
  G.push(card(scene, 70, 30, (g, w, h) => { g.fillStyle = vgrad(g, 0, 0, h, [[0, '#1b2350'], [.45, '#5a4a86'], [.62, '#e08a6a'], [1, '#3a2b45']]); g.fillRect(0, 0, w, h);
    const r = rng(3); g.fillStyle = 'rgba(30,26,60,.55)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(r() * w, h * (.1 + r() * .2), 160 + r() * 220, 34 + r() * 30, 0, 0, 7); g.fill(); } },
    { px: 40, pos: [0, 4, -18], order: -100 }));
  const skyline = (z, W, H, y, base, lit, seed, order, px) => G.push(card(scene, W, H, (g, w, h) => {
    g.filter = `blur(${z < -10 ? 4 : 2}px)`;
    const r = rng(seed); let x = -20;
    while (x < w) {
      const bw = w * (.04 + r() * .05), bh = h * (.35 + r() * .6);
      box(g, x, h - bh, bw, bh + 20, 6, base, 6);
      for (let yy = h - bh + 22; yy < h - 40; yy += 46) for (let xx = x + 16; xx < x + bw - 26; xx += 38) {
        const on = r() < .28; box(g, xx, yy, 20, 28, 3, on ? lit : 'rgba(12,10,28,.55)', on ? 3 : 0);
      }
      x += bw + 6;
    }
  }, { px, pos: [0, y, z], order }));
  skyline(-13, 46, 9, 4.3, '#2b2a55', '#ffcf8a', 11, -90, 60);
  skyline(-7, 34, 6.4, 3.1, '#3b2f55', '#ffd9a0', 29, -80, 90);
  G.push(card(scene, 34, 5, (g, w, h) => {      // kaldirim + yol
    const u = h / 5;
    g.fillStyle = '#6b6280'; g.fillRect(0, 0, w, u * .5); g.fillStyle = INK; g.fillRect(0, u * .5, w, 7);
    g.fillStyle = vgrad(g, 0, u * .5, h, [[0, '#2d2a40'], [1, '#14121f']]); g.fillRect(0, u * .5 + 7, w, h);
    const r = rng(5);
    for (let i = 0; i < 70; i++) { g.fillStyle = r() < .5 ? 'rgba(255,190,120,.16)' : 'rgba(150,180,255,.14)'; g.fillRect(r() * w, u * (.7 + r() * 2), 8 + r() * 14, 40 + r() * 130); }
    g.fillStyle = '#d9c9a0'; for (let x = 40; x < w; x += u * 1.6) g.fillRect(x, u * 1.65, u * .8, u * .09);
  }, { px: 110, pos: [0, 0.42 - 2.5, -0.35], order: -10 }));
  for (const x of [-7, -2.6, 4.2, 9]) G.push(card(scene, 1.6, 5.4, (g, w, h) => {   // sokak lambasi
    g.fillStyle = INK; g.fillRect(w * .46, h * .1, w * .08, h * .9);
    const r = g.createRadialGradient(w / 2, h * .11, 4, w / 2, h * .11, w * .5); r.addColorStop(0, 'rgba(255,214,150,.95)'); r.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h * .35); box(g, w * .36, h * .07, w * .28, h * .05, 14, '#ffe2ac', 6);
  }, { px: 100, pos: [x, 3.0, -3.2], order: -60 }));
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

export function crowd(scene) {
  return card(scene, 14, 3, (g, w, h) => {
    const r = rng(41), cols = ['#4a3f66', '#3c4f6b', '#5b3f55', '#40564f'];
    for (let i = 0; i < 17; i++) {
      const x = w * (i + .5) / 17 + (r() - .5) * 50, s = .8 + r() * .35, base = h;
      box(g, x - 45 * s, base - 190 * s, 90 * s, 190 * s + 20, 40 * s, cols[i % 4]);
      g.beginPath(); g.arc(x, base - 235 * s, 52 * s, 0, 7); g.fillStyle = '#d9b4a0'; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.arc(x, base - 250 * s, 55 * s, Math.PI * .92, Math.PI * 2.08); g.fillStyle = '#2a1d22'; g.fill(); g.stroke();
      g.fillStyle = INK; for (const dx of [-17, 17]) { g.beginPath(); g.ellipse(x + dx * s, base - 228 * s, 6 * s, 11 * s, 0, 0, 7); g.fill(); }
      if (i % 4 === 1) box(g, x + 30 * s, base - 200 * s, 30 * s, 52 * s, 6, '#bfe4ff', 6);
    }
  }, { px: 100, pos: [0, 1.55, -3.0], order: -30 });
}

export function clinic(scene) {
  const G = [];
  G.push(card(scene, 40, 20, (g, w, h) => { g.fillStyle = vgrad(g, 0, 0, h, [[0, '#8fa9b8'], [1, '#b9ccd0']]); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,95,115,.25)'; for (let x = 0; x < w; x += 320) g.fillRect(x, 0, 8, h); }, { px: 50, pos: [0, 5, -6], order: -100 }));
  G.push(card(scene, 4.6, 2.8, (g, w, h) => { box(g, 6, 6, w - 12, h - 12, 24, '#27365a', 12);
    const r = rng(9); g.fillStyle = 'rgba(255,208,150,.9)'; for (let i = 0; i < 40; i++) g.fillRect(30 + r() * (w - 60), h * .45 + r() * h * .45, 12, 16);
    g.strokeStyle = '#e8eef0'; g.lineWidth = 16; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w / 2, h - 6); g.stroke(); }, { px: 100, pos: [-4.6, 3.4, -5.6], order: -90 }));
  G.push(card(scene, 34, 5, (g, w, h) => { const u = h / 5; g.fillStyle = '#56707c'; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.fillRect(0, 0, w, 7);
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

export function doctor(scene) {
  const m = card(scene, 1.8, 2.8, () => {}, { px: 200, order: 25 });
  const P = m.userData.paint, g = P.g, w = P.w, h = P.h, u = w / 1.8;
  m.userData.set = (lower = 0, t = 0) => {
    g.clearRect(0, 0, w, h); const cx = w / 2, gy = h - 10;
    for (const x of [-.17, .17]) { g.lineCap = 'round'; for (const [lw, c] of [[38, INK], [22, '#26303c']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(cx + x * u * .8, gy - u * .8); g.lineTo(cx + x * u, gy - 30); g.stroke(); }
      box(g, cx + x * u - 45, gy - 46, 90, 44, 22, '#1d2028'); }
    const b = Math.sin(t * 1.8) * 3;
    box(g, cx - u * .42, gy - u * 1.62 + b, u * .84, u * .95, 46, '#eef3f6', 10);
    g.lineWidth = 8; g.strokeStyle = INK; g.beginPath(); g.moveTo(cx, gy - u * 1.6 + b); g.lineTo(cx, gy - u * .7 + b); g.stroke();
    const hy = gy - u * 2.02 + b;
    g.beginPath(); g.arc(cx, hy, u * .42, 0, 7); g.fillStyle = '#f2cbb2'; g.fill(); g.lineWidth = 10; g.stroke();
    g.beginPath(); g.arc(cx, hy - 14, u * .44, Math.PI * .93, Math.PI * 2.07); g.quadraticCurveTo(cx + 20, hy - u * .2, cx - u * .42, hy - 6); g.fillStyle = '#9aa0ac'; g.fill(); g.stroke();
    g.fillStyle = INK; for (const x of [-.22, -.02]) { g.beginPath(); g.ellipse(cx + x * u, hy + 10, 9, 17, 0, 0, 7); g.fill(); }
    g.save(); g.translate(cx - u * .42, gy - u * (1.3 - .5 * lower) + b); g.rotate(-.25 + .35 * lower);
    box(g, -u * .26, -u * .3, u * .42, u * .56, 12, '#b9874f'); box(g, -u * .21, -u * .22, u * .32, u * .42, 4, '#fdfaf0', 4); g.restore();
    g.beginPath(); g.arc(cx - u * .34, gy - u * (1.08 - .5 * lower) + b, 30, 0, 7); g.fillStyle = '#f2cbb2'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    P.tex.needsUpdate = true;
  };
  return m;
}
