'use client';

import { useEffect, useRef, useState } from 'react';

const number = new Intl.NumberFormat('en-IN');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
const formatNumber = (value) => value === null ? '-' : number.format(value);
const formatPercent = (value) => value === null ? '-' : `${value.toFixed(2)}%`;
const formatMoney = (value) => value === null ? '-' : money.format(value);
const parseDate = (value) => new Date(`${value}T00:00:00Z`);
const formatDate = (value) => dateFormatter.format(parseDate(value));
const dateDuration = (from, to) => from && to ? Math.round((parseDate(to) - parseDate(from)) / 86400000) + 1 : 0;

function TrendChart({ data }) {
  if (!data.length) return <div className="empty">No trend data matches these filters.</div>;
  const width = Math.max(data.length * 28, 520);
  const max = Math.max(...data.map((item) => item.errorRate || 0), 0.01);
  return <div className="trend-chart" aria-label="Daily error rate trend">
    <div className="chart-y"><span>{max.toFixed(1)}%</span><span>{(max / 2).toFixed(1)}%</span><span>0%</span></div>
    <div className="chart-area"><div className="grid-line top" /><div className="grid-line middle" /><div className="grid-line bottom" />
      <svg viewBox={`0 0 ${width} 180`} preserveAspectRatio="none" role="img"><polyline fill="none" stroke="#f9735b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={data.map((item, index) => `${index * (width - 16) / Math.max(data.length - 1, 1) + 8},${172 - ((item.errorRate || 0) / max) * 150}`).join(' ')} /></svg>
      <div className="chart-labels"><span>{data[0].date.slice(5)}</span><span>{data[Math.floor(data.length / 2)].date.slice(5)}</span><span>{data[data.length - 1].date.slice(5)}</span></div>
    </div>
  </div>;
}

function KpiCard({ label, value, note, tone = '' }) { return <article className={`kpi-card ${tone}`}><p>{label}</p><strong>{value}</strong><span>{note}</span></article>; }

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [service, setService] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const rangeInitialized = useRef(false);

  useEffect(() => {
    let active = true;
    setData(null); setError('');
    const query = new URLSearchParams({ service, search, dateFrom, dateTo });
    fetch(`/api/dashboard?${query}`).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The dashboard data could not be loaded.');
      return result;
    }).then((result) => active && setData(result)).catch((reason) => active && setError(reason.message)).finally(() => { active = false; });
    return () => { active = false; };
  }, [service, search, dateFrom, dateTo]);

  useEffect(() => {
    if (data && !rangeInitialized.current) {
      rangeInitialized.current = true;
      setDateFrom(data.filters.minDate);
      setDateTo(data.filters.maxDate);
    }
  }, [data]);

  const resetFilters = () => {
    if (!data) return;
    rangeInitialized.current = true;
    setService('all'); setSearch(''); setDateFrom(data.filters.minDate); setDateTo(data.filters.maxDate); setDateError('');
  };
  const changeDate = (setter, value) => {
    if (value && !data.filters.availableDates.includes(value)) {
      setDateError('Choose a date available in the dataset.');
      return;
    }
    setDateError(''); setter(value);
  };
  const activeFrom = data?.filters.dateFrom || dateFrom;
  const activeTo = data?.filters.dateTo || dateTo;
  const periodDays = dateDuration(activeFrom, activeTo);

  return <main className="shell">
    <header className="topbar"><div className="brand-mark">S</div><div><p className="eyebrow">SAFEAI / OPERATIONS</p><h1>Morning service review</h1></div><div className="period">{periodDays || 0}-day view <span>{activeFrom && activeTo ? `${formatDate(activeFrom)} - ${formatDate(activeTo)}` : 'Loading date range...'}</span></div></header>
    <section className="intro"><div><p className="eyebrow accent">DAILY OPERATIONS BRIEF</p><h2>Know what needs attention before standup.</h2><p className="lede">A focused view of reliability, latency, and volume across the service fleet.</p></div><div className="filters" aria-label="Dashboard filters"><label>Service <select value={service} onChange={(event) => setService(event.target.value)}><option value="all">All services</option>{data?.filters.services.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>Search <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a service" /></label><label>From <input type="date" value={dateFrom} min={data?.filters.minDate} max={dateTo || data?.filters.maxDate} onChange={(event) => changeDate(setDateFrom, event.target.value)} /></label><label>To <input type="date" value={dateTo} min={dateFrom || data?.filters.minDate} max={data?.filters.maxDate} onChange={(event) => changeDate(setDateTo, event.target.value)} /></label><button className="reset-button" type="button" onClick={resetFilters}>Reset filters</button></div></section>
    {dateError && <div className="filter-error" role="alert">{dateError}</div>}
    {error && <div className="state error-state" role="alert"><strong>Could not load the dashboard</strong><span>{error}</span><button onClick={() => setDateFrom((current) => current)}>Retry</button></div>}
    {!error && !data && <div className="state"><span className="spinner" />Loading usage data...</div>}
    {data && <>
      <section className="kpi-grid"><KpiCard label="Error rate" value={formatPercent(data.summary.errorRate)} note="Weighted across valid requests" tone={data.summary.errorRate > 1 ? 'warning' : ''} /><KpiCard label="Average daily p95 latency" value={data.summary.avgP95Ms === null ? '-' : `${formatNumber(data.summary.avgP95Ms)} ms`} note={`${data.summary.p95Coverage}% of records have latency`} tone={data.summary.avgP95Ms > 500 ? 'warning' : ''} /><KpiCard label="Requests processed" value={formatNumber(data.summary.requests)} note={`${data.summary.records} valid service-days`} /></section>
      <section className="content-grid"><article className="panel trend-panel"><div className="panel-heading"><div><p className="eyebrow">RELIABILITY TREND</p><h3>Daily error rate</h3></div><span className="legend"><i /> error rate</span></div><TrendChart data={data.daily} /></article><article className="panel insight-panel"><div className="panel-heading"><div><p className="eyebrow">OPERATOR SIGNAL</p><h3>Where to look first</h3></div></div>{data.services.length ? data.services.slice(0, 3).map((item) => <div className="insight" key={item.service}><span className={`status-dot ${item.health}`} /><div><strong>{item.service}</strong><p>{item.errorRateChange > 0 ? `Error rate up ${item.errorRateChange.toFixed(2)} pts in the second half.` : item.health === 'attention' ? `Attention: ${item.avgP95Ms > 800 ? `p95 is ${formatNumber(item.avgP95Ms)} ms.` : `error rate is ${formatPercent(item.errorRate)}.`}` : `Current error rate ${formatPercent(item.errorRate)}.`}</p></div></div>) : <div className="empty">No services match these filters.</div>}</article></section>
      <section className="panel table-panel"><div className="panel-heading"><div><p className="eyebrow">SERVICE HEALTH</p><h3>Performance by service</h3></div><span className="muted">{data.services.length} services</span></div><div className="table-wrap">{data.services.length ? <table><thead><tr><th>Service</th><th>Requests</th><th>Error rate</th><th>Avg daily p95</th><th>Cost</th><th>Signal</th></tr></thead><tbody>{data.services.map((item) => <tr key={item.service}><td><strong>{item.service}</strong><small>{item.region}</small></td><td>{formatNumber(item.requests)}</td><td className={item.errorRate > 1 ? 'text-warning' : ''}>{formatPercent(item.errorRate)}</td><td>{item.avgP95Ms === null ? '-' : `${formatNumber(item.avgP95Ms)} ms`}</td><td>{formatMoney(item.costUsd)}</td><td><span className={`pill ${item.health}`}>{item.health === 'attention' ? 'Attention' : item.health === 'watch' ? 'Watch' : 'Healthy'}</span></td></tr>)}</tbody></table> : <div className="empty">No service data matches these filters.</div>}</div></section>
      <p className="footnote">Metrics use cleaned records only. Missing latency is excluded from latency averages; invalid cost is excluded from cost totals.</p>
    </>}
  </main>;
}
