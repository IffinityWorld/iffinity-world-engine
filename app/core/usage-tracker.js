import { randomUUID } from 'node:crypto';

export function startUsageRecord(job, operation, provider, model) {
  const record = {
    id: randomUUID(),
    operation,
    provider,
    model: model || null,
    status: 'running',
    startedAt: new Date().toISOString(),
    completedAt: null,
    usage: null,
    estimatedCost: null,
    actualCost: null,
    balanceBefore: null,
    balanceAfter: null,
    creditsConsumed: null,
    reporting: {
      usageAvailable: false,
      costAvailable: false,
      balanceAvailable: false,
      note: 'Sağlayıcıdan doğrulanmış veri alınmadı.'
    }
  };

  job.usageRecords ??= [];
  job.usageRecords.push(record);
  return record;
}

export function finishUsageRecord(record, result = {}) {
  record.status = 'completed';
  record.completedAt = new Date().toISOString();

  if (result.usage != null) {
    record.usage = result.usage;
    record.reporting.usageAvailable = true;
  }

  if (result.actualCost != null) {
    record.actualCost = result.actualCost;
    record.reporting.costAvailable = true;
  }

  if (result.balanceBefore != null && result.balanceAfter != null) {
    record.balanceBefore = result.balanceBefore;
    record.balanceAfter = result.balanceAfter;
    record.creditsConsumed = result.balanceBefore - result.balanceAfter;
    record.reporting.balanceAvailable = true;
  }

  if (result.note) record.reporting.note = result.note;
  return record;
}

export function failUsageRecord(record, error) {
  record.status = 'failed';
  record.completedAt = new Date().toISOString();

  if (error?.usage != null) {
    record.usage = error.usage;
    record.reporting.usageAvailable = true;
  }

  record.reporting.note = error?.message || 'İşlem başarısız oldu.';
  if (record.reporting.usageAvailable) {
    record.reporting.note += ' API kullanım bilgisi hata oluşmadan önce alınmıştı.';
  }

  return record;
}
