# SafeAI Operations Dashboard

## Overview

This Next.js dashboard gives an operations lead a fast review of usage across eight services. It combines reliability, latency, request volume, service health, a daily trend, and operator signals instead of exposing raw records alone. The default range is derived from the available dataset dates; the UI also supports inclusive date filtering, service selection, service search, and resetting all filters.

## Setup and execution

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Verification commands are `npm test`, `npm run lint`, and `npm run build`; `npm start` serves the production build.

## Architecture

- `data/usage.json` is the preserved application copy of the supplied JSON. The original source file remains untouched.
- `lib/metrics.js` loads, cleans, filters, and aggregates records. It is the business-logic boundary and contains no UI concerns.
- `app/api/dashboard/route.js` exposes the JSON API and translates query parameters into the metrics layer.
- `app/page.js` fetches API data and renders KPIs, filters, SVG trend chart, insights, and the service table.
- `app/globals.css` contains the responsive layout and visual styles.
- `tests/metrics.test.js` covers data cleaning, weighted metrics, and health thresholds.

## API

`GET /api/dashboard` returns all cleaned records aggregated together.

Supported query parameters:

- `service=search` selects one normalized service; omit it or use `all` for all services.
- `search=pay` matches services by case-insensitive substring.
- `dateFrom=2026-10-05` and `dateTo=2026-10-20` apply inclusive ISO date bounds.

The API defaults omitted dates to the dataset's actual minimum and maximum dates and rejects unavailable or reversed dates. The response includes `filters.availableDates`, `filters.minDate`, and `filters.maxDate` for clients that need to constrain date controls.

The response contains `summary`, `daily`, `services`, `filters`, and `quality`. All response sections use the same filters, so KPI cards, chart, insights, and table stay consistent.

## KPI formulas and health rules

- **Error rate:** `sum(errors) / sum(requests) * 100`, weighted across requests rather than averaging daily percentages.
- **Average daily p95 latency:** arithmetic mean of available daily `p95_ms` values. Missing latency is excluded and the response reports coverage.
- **Requests processed:** sum of valid request counts.
- **Cost:** sum of valid non-negative costs; invalid costs are excluded.

Health classification is centralized in `lib/metrics.js`: Attention is above 2% error rate or above 800ms p95; Watch is above 1% error rate; otherwise Healthy. Insights use this same classification and also report when the second-half error rate worsened.

## Data quality and cleaning decisions

The original dataset contains 241 records. One exact duplicate for `payments-api` on 2026-10-12 is removed, leaving 240 cleaned records. Service values are trimmed and lower-cased, normalizing `Payments-API` to `payments-api`. Two records have missing `p95_ms`; those records remain in request and error totals but are excluded from latency averages. One record has negative `cost_usd`; it remains in service-day counts but is excluded from cost totals. Structural records with invalid dates, missing required fields, or negative request/error counts are rejected and counted in `quality.invalidRecords`.

No missing value is silently replaced with zero. The observed irregular service-day shape is retained rather than inventing data; record counts make that visible.

## Assumptions and limitations

The supplied file represents the intended 30-day window. Daily `p95_ms` values are already percentiles, so the dashboard averages reported daily p95s rather than reconstructing a percentile from raw requests. The health thresholds are simple take-home heuristics and should become service-specific SLOs in production. The JSON file is read on each API request; a production system would likely cache or move this data behind a service. Date filtering is inclusive, limited to dates present in the cleaned dataset, and the header dynamically shows the selected period and duration.

## Testing and future improvements

Run `npm test` for the Node test suite. Future improvements could include server-side caching, service-specific SLO configuration, authenticated access, and a persisted data source. No database, authentication, Tailwind CSS, or unnecessary chart dependency is used.
