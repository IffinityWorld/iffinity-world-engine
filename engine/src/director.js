// director.js : cekim listesinden surekli (takilmayan) kamera. Her cekim bir oncekinin uzerine yumusakca karisir;
// gecisler ust uste binse de sicrama olmaz.
// Cekim: { t, x, y, d, yaw (derece), h (kamera yuksekligi farki), ease (sn) }  — x sayi ya da (t) => sayi olabilir.
const smooth = u => { const k = Math.min(1, Math.max(0, u)); return k * k * k * (k * (k * 6 - 15) + 10); };

function target(s, t) {
  const hold = Math.max(0, t - (s.t - (s.ease || 0) / 2));       // gecis baslarken suzulme de baslar
  const drift = 1 - Math.exp(-hold / 4);
  return { x: typeof s.x === 'function' ? s.x(t) : s.x, y: s.y, d: s.d * (1 - .015 * drift), yaw: (s.yaw || 0) - Math.sign(s.yaw || 1) * 3 * drift, h: s.h || 0 };
}
export function cameraState(shots, t) {
  const out = target(shots[0], t);
  for (let i = 1; i < shots.length; i++) {
    const s = shots[i], e = s.ease || 0, w = e ? smooth((t - (s.t - e / 2)) / e) : +(t >= s.t);
    if (w <= 0) continue;
    const b = target(s, t);
    for (const k in out) out[k] += (b[k] - out[k]) * w;
  }
  return out;
}
