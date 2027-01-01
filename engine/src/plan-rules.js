// plan-rules.js : her videonun uymasi gereken kurallar. Plan bunlara uymazsa render baslamaz. (CEKIM_PLANI.md)
export const INSERTS = ['wheel', 'bumper', 'shoes', 'palm', 'cup', 'handle', 'ruler'];
export const HOOK = ['power', 'witness', 'number', 'title'];
const words = s => s.trim().split(/\s+/).length;

export function validatePlan(plan) {
  const err = [], B = plan.beats || [];
  if (!B.length) return ['plan bos'];
  const ids = new Set();
  for (const b of B) {
    const at = `${b.id}:`;
    if (!b.id || ids.has(b.id)) err.push(`${at} id eksik ya da tekrar`); ids.add(b.id);
    if (!b.shot || !(b.shot.insert || b.shot.cam)) err.push(`${at} cekim plani yok`);
    if (b.shot?.insert && !INSERTS.includes(b.shot.insert)) err.push(`${at} bilinmeyen yakin plan: ${b.shot.insert}`);
    if (!b.event) err.push(`${at} bu planda ne oluyor? (event)`);
    if (b.text) {
      if (!b.who) err.push(`${at} konusan belli degil`);
      for (const s of b.text.split(/(?<=[.!?])\s+/)) if (words(s) > 9) err.push(`${at} cumle 9 kelimeyi geciyor: "${s}"`);
      if (b.who === 'narrator' && /\balex\b/i.test(b.text)) err.push(`${at} anlatici "you" diye hitap eder`);
    } else if (!(b.pause > 0)) err.push(`${at} sozsuz planda pause gerekli`);
  }
  // acilis sirasi: guc is basinda -> sasiran tanik -> sayi karsilastirmasi -> baslik sorusu
  const order = B.filter(b => b.hook).map(b => b.hook).filter((h, i, a) => a.indexOf(h) === i);
  if (order.join() !== HOOK.join()) err.push(`acilis sirasi ${HOOK.join(' > ')} olmali, simdi: ${order.join(' > ') || 'yok'}`);
  const talk = B.filter(b => b.text), dialog = talk.filter(b => b.who !== 'narrator').length, silent = B.length - talk.length;
  if (dialog < talk.length * .15) err.push(`diyalog az (${dialog}/${talk.length}); en az %15`);
  if (silent < B.length * .1) err.push(`sozsuz an az (${silent}/${B.length}); en az %10`);
  return err;
}
