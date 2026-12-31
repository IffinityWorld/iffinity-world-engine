// Rig'den bagimsiz yurume dongusu. Koordinat: x ileri, y yukari.
// Acilar derece; 0 = asagi dogru, pozitif = ileri (+x).
// Uzuv acilari MUTLAK; rig goreli aci istiyorsa: alt - ust.

export const DEFAULTS = {
  thigh: 100, shin: 100, upperArm: 70, foreArm: 65,
  stride: 90,      // yerdeki ayagin kat ettigi mesafe
  lift: 28,        // havadaki ayagin yuksekligi
  hipHeight: 188,  // bacak boyundan kisa olmali (diz hafif bukuk)
  bob: 5, armSwing: 22, elbowBend: 18,
  stance: 0.6,     // dongunun ayak yerde gecen orani
};

const DEG = 180 / Math.PI;
const wrap = (t) => ((t % 1) + 1) % 1;

// Ayak bilegi hedefi (kalcanin yatay konumuna gore, zemin y=0)
function footTarget(p, o) {
  if (p < o.stance) {
    // Yerde: govdeye gore sabit hizla geriye gider (kayma olmaz)
    return { x: o.stride * (0.5 - p / o.stance), y: 0, planted: true };
  }
  const u = (p - o.stance) / (1 - o.stance);
  // Havada: konum ve hizi yer fazina surekli baglanan Hermite egrisi
  const m = -o.stride * (1 - o.stance) / o.stance;
  const u2 = u * u, u3 = u2 * u;
  const x = (2*u3 - 3*u2 + 1) * (-o.stride/2) + (u3 - 2*u2 + u) * m
          + (-2*u3 + 3*u2) * (o.stride/2) + (u3 - u2) * m;
  return { x, y: o.lift * Math.sin(Math.PI * u) ** 2, planted: false };
}

// Iki kemikli ters kinematik: diz her zaman one dogru bukulur
function solveLeg(hipY, foot, o) {
  const dx = foot.x, dy = foot.y - hipY;
  const max = o.thigh + o.shin - 1e-6;
  const d = Math.min(Math.hypot(dx, dy), max);
  const base = Math.atan2(dx, -dy);
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const a = Math.acos(clamp((o.thigh**2 + d*d - o.shin**2) / (2 * o.thigh * d)));
  const upper = base + a;
  const knee = { x: o.thigh * Math.sin(upper), y: hipY - o.thigh * Math.cos(upper) };
  const lower = Math.atan2(foot.x - knee.x, knee.y - foot.y);
  return { upper: upper * DEG, lower: lower * DEG, knee, foot: { x: foot.x, y: foot.y }, planted: foot.planted };
}

function arm(p, o) {
  // Ayni taraftaki bacak ondeyken kol arkada
  const upper = -o.armSwing * Math.cos(2 * Math.PI * p);
  const bend = o.elbowBend + 10 * (1 - Math.cos(2 * Math.PI * p)) / 2 * 1.2;
  return { upper, lower: upper + bend };
}

/** phase: 0..1 dongu; yan gorunus */
export function walkSide(phase, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const p = wrap(phase), q = wrap(phase + 0.5);
  // Govde adim ortasinda en yuksek, cift destekte en alcak
  const hipY = o.hipHeight - o.bob * Math.cos(4 * Math.PI * (p - o.stance / 2));
  return {
    hipY,
    left:  { leg: solveLeg(hipY, footTarget(p, o), o), arm: arm(p, o) },
    right: { leg: solveLeg(hipY, footTarget(q, o), o), arm: arm(q, o) },
  };
}

/** On/arka gorunus: ileri-geri salinim ekranda DONDURME olarak cizilmez. */
export function walkFront(phase, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const s = walkSide(phase, o);
  const side = (limb) => ({
    footLift: limb.leg.foot.y,
    legScaleY: (s.hipY - limb.leg.foot.y) / o.hipHeight,
    armScaleY: Math.cos(limb.arm.upper / DEG),
    legAngle: 0,
    armAngle: 0,
  });
  return { hipY: s.hipY, swayX: 4 * Math.sin(2 * Math.PI * (wrap(phase) - o.stance / 2 + 0.25)),
           left: side(s.left), right: side(s.right) };
}
