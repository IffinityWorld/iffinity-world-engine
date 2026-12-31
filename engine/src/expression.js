// Yuz ifadeleri: sayisal degerler; ifadeler arasi yumusak gecis ve dogal goz kirpma.
// w/h: goz genislik-yukseklik carpani, lift: kasin gozden uzakligi, tilt: kas egimi (+ = one dogru inik),
// brow: kas gorunurlugu, mw: agiz yari genisligi, mo: aciklik, mc: kivrim (+ gulumseme), arc: kapali gulen goz
export const EXPRESSIONS = {
  terrified: { w: 1.3, h: 1.22, lift: 15, tilt: -.28, brow: 1, mw: 18, mo: 22, mc: -5, arc: 0 },
  shocked: { w: 1.35, h: 1.28, lift: 17, tilt: -.05, brow: 1, mw: 10, mo: 16, mc: 0, arc: 0 },
  proud: { w: 1.05, h: .78, lift: 1, tilt: .24, brow: 1, mw: 20, mo: 9, mc: 12, arc: 0 },
  neutral:    { w: 1,    h: 1,    lift: 0,  tilt: 0,     brow: 0, mw: 10, mo: 6,  mc: 0,  arc: 0 },
  surprised:  { w: 1.1,  h: 1.14, lift: 9,  tilt: -0.04, brow: 1, mw: 8,  mo: 11, mc: 0,  arc: 0 },
  determined: { w: 1,    h: 0.84, lift: -1, tilt: 0.2,   brow: 1, mw: 11, mo: 0,  mc: -1, arc: 0 },
  strain:     { w: 1.06, h: 0.42, lift: -1, tilt: 0.26,  brow: 1, mw: 13, mo: 5,  mc: -3, arc: 0 },
  worried:    { w: 1,    h: 0.92, lift: 4,  tilt: -0.22, brow: 1, mw: 10, mo: 2,  mc: -4, arc: 0 },
  happy:      { w: 1,    h: 0.9,  lift: 4,  tilt: -0.05, brow: 1, mw: 13, mo: 6,  mc: 6,  arc: 1 },
};
const smooth = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);

/** list: [[baslangic_sn, ifade], ...] ; yeni ifadeye 0.28 sn'de gecilir. */
export function expressionAt(list, t) {
  let prev = 'neutral', cur = 'neutral', since = -9;
  for (const [from, name] of list) if (t >= from) { prev = cur; cur = name; since = from; }
  const k = smooth((t - since) / 0.28), a = EXPRESSIONS[prev], b = EXPRESSIONS[cur];
  return Object.fromEntries(Object.keys(a).map(key => [key, a[key] + (b[key] - a[key]) * k]));
}
/** 0 = goz acik, 1 = kapali. Zamana bagli (kare kare ayni sonucu verir), seed ile kisiler ayrisir. */
export function blinkAt(t, seed = 0) {
  const period = 3.1 + (seed % 5) * 0.37, x = (t + seed * 1.13) % period;
  return x < 0.16 ? Math.sin(Math.PI * x / 0.16) : 0;
}
