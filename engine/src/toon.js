// toon.js : onayli cizimlerden (characters/toon) animasyonlu karakter. Bacaklar gait.js ile cizilir,
// bas/govde/kol/ayak orijinal cizimdir. Her karede tek bir karta boyanir.
import { card } from './layer.js';
import { walkSide } from './gait.js';

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Gorsel yuklenemedi: ' + src)); i.src = src; });
const CW = 1100, CH = 1200, GY = 1120, CX = 550;   // kart tuvali: zemin ve merkez
const UNIT = 2.4 / 910;                            // Alex boyu ~2.4 dunya birimi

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
    if (s.view === 'front' || s.view === 'back') paintStill(g, s); else paintSide(g, s);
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

  function leg(g, hx, hy, l, dark) {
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
    if (dark) { /* arka bacak rengi card sirasiyla ayrilir */ }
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
    g.drawImage(img.body, dx, dy);
    // kol: omuz etrafinda doner (ekranda pozitif aci = geriye)
    const [sx, sy] = rig.shoulder;
    const swing = s.armAngle != null ? s.armAngle : gait ? -gait.left.arm.upper : 0;
    g.translate(sx + dx, sy + dy); g.rotate(swing * Math.PI / 180); g.translate(-sx - dx, -sy - dy);
    g.drawImage(img.arm, dx, dy);
    g.restore();
    if (s.mouth > 0.02) {
      const [mx, my] = rig.mouth;
      g.save(); g.translate(CX, hy); g.rotate(s.lean || 0); g.translate(-CX, -hy);
      g.fillStyle = '#2a0c14'; g.beginPath(); g.ellipse(mx + dx, my + dy, 9 + 4 * s.mouth, 4 + 11 * s.mouth, -0.2, 0, Math.PI * 2); g.fill();
      g.restore();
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
    /** pose: { x, y, z, view:'side'|'front'|'back', flip, walking, phase, lean, mouth, armAngle, crouch, spread, squash, t } */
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
