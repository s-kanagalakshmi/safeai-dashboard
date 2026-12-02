import test from 'node:test';
import assert from 'node:assert/strict';
import { __testing, getDashboardData } from '../lib/metrics.js';

test('normalizes service names', () => {
  assert.equal(__testing.normalizeService(' Payments-API '), 'payments-api');
});

test('classifies service health using the same thresholds as the dashboard', () => {
  assert.equal(__testing.classifyHealth({ errorRate: 2.01, avgP95Ms: 10 }), 'attention');
  assert.equal(__testing.classifyHealth({ errorRate: 1.01, avgP95Ms: 10 }), 'watch');
  assert.equal(__testing.classifyHealth({ errorRate: 0.5, avgP95Ms: 801 }), 'attention');
  assert.equal(__testing.classifyHealth({ errorRate: 0.5, avgP95Ms: 100 }), 'healthy');
});

test('calculates weighted error rate and ignores missing p95', () => {
  const result = __testing.aggregate([
    { requests: 100, errors: 10, p95_ms: null, cost_usd: 5 },
    { requests: 900, errors: 9, p95_ms: 100, cost_usd: null },
  ]);
  assert.equal(result.errorRate, 1.9);
  assert.equal(result.avgP95Ms, 100);
  assert.equal(result.p95Coverage, 50);
  assert.equal(result.costUsd, 5);
});

test('removes exact duplicates and reports imperfect values', () => {
  const { records, quality } = __testing.readAndCleanData();
  assert.equal(records.length, 240);
  assert.equal(quality.duplicateRecords, 1);
  assert.equal(quality.normalizedServices, 1);
  assert.equal(quality.missingP95, 2);
  assert.equal(quality.invalidCost, 1);
});

test('applies inclusive date and service search filters to all aggregates', () => {
  const result = getDashboardData({ search: 'PAY', dateFrom: '2026-10-12', dateTo: '2026-10-20' });
  assert.deepEqual(result.services.map((item) => item.service), ['payments-api']);
  assert.equal(result.summary.records, 10);
  assert.equal(result.daily.length, 9);
});

test('uses dataset date bounds by default and rejects unavailable or reversed dates', () => {
  const defaults = getDashboardData();
  assert.equal(defaults.filters.dateFrom, '2026-10-01');
  assert.equal(defaults.filters.dateTo, '2026-10-30');
  assert.throws(() => getDashboardData({ dateFrom: '2026-09-30' }), /available in the dataset/);
  assert.throws(() => getDashboardData({ dateFrom: '2026-10-20', dateTo: '2026-10-10' }), /start date/);
});
