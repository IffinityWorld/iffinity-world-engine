// toon.js : onayli cizimlerden (characters/toon) animasyonlu karakter. Bacaklar gait.js ile cizilir,
// bas/govde/kol/ayak orijinal cizimdir. Her karede tek bir karta boyanir.
import { card } from './layer.js';
import { walkSide } from './gait.js';
import { EXPRESSIONS } from './expression.js';
import { GESTURES, STYLE, drawArm } from './gestures.js';

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Gorsel yuklenemedi: ' + src)); i.src = src; });
const CW = 1100, CH = 1200, GY = 1120, CX = 550;   // kart tuvali: zemin ve merkez
const UNIT = 2.4 / 910;                            // Alex boyu ~2.4 dunya birimi

// on cizimlerdeki yuz yerleri (goz, agiz, bas merkezi/yari genisligi, boyun ve kalca satiri)
const FRONT = {
  alex: { eyes: [[175, 271, 12, 21], [254, 261, 12, 21]], slant: -.12, mouth: [217, 322, 18, 11], eyeColor: '#fb921c', skinColor: '#fbd0c9', head: [200, 185], neck: 352, hip: 640 },
  maya: { eyes: [[153, 270, 14, 24], [235, 265, 14, 24]], slant: 0, mouth: [193, 319, 15, 11], eyeColor: '#f8d8cb', skinColor: '#f7d9ce', head: [192, 188], neck: 350, hip: 640 },
  eli: { eyes: [[208, 277, 11, 27], [311, 277, 11, 27]], slant: 0, mouth: [260, 320, 16, 10], eyeColor: '#fcd0b7', skinColor: '#fccfb7', head: [256, 200], neck: 345, hip: 660 },
};

export async function createToon(parent, name, { order = 30 } = {}) {
  const rig = (await (await fetch('/characters/toon/rig.json')).json())[name];
  const img = {};
  await Promise.all(['body', 'arm', 'foot', 'front', 'back'].map(async k => { img[k] = await load(`/characters/toon/${name}/${k}.png`); }));
  const [hipX, hipY] = rig.hip, [ankX, ankY] = rig.ankle;
  const legLen = ankY - hipY, seg = legLen / 2 + 1, ankleH = rig.ground - ankY;
  const gaitOpt = { thigh: seg, shin: seg, hipHeight: legLen - 4, stride: 150, lift: 42, bob: 7, armSwing: 20, stance: 0.6 };
  const k = rig.height * UNIT;
  const state = {};

  function paint(g) {
    const s = state;
    g.save();
    g.translate(CX, 0); if (s.flip) g.scale(-1, 1); g.translate(-CX, 0);
    if (s.view === 'quarter') paintQuarter(g, s); else if (s.view === 'front' || s.view === 'back') paintStill(g, s); else paintSide(g, s);
    g.restore();
  }

  function paintStill(g, s) {
    const im = img[s.view];
    const breathe = 1 + 0.006 * Math.sin(s.t * 2.1);
    g.save();
    g.translate(CX, GY); g.rotate(s.lean || 0); g.scale(1, breathe * (s.squash || 1));
    const x = -im.width / 2, y = -rig.ground;
    g.drawImage(im, x, y);
    g.restore();
  }

  // Capraz (3/4) bakis: onayli ON cizim + canli yuz, sonra bas/govde silindir gibi cevrilir
  // (ortadaki ayrintilar bakilan yone kayar, kenarlar yerinde kalir). Yeni cizim yok.
  let buf = null;
  function paintQuarter(g, s) {
    const im = img.front, F = FRONT[name], turn = Math.max(-.3, Math.min(.3, s.turn ?? .2));
    buf ??= document.createElement('canvas'); buf.width = im.width; buf.height = im.height;
    const b = buf.getContext('2d'); b.drawImage(im, 0, 0); frontFace(b, s, F);
    const breathe = (1 + 0.006 * Math.sin(s.t * 2.1)) * (s.squash || 1);
    g.save(); g.translate(CX, GY); g.rotate(s.lean || 0); g.scale(1, breathe);
    const x0 = -im.width / 2, y0 = -rig.ground, STEP = 4;
    const band = (y, h, cx, hw, k) => {                 // yatay serit: cx merkezli, hw yari genislik, k kayma
      const map = x => { const u = (x - cx) / hw; return Math.abs(u) < 1 ? x + k * hw * (1 - u * u) : x; };
      for (let x = 0; x < im.width; x += STEP) { const a = map(x), c = map(Math.min(im.width, x + STEP)); g.drawImage(buf, x, y, Math.min(STEP, im.width - x), h, x0 + a, y0 + y, c - a + .8, h + .6); }
    };
    const N = F.neck, H = F.hip;
    band(0, N - 24, F.head[0], F.head[1], turn);
    for (let y = N - 24; y < N + 24; y += 6) { const q = (y - (N - 24)) / 48; band(y, 6, F.head[0], F.head[1], turn * (1 - q) + turn * .3 * q); }
    for (let y = N + 24; y < H; y += 24) { const q = (y - N - 24) / (H - N - 24); band(y, Math.min(24, H - y), F.head[0], F.head[1] * .9, turn * .3 * (1 - q)); }
    g.drawImage(buf, 0, H, im.width, im.height - H, x0, y0 + H, im.width, im.height - H);
    g.restore();
  }

  function frontFace(g, s, F) {
    const e = typeof s.expr === 'object' && s.expr ? s.expr : EXPRESSIONS[s.expr || 'neutral'];
    const blink = s.blink || 0, talk = s.mouth || 0, ink = '#0b0508';
    const eyes = blink > .02 || Object.keys(e).some(k => k[0] !== 'm' && Math.abs(e[k] - EXPRESSIONS.neutral[k]) > .02);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (eyes) F.eyes.forEach(([x, y, rx, ry], i) => {
      g.fillStyle = F.eyeColor; g.beginPath(); g.ellipse(x, y - 7, rx + 13, ry + 12, F.slant, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.strokeStyle = ink;
      const h = Math.max(2.5, ry * e.h * (1 - blink));
      if (e.arc > .5) { g.lineWidth = 9; g.beginPath(); g.moveTo(x - rx - 4, y + 4); g.quadraticCurveTo(x, y - 14, x + rx + 4, y + 4); g.stroke(); }
      else { g.beginPath(); g.ellipse(x, y + (ry - h) * .25, rx * e.w, h, 0, 0, Math.PI * 2); g.fill(); }
      const by = y - ry * Math.max(e.h, .62) - e.lift * .8 + 1, half = rx + 12, tilt = e.tilt * half * (i ? -1 : 1);   // on yuzde kaslar aynali
      g.lineWidth = 9; g.beginPath(); g.moveTo(x - half, by - tilt); g.lineTo(x + half, by + tilt); g.stroke();
    });
    if (talk > .02 || ['mw', 'mo', 'mc'].some(k => Math.abs(e[k] - EXPRESSIONS.neutral[k]) > .3)) {
      const [mx, my, mw, mh] = F.mouth;
      g.fillStyle = F.skinColor; g.beginPath(); g.ellipse(mx, my, mw + 4, mh + 3, 0, 0, Math.PI * 2); g.fill();
      const w = talk > .02 ? Math.max(11, e.mw * .9) : e.mw * 1.1, open = talk > .02 ? Math.max(3 + 11 * talk, e.mo * (.5 + .6 * talk)) : e.mo, c = e.mc;
      g.strokeStyle = ink; g.lineWidth = 6; g.fillStyle = '#b8505c';
      g.beginPath(); g.moveTo(mx - w, my - c * .6); g.quadraticCurveTo(mx, my + c - open * .7, mx + w, my - c * .6); g.quadraticCurveTo(mx, my + c + open * 1.5, mx - w, my - c * .6); g.closePath(); g.fill(); g.stroke();
    }
  }

  function leg(g, hx, hy, l) {
    const P = (p) => [hx + p.x, GY - ankleH - p.y];
    const knee = P(l.knee), foot = P(l.foot);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, c] of [[50, '#07030b'], [34, rig.legColor]]) {
      g.strokeStyle = c; g.lineWidth = w;
      g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(knee[0], knee[1], ...foot); g.stroke();
    }
    // ayak: havadayken burnu hafif asagi
    g.save(); g.translate(...foot); g.rotate(l.planted ? 0 : Math.min(0.35, l.foot.y / 120));
    g.drawImage(img.foot, rig.footOrigin[0] - ankX, rig.footOrigin[1] - ankY);
    g.restore();
  }

  function paintSide(g, s) {
    const gait = s.walking ? walkSide(s.phase, gaitOpt) : null;
    const hipH = gait ? gait.hipY : legLen - 1 + (s.crouch ? -s.crouch : 0);
    const hy = GY - ankleH - hipH;
    const dx = CX - hipX, dy = hy - hipY;        // govdeyi kalcaya tasi
    const still = (x) => {
      const foot = { x, y: 0 }, mid = { x: x * 0.5 + (s.crouch || 0) * 0.9, y: hipH / 2 };
      return { knee: mid, foot, planted: true };
    };
    const L = gait ? gait.left.leg : still((s.spread || 0) + 8), R = gait ? gait.right.leg : still(-(s.spread || 0) - 14);
    g.save(); g.filter = 'brightness(0.72)'; leg(g, CX - 6, hy, R); g.restore();
    leg(g, CX + 4, hy, L);

    g.save();
    g.translate(CX, hy); g.rotate(s.lean || 0); g.translate(-CX, -hy);
    const ges = s.gesture && s.gesture.k > .03 && STYLE[name] ? s.gesture : null;
    const [sx, sy] = rig.shoulder, shoulder = [sx + dx, sy + dy + 8];
    if (ges) drawArm(g, ges.name, name, ges.k, 'far', shoulder);
    const tilt = ges ? (GESTURES[ges.name].tilt || 0) * ges.k : 0, neck = (STYLE[name]?.neck ?? 360) + dy, nx = sx + dx + 20;
    const head = (draw) => { g.save(); g.translate(nx, neck); g.rotate(tilt); g.translate(-nx, -neck); draw(); g.restore(); };
    if (!tilt) g.drawImage(img.body, dx, dy);
    else {
      g.save(); g.beginPath(); g.rect(dx - 50, neck - 4, 800, 1200); g.clip(); g.drawImage(img.body, dx, dy); g.restore();
      head(() => { g.beginPath(); g.rect(dx - 50, -200, 800, neck + 206); g.clip(); g.drawImage(img.body, dx, dy); });
    }
    // kol: omuz etrafinda doner (ekranda pozitif aci = geriye)
    const swing = s.armAngle != null ? s.armAngle : gait ? -gait.left.arm.upper : 0;
    if (!ges) { g.translate(sx + dx, sy + dy); g.rotate(swing * Math.PI / 180); g.translate(-sx - dx, -sy - dy); g.drawImage(img.arm, dx, dy); }
    g.restore();
    g.save(); g.translate(CX, hy); g.rotate(s.lean || 0); g.translate(-CX, -hy);
    head(() => { g.translate(dx, dy); face(g, s); });
    g.restore();
    if (ges) {                                      // on kol yuzun onunde kalir
      g.save(); g.translate(CX, hy); g.rotate(s.lean || 0); g.translate(-CX, -hy);
      drawArm(g, ges.name, name, ges.k, 'near', shoulder, Math.sin(s.t * 9));
      g.restore();
    }
  }

  // Yuz: notr ve goz acikken orijinal cizim aynen kalir; aksi halde yalnizca goz/agiz ayni cizgi diliyle cizilir.
  function face(g, s) {
    const f = rig.face;
    if (!f) return;
    const e = typeof s.expr === 'object' && s.expr ? s.expr : EXPRESSIONS[s.expr || 'neutral'];
    const blink = s.blink || 0, talk = s.mouth || 0, ink = '#0b0508';
    const eyeChanged = blink > 0.02 || Object.keys(e).some(k => k[0] !== 'm' && Math.abs(e[k] - EXPRESSIONS.neutral[k]) > 0.02);
    const mouthChanged = talk > 0.02 || ['mw', 'mo', 'mc'].some(k => Math.abs(e[k] - EXPRESSIONS.neutral[k]) > 0.3);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (eyeChanged) {
      const [x, y, rx, ry] = f.eye;
      g.fillStyle = f.eyeColor; g.beginPath(); g.ellipse(x, y - (f.patchUp ?? 3), rx + (f.patch ?? 8), ry + (f.patchRy ?? 10), 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.strokeStyle = ink;
      const h = Math.max(2.5, ry * e.h * (1 - blink));
      if (e.arc > 0.5) { g.lineWidth = 8; g.beginPath(); g.moveTo(x - rx - 3, y + 4); g.quadraticCurveTo(x, y - 13, x + rx + 3, y + 4); g.stroke(); }
      else { g.beginPath(); g.ellipse(x, y + (ry - h) * 0.25, rx * e.w, h, 0, 0, Math.PI * 2); g.fill(); }
      const brow = Math.max(e.brow, f.browAlways ? 1 : 0);
      if (brow > 0.05) {
        const by = Math.max(f.browMin ?? -1e9, y - ry * Math.max(e.h, 0.62) - e.lift + 2), half = rx + 9;
        g.globalAlpha = Math.min(1, brow); g.lineWidth = 8;
        g.beginPath(); g.moveTo(x - half, by - e.tilt * half); g.lineTo(x + half, by + e.tilt * half); g.stroke(); g.globalAlpha = 1;
      }
    }
    if (mouthChanged) {
      const [mx, my, mw, mh] = f.mouth;
      g.fillStyle = f.skinColor; g.beginPath(); g.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2); g.fill();
      const w = talk > 0.02 ? Math.max(10, e.mw * .9) : e.mw, open = talk > 0.02 ? Math.max(3 + 10 * talk, e.mo * (.5 + .6 * talk)) : e.mo, c = e.mc;
      g.strokeStyle = ink; g.lineWidth = 5.5; g.fillStyle = '#b8505c';
      g.beginPath(); g.moveTo(mx - w, my - c * 0.6);
      g.quadraticCurveTo(mx, my + c - open * 0.7, mx + w, my - c * 0.6);
      g.quadraticCurveTo(mx, my + c + open * 1.5, mx - w, my - c * 0.6);
      g.closePath(); g.fill(); g.stroke();
    }
  }

  const mesh = card(parent, CW * k, CH * k, paint, { px: 1 / k, order });
  const shadow = card(parent, 620 * k, 90 * k, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(0, h / 2); g.scale(1, h / w); g.translate(0, -w / 2); g.fillStyle = r; g.fillRect(0, 0, w, w); g.restore();
  }, { px: 1 / k / 2, order: order - 1, noDepth: true });

  return {
    mesh,
    /** Bir yurume dongusunde alinan yol (dunya birimi): ayak kaymamasi icin. */
    cycleLength: (gaitOpt.stride / gaitOpt.stance) * k,
    setVisible(v) { mesh.visible = shadow.visible = v; },
    /** pose: { x, y, z, view:'side'|'quarter'|'front'|'back', turn (-.3..3), flip, walking, phase, lean, mouth, armAngle, crouch, spread, squash, expr, blink, t } */
    set(pose) {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, { view: 'side', t: 0 }, pose);
      const { x = 0, y = 0, z = 0 } = pose;
      mesh.position.set(x, y + (GY - CH / 2) * k, z);
      shadow.position.set(x, 0.01, z - 0.02);
      mesh.userData.paint.redraw();
    },
  };
}
