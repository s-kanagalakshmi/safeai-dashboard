import fs from 'node:fs';
import path from 'node:path';

const DATA_PATH = path.join(process.cwd(), 'data', 'usage.json');
const REQUIRED_FIELDS = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function normalizeService(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : null;
}

function readAndCleanData() {
  const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  if (!Array.isArray(raw)) throw new Error('Usage data must be an array');

  const seen = new Set();
  const quality = { rawRecords: raw.length, duplicateRecords: 0, invalidRecords: 0, normalizedServices: 0, missingP95: 0, invalidCost: 0 };
  const records = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || REQUIRED_FIELDS.some((field) => !(field in item))) {
      quality.invalidRecords += 1;
      continue;
    }
    const service = normalizeService(item.service);
    const numericFields = ['requests', 'errors'];
    if (!validDate(item.date) || !service || numericFields.some((field) => !Number.isFinite(item[field]) || item[field] < 0)) {
      quality.invalidRecords += 1;
      continue;
    }
    if (service !== item.service) quality.normalizedServices += 1;
    const key = JSON.stringify({ ...item, service });
    if (seen.has(key)) {
      quality.duplicateRecords += 1;
      continue;
    }
    seen.add(key);
    const p95 = Number.isFinite(item.p95_ms) && item.p95_ms >= 0 ? item.p95_ms : null;
    const cost = Number.isFinite(item.cost_usd) && item.cost_usd >= 0 ? item.cost_usd : null;
    if (p95 === null) quality.missingP95 += 1;
    if (cost === null) quality.invalidCost += 1;
    records.push({ date: item.date, service, region: item.region, requests: item.requests, errors: item.errors, p95_ms: p95, cost_usd: cost });
  }
  return { records, quality };
}

function sum(values) { return values.reduce((total, value) => total + value, 0); }
function average(values) { return values.length ? sum(values) / values.length : null; }
function rate(errors, requests) { return requests ? (errors / requests) * 100 : null; }
function round(value, places = 2) { return value === null ? null : Number(value.toFixed(places)); }

function classifyHealth({ errorRate, avgP95Ms }) {
  if ((errorRate ?? 0) > 2 || (avgP95Ms ?? 0) > 800) return 'attention';
  if ((errorRate ?? 0) > 1) return 'watch';
  return 'healthy';
}

function aggregate(records) {
  const requests = sum(records.map((record) => record.requests));
  const errors = sum(records.map((record) => record.errors));
  const p95Values = records.map((record) => record.p95_ms).filter((value) => value !== null);
  const costValues = records.map((record) => record.cost_usd).filter((value) => value !== null);
  return {
    records: records.length, requests, errors, errorRate: round(rate(errors, requests), 2),
    avgP95Ms: round(average(p95Values), 0), costUsd: round(sum(costValues), 2),
    p95Coverage: records.length ? round((p95Values.length / records.length) * 100, 0) : 0,
  };
}

function byDate(records) {
  const dates = [...new Set(records.map((record) => record.date))].sort();
  return dates.map((date) => ({ date, ...aggregate(records.filter((record) => record.date === date)) }));
}

function serviceSummary(records) {
  return [...new Set(records.map((record) => record.service))].sort().map((service) => {
    const serviceRecords = records.filter((record) => record.service === service);
    const trend = byDate(serviceRecords);
    const midpoint = Math.ceil(trend.length / 2);
    const firstHalf = aggregate(serviceRecords.filter((record) => trend.slice(0, midpoint).some((day) => day.date === record.date)));
    const secondHalf = aggregate(serviceRecords.filter((record) => trend.slice(midpoint).some((day) => day.date === record.date)));
    const errorRateChange = secondHalf.errorRate !== null && firstHalf.errorRate !== null ? round(secondHalf.errorRate - firstHalf.errorRate, 2) : null;
    const p95Change = secondHalf.avgP95Ms !== null && firstHalf.avgP95Ms !== null ? round(secondHalf.avgP95Ms - firstHalf.avgP95Ms, 0) : null;
    const summary = aggregate(serviceRecords);
    return { service, region: serviceRecords[0]?.region ?? 'Unknown', ...summary, errorRateChange, p95Change, health: classifyHealth(summary) };
  }).sort((a, b) => (b.errorRate ?? 0) - (a.errorRate ?? 0));
}

export function getDashboardData({ selectedService = 'all', dateFrom = '', dateTo = '', search = '' } = {}) {
  const { records, quality } = readAndCleanData();
  const services = [...new Set(records.map((record) => record.service))].sort();
  const availableDates = [...new Set(records.map((record) => record.date))].sort();
  const minDate = availableDates[0] ?? '';
  const maxDate = availableDates.at(-1) ?? '';
  const effectiveDateFrom = dateFrom || minDate;
  const effectiveDateTo = dateTo || maxDate;
  if ((effectiveDateFrom && !availableDates.includes(effectiveDateFrom)) || (effectiveDateTo && !availableDates.includes(effectiveDateTo))) {
    const error = new Error('Date filters must use dates available in the dataset.');
    error.statusCode = 400;
    throw error;
  }
  if (effectiveDateFrom && effectiveDateTo && effectiveDateFrom > effectiveDateTo) {
    const error = new Error('The start date must be on or before the end date.');
    error.statusCode = 400;
    throw error;
  }
  const normalizedSearch = normalizeService(search) || '';
  const normalizedSelectedService = normalizeService(selectedService) || 'all';
  const filtered = records.filter((record) => (
    (normalizedSelectedService === 'all' || record.service === normalizedSelectedService) &&
    record.date >= effectiveDateFrom && record.date <= effectiveDateTo &&
    (!normalizedSearch || record.service.includes(normalizedSearch))
  ));
  return {
    filters: { services, availableDates, selectedService: normalizedSelectedService, dateFrom: effectiveDateFrom, dateTo: effectiveDateTo, search, minDate, maxDate },
    summary: aggregate(filtered), daily: byDate(filtered), services: serviceSummary(filtered), quality,
  };
}

export const __testing = { aggregate, classifyHealth, normalizeService, readAndCleanData };
