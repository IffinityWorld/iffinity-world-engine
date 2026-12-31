// Baslik stili: sicak isiltili iki satir + ince cizgi + aralikli alt baslik (Uykusuz basligi gibi). Fontlar acik lisansli.
export const CHANNEL_NAME = 'IFFINITY WORLD';
export const TITLE_STYLES = {
  montserrat: { file: 'montserrat-latin-900', family: 'Montserrat', weight: 900 },
  poppins: { file: 'poppins-latin-800', family: 'Poppins', weight: 800 },
  archivo: { file: 'archivo-black-latin-400', family: 'Archivo Black', weight: 400 },
  oswald: { file: 'oswald-latin-700', family: 'Oswald', weight: 700 },
};
export async function loadFonts() {
  const all = [...Object.values(TITLE_STYLES).map(s => [s.family, s.file, s.weight]), ['Fredoka', 'fredoka-latin-700', 700]];
  await Promise.all(all.map(async ([family, file, weight]) => {
    const f = new FontFace(family, `url(/engine/fonts/${file}-normal.woff2)`, { weight: String(weight) });
    document.fonts.add(await f.load());
  }));
}
/** 1920x1080 tuvale baslik. alpha: genel gorunurluk; t: isin donusu icin. */
export function drawTitle(g, key, top, main, sub, t, alpha = 1) {
  const s = TITLE_STYLES[key] || TITLE_STYLES.montserrat;
  const font = size => `${s.weight} ${size}px "${s.family}"`;
  const fit = (text, size, max) => { g.font = font(size); const w = g.measureText(text).width; if (w > max) g.font = font(size * max / w); };
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = 'rgba(18,22,44,.62)'; g.fillRect(0, 0, 1920, 1080);          // isilti gorunsun diye sahne kisilir
  g.save(); g.translate(960, 430); g.rotate(t * 0.05);
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI * 2 / 14);
    const r = g.createLinearGradient(0, 0, 900, 0); r.addColorStop(0, 'rgba(255,222,170,.16)'); r.addColorStop(1, 'rgba(255,222,170,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(0, 0); g.lineTo(900, -55); g.lineTo(900, 55); g.fill();
  }
  g.restore();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const glow = (text, y, color, shadow) => { g.fillStyle = color; g.shadowColor = shadow; for (const blur of [46, 18]) { g.shadowBlur = blur; g.fillText(text, 960, y); } g.shadowBlur = 0; g.fillText(text, 960, y); };
  fit(top, 92, 1300); glow(top, 372, '#fff3d6', 'rgba(255,205,130,.85)');
  fit(main, 172, 1560); glow(main, 548, '#ffd089', 'rgba(255,140,40,.95)');
  g.fillStyle = 'rgba(255,238,205,.85)'; g.fillRect(960 - 420, 598, 840, 4);
  g.font = font(40); g.letterSpacing = '12px'; glow(sub, 668, '#f4e6d2', 'rgba(255,200,140,.5)');
  g.restore();
}
