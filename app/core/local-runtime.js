export const DEFAULT_LOCAL_MODEL = 'llama3.2:3b';

export function isLocalModelInstalled(models, wanted = DEFAULT_LOCAL_MODEL) {
  return Array.isArray(models) && models.some(model => model?.name === wanted && !String(model.name).endsWith(':cloud'));
}

export function validateArchiveListing(listing) {
  const members = String(listing || '').split(/\r?\n/).filter(Boolean);
  if (!members.length || members.some(member =>
    member.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(member) || member.split(/[\\/]/).includes('..')
  )) {
    throw new Error('Arşivde güvenli olmayan veya boş dosya yolu algılandı.');
  }
  return members;
}

export function parsePullRecord(record) {
  const item = JSON.parse(record);
  if (item.error) throw new Error(String(item.error));
  const progress = Number.isFinite(item.completed) && Number.isFinite(item.total) && item.total > 0
    ? Math.max(0, Math.min(100, Math.round(item.completed / item.total * 100)))
    : null;
  return { status: String(item.status || ''), progress, complete: item.status === 'success' };
}
