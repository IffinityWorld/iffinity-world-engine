// Senaryo -> YouTube basligi, aciklamasi, hashtag listesi, etiketler ve altyazi (SRT).
// Aciklama duzeni: 2 anahtar kelime satiri, ozet, zaman damgali bolumler, baglam icinde baglanti(lar),
// kanal tanitimi, en sonda hashtagler. Ilk videoda baska videoya yonlendirme yoktur (nextVideo bos).
export const stamp = s => { const t = Math.floor(s), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(t % 60).padStart(2, '0')}`; };
const link = url => /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(url || '');

export function buildPackage(script, meta) {
  const warnings = [];
  const chapters = script.chapters.map((c, i) => `${stamp(i ? c.start : 0)} ${meta.captions?.[i] || c.title}`);
  if (script.chapters.length < 3) warnings.push('YouTube bölümleri için en az 3 zaman damgası gerekir.');
  const parts = [meta.keywordLines.join('\n'), meta.summary, '⏱️ Chapters\n' + chapters.join('\n')];
  if (meta.nextVideo?.url) {
    if (link(meta.nextVideo.url)) parts.push(meta.nextVideo.sentence.replace('{link}', meta.nextVideo.url));
    else warnings.push('Diğer video bağlantısı geçerli bir YouTube adresi değil; eklenmedi.');
  } else if (!meta.firstVideo) warnings.push('Yönlendirilecek diğer videonun bağlantısı girilmemiş.');
  if (link(meta.playlist?.url)) parts.push(meta.playlist.sentence.replace('{link}', meta.playlist.url));
  else warnings.push('Oynatma listesi bağlantısı girilmemiş: YouTube Studio\'da listeyi oluşturup buraya yapıştırın.');
  parts.push(meta.channelBlurb, meta.hashtags.join(' '));
  const description = parts.join('\n\n');
  if (description.length > 5000) warnings.push(`Açıklama ${description.length} karakter; YouTube sınırı 5000.`);
  if (meta.title.length > 100) warnings.push('Başlık 100 karakteri aşıyor.');
  return { title: meta.title, description, hashtags: meta.hashtags, tags: meta.tags, chapters, warnings };
}

// timeline (gercek ses sureleri) varsa ondan, yoksa senaryo tahmininden altyazi
export function buildSrt(script, timeline) {
  const lines = timeline?.lines || script.chapters.flatMap(c => c.beats).filter(b => b.text).map(b => ({ text: b.text, start: b.start + .1, end: b.start + b.dur - .2 }));
  const t = s => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  return lines.map((l, i) => `${i + 1}\n${t(l.start)} --> ${t(l.end)}\n${l.text}\n`).join('\n');
}
