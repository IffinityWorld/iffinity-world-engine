import assert from 'node:assert/strict';
import {
  startUsageRecord,
  finishUsageRecord,
  failUsageRecord
} from '../core/usage-tracker.js';

const job = {};

// 1. Başarılı işlem ve token kaydı
const success = startUsageRecord(job, 'story-generation', 'OpenAI', 'test-model');
finishUsageRecord(success, {
  usage: { inputTokens: 100, outputTokens: 200, totalTokens: 300 }
});

assert.equal(success.status, 'completed');
assert.equal(success.usage.totalTokens, 300);
assert.equal(success.reporting.usageAvailable, true);
console.log('SUCCESS TOKEN TRACKING: PASSED');

// 2. Başarısız işlemde token kaydı
const failed = startUsageRecord(job, 'story-generation', 'Gemini', 'test-model');
const error = new Error('Hikâye doğrulaması başarısız.');
error.usage = { inputTokens: 50, outputTokens: 80, totalTokens: 130 };
failUsageRecord(failed, error);

assert.equal(failed.status, 'failed');
assert.equal(failed.usage.totalTokens, 130);
assert.equal(failed.reporting.usageAvailable, true);
console.log('FAILED TOKEN TRACKING: PASSED');

// 3. Gerçek maliyet ve bakiye farkı
const balance = startUsageRecord(job, 'image-generation', 'Provider', 'model');
finishUsageRecord(balance, {
  actualCost: 0.25,
  balanceBefore: 10,
  balanceAfter: 9.75
});

assert.equal(balance.actualCost, 0.25);
assert.equal(balance.creditsConsumed, 0.25);
assert.equal(balance.reporting.costAvailable, true);
assert.equal(balance.reporting.balanceAvailable, true);
console.log('COST AND BALANCE TRACKING: PASSED');

// 4. Sağlayıcı bilgi vermediğinde tahmin üretme
const unknown = startUsageRecord(job, 'voice-generation', 'Provider', 'model');
finishUsageRecord(unknown, {});

assert.equal(unknown.usage, null);
assert.equal(unknown.actualCost, null);
assert.equal(unknown.balanceBefore, null);
assert.equal(unknown.creditsConsumed, null);
assert.equal(unknown.reporting.usageAvailable, false);
console.log('UNKNOWN DATA HANDLING: PASSED');

// 5. Proje içinde bütün kayıtların tutulması
assert.equal(job.usageRecords.length, 4);
console.log('PROJECT USAGE RECORDS: PASSED');

console.log('USAGE TRACKER TESTS: ALL PASSED');
