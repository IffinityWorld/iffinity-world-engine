// yuz.js — cizim dokusunun uzerinde canli goz/kas/agiz + parca eklemi. Notr halde orijinal cizim aynen kalir.
import * as THREE from 'three';
import { EXPRESSIONS } from './expression.js';

// [x, y, rx, ry] goz; [x, y, yari genislik, yari yukseklik] agiz — ilgili cizimin piksel koordinatlari
const FACES = {
  alex: {
    front: { eyes: [[175, 271, 12, 21], [254, 261, 12, 21]], slant: -.12, mouth: [217, 322, 18, 11], eye: '#fb921c', skin: '#fbd0c9' },
    side: { eyes: [[267, 260, 10, 22]], slant: 0, mouth: [265, 322, 19, 12], eye: '#fb921c', skin: '#fbd0c9', pad: [3, 3] },
    quarter: { eyes: [[118, 238, 9, 19]], slant: 0, mouth: [124, 293, 12, 7] },
  },
  eli: {
    front: { eyes: [[208, 277, 11, 27], [311, 277, 11, 27]], slant: 0, mouth: [260, 320, 16, 10], eye: '#fcd0b7', skin: '#fccfb7' },
    side: { eyes: [[353, 272, 10, 30]], slant: 0, mouth: [334, 318, 17, 11], eye: '#fcd0b7', skin: '#fccfb7', pad: [17, 10] },
    quarter: { eyes: [[154, 249, 9, 21], [217, 248, 10, 21]], slant: 0, mouth: [188, 295, 11, 7], pad: [7, 7] },
  },
  maya: {
    side: { eyes: [[226, 266, 11, 27]], slant: 0, mouth: [226, 318, 14, 11], eye: '#f8d8cb', skin: '#f7d9ce', pad: [5, 6] },
    quarter: { eyes: [[120, 250, 12, 19]], slant: 0, mouth: [116, 295, 10, 8], pad: [7, 8] },
  },
};

export function canvasArt(img, name, view) {
  const F = FACES[name]?.[view], c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  // yama rengi verilmemisse cizimden ornekle (gozun / agzin hemen yani)
  const pick = (x, y) => { const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
  const eyeColor = F && (F.eye || pick(F.eyes[0][0] + F.eyes[0][2] + 8, F.eyes[0][1]));
  const skin = F && (F.skin || pick(F.mouth[0] + F.mouth[2] + 7, F.mouth[1]));
  let last = '';
  function paint(s = {}) {
    if (!F) return;
    const e = s.expr ? (typeof s.expr === 'string' ? EXPRESSIONS[s.expr] : s.expr) : EXPRESSIONS.neutral;
    const blink = s.blink || 0, talk = s.talk || 0, N = EXPRESSIONS.neutral;
    const key = [blink.toFixed(2), talk.toFixed(2), ...Object.values(e).map(v => v.toFixed(2))].join();
    if (key === last) return; last = key;
    g.clearRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0); tex.needsUpdate = true;
    const ink = '#0b0508'; g.lineCap = 'round'; g.lineJoin = 'round';
    const eyes = blink > .02 || Object.keys(e).some(k => k[0] !== 'm' && Math.abs(e[k] - N[k]) > .02);
    const [px, py] = F.pad || [9, 9];
    if (eyes) F.eyes.forEach(([x, y, rx, ry], i) => {
      g.fillStyle = eyeColor; g.beginPath(); g.ellipse(x, y - 5, rx + px, ry + py, F.slant, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.strokeStyle = ink;
      const h = Math.max(2.5, ry * e.h * (1 - blink));
      if (e.arc > .5) { g.lineWidth = 9; g.beginPath(); g.moveTo(x - rx - 4, y + 4); g.quadraticCurveTo(x, y - 14, x + rx + 4, y + 4); g.stroke(); }
      else { g.beginPath(); g.ellipse(x, y + (ry - h) * .25, rx * e.w, h, 0, 0, Math.PI * 2); g.fill(); }
      const by = y - ry * Math.max(e.h, .62) - e.lift * .8 - 2, half = rx + 11, tilt = e.tilt * half * (i ? -1 : 1);
      g.lineWidth = 8; g.beginPath(); g.moveTo(x - half, by - tilt); g.lineTo(x + half, by + tilt); g.stroke();
    });
    if (talk > .02 || ['mw', 'mo', 'mc'].some(k => Math.abs(e[k] - N[k]) > .3)) {
      const [mx, my, mw, mh] = F.mouth, k = mw / 17;
      g.fillStyle = skin; g.beginPath(); g.ellipse(mx, my, mw + 3, mh + 2, 0, 0, Math.PI * 2); g.fill();
      const w = (talk > .02 ? Math.max(11, e.mw * .9) : e.mw * 1.1) * k, open = (talk > .02 ? Math.max(3 + 11 * talk, e.mo * (.5 + .6 * talk)) : e.mo) * k, cv = e.mc * k;
      g.strokeStyle = ink; g.lineWidth = 5.5; g.fillStyle = '#b8505c';
      g.beginPath(); g.moveTo(mx - w, my - cv * .6); g.quadraticCurveTo(mx, my + cv - open * .7, mx + w, my - cv * .6); g.quadraticCurveTo(mx, my + cv + open * 1.5, mx - w, my - cv * .6); g.closePath(); g.fill(); g.stroke();
    }
  }
  return { tex, paint };
}

/** mesh'i (x, y) noktasindan donen bir ekleme baglar */
export function joint(parent, mesh, x, y, z = 0) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  mesh.position.sub(pivot.position); pivot.add(mesh); parent.add(pivot);
  return pivot;
}
