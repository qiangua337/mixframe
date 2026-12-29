import { analyze, blend, crossing } from './math.mjs';

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value).replace(/[&<>"']/g, char => escapes[char]);
const label = (value, fallback) => escape(String(value ?? '').trim() || fallback);
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const count = value => number.format(value);

function percent(value) {
  if (value == null) return '—';
  if (value > 0 && value < 0.0001) return '&lt;0.01%';
  if (value < 1 && value > 0.9999) return '&gt;99.99%';
  return number.format(value * 100) + '%';
}

function points(value) {
  if (value == null) return '—';
  if (!value) return '0 pp';
  const magnitude = Math.abs(value * 100);
  const amount = magnitude < .01 ? magnitude.toPrecision(2) : number.format(magnitude);
  return (value > 0 ? '+' : '−') + amount + ' pp';
}

function finding(report) {
  if (!report.comparable) {
    return '<b>Incomplete comparison</b> At least one group has no observations in one period. A dash marks an unavailable value. The fixed rate, breakdown and reversal check require observations in both periods for every group.';
  }
  const up = report.delta > 0;
  const direction = !report.delta ? 'held steady' : up ? 'rose' : 'fell';
  let result;
  if (report.reversal) {
    result = `<b>Simpson’s paradox</b> The overall rate ${direction} while the rate in every group ${up ? 'fell' : 'rose'}.`;
  } else {
    const changes = report.rows.map(row => row.delta);
    const increases = changes.filter(d => d > 0).length;
    const decreases = changes.filter(d => d < 0).length;
    const flat = changes.length - increases - decreases;
    const breakdown = [
      increases && `rose in ${increases}`,
      decreases && `fell in ${decreases}`,
      flat && `held steady in ${flat}`
    ].filter(Boolean).join(', ');
    result = `<b>No strict reversal</b> The overall rate ${direction}.`;
    if (changes.length > 1) result += ` Across ${changes.length} groups, rates ${breakdown}.`;
  }
  return result + ` At the original group shares, the later rate would be <strong>${percent(report.fixed)}</strong>.`;
}

// Keep labels outside the plot so the same 0–100% scale fits narrow screens and paper.
function comparison({ p, q, fixed }) {
  const series = [
    ['Earlier', p, '#14233b'],
    ['Later', q, '#3051df'],
    ['Later at original shares', fixed, '#df6818']
  ];
  const bars = series.map(([, rate, color], i) => {
    const y = 40 * i + 12;
    return rate == null
      ? `<path d="M0 ${y + 8}H400" stroke="#8791a0" stroke-dasharray="4 5"/>`
      : `<rect y="${y}" width="400" height="16" fill="#e6e9ed"/>
         <rect y="${y}" width="${rate * 400}" height="16" fill="${color}"/>`;
  }).join('');
  const description = series.map(([name, rate]) => name + ' ' + (rate == null ? 'unavailable' : percent(rate))).join(', ');
  return `<figure role="img" aria-label="${description}">
    <div>${series.map(([name]) => `<span>${name}</span>`).join('')}</div>
    <svg viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
      ${bars}
      <path d="M100 4v112 M200 4v112 M300 4v112" stroke="#f8f8f4" stroke-width="2"/>
      ${p == null ? '' : `<path d="M${400 * p} 2v116" stroke="#14233b" stroke-dasharray="3 3" stroke-width="1.5"/>`}
    </svg>
    <div class="values">${series.map(([, rate]) => `<span>${percent(rate)}</span>`).join('')}</div>
    <div class="axis"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
  </figure>`;
}

function scenario(report, t) {
  const choice = blend(report, t);
  if (!choice) return '';
  const equal = crossing(report);
  return `<aside><b>Selected mix</b> At <strong>${percent(t)}</strong> of the shift from earlier to later group shares, the later group rates give an overall rate of <strong>${percent(choice.rate)}</strong> (${points(choice.delta)} vs. earlier).${
    equal == null ? '' : ` The rate matches the earlier overall rate at ${percent(equal)} of that shift.`
  }</aside>`;
}

function sourceRow(row, total = false) {
  return `<tr><th scope="row">${total ? 'Overall' : `<bdi>${escape(row.name)}</bdi>`}</th>
    <td>${count(row.a)} / ${count(row.n)}</td><td>${percent(total ? (row.n ? 1 : null) : row.wa)}</td><td>${percent(row.p)}</td>
    <td>${count(row.b)} / ${count(row.m)}</td><td>${percent(total ? (row.m ? 1 : null) : row.wb)}</td><td>${percent(row.q)}</td>
    <td>${points(row.delta)}</td></tr>`;
}

const style = `
*{box-sizing:border-box}
body{margin:0;background:#e9ebe9;color:#14233b;font:15px/1.45 Arial,Helvetica,sans-serif;font-variant-numeric:tabular-nums}
main{background:#f8f8f4;max-width:900px;margin:28px auto;padding:38px min(5vw,56px) 32px;overflow-wrap:anywhere}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:10px}
header{border-bottom:2px solid;padding-bottom:14px}
.brand{font-size:22px;letter-spacing:-1px;font-weight:800;display:flex;align-items:center}
.brand:before{content:"";width:6px;height:19px;transform:skewX(-22deg);background:#3051df;box-shadow:8px 0 #3051df,16px 0 #df6818;margin:0 26px 0 4px}
.tag,h2,dt{font:bold 11px/1.35 "Courier New",monospace;letter-spacing:.09em;text-transform:uppercase}
.tag{color:#3051df;text-align:right}
h1{font:normal 42px/1.1 Georgia,serif;letter-spacing:-.035em;margin:19px 0 5px}
.meta,.notes,footer,.axis{color:#4b5b70}
.meta{margin:0;font-size:14px}
.summary{margin:17px 0 0;font-size:18px}
.summary b,aside b{display:inline-block;margin-right:8px;color:#2444cd}
figure{display:grid;grid-template-columns:22% minmax(0,1fr) auto;column-gap:12px;margin:17px 0}
figure>div:not(.axis){display:grid;grid-template-rows:repeat(3,40px);align-items:center;font-weight:bold;line-height:1.1}
svg{width:100%;height:120px}
.axis{grid-column:2;position:relative;height:14px;font-size:11px}
.axis span{position:absolute;left:0;transform:translateX(-50%)}
.axis span:nth-child(2){left:25%}.axis span:nth-child(3){left:50%}.axis span:nth-child(4){left:75%}.axis span:last-child{left:100%}
.values{text-align:right;font-size:21px;letter-spacing:-.025em}
.values span:nth-child(2){color:#3051df}
.values span:last-child{color:#ac480b}
dl{display:grid;grid-template-columns:repeat(3,1fr);margin:0;padding:14px 0;border-block:1px solid #abb2be}
dl div+div{padding-left:14%;border-left:1px solid #cdd2da}
dt{color:#4b5b70}
dd{font-size:clamp(20px,4vw,31px);font-weight:bold;letter-spacing:-.04em;line-height:1.15;margin:5px 0 0}
dl div:first-child dd{color:#3051df}
aside{background:#dff1eb;padding:12px 16px;margin:15px 0 0;font-size:14px;border-left:3px solid #3051df}
h2{margin:21px 0 8px}
.table{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px;text-align:right}
th,td{padding:7px 5px;border-bottom:1px solid #cdd2da}
td{white-space:nowrap}
th:first-child{text-align:left;padding-left:0}
tbody th{min-width:75px;max-width:175px}
thead{font-size:12px;color:#4b5b70}
thead th[colspan]{text-align:center;background:#e7ebef;color:#14233b}
thead th[colspan]+th{background:#e0e5ff}
tfoot{font-weight:bold}
.notes{font-size:13px;margin:8px 0}
.notes p{margin:5px 0}
footer{margin-top:14px;border-top:1px solid #abb2be;padding-top:9px;font-size:12px}
@media screen and (max-width:670px){
main{margin:0;padding-block:22px}h1{font-size:34px}.summary{font-size:16px}
figure{grid-template-columns:27% minmax(0,1fr) auto;column-gap:10px;font-size:12px}
.values{font-size:16px}.axis{font-size:9px}
dl div+div{padding-left:8%}dt{min-height:28px;font-size:10px}dd{font-size:18px}
}
@page{size:A4;margin:14mm}
@media print{
body,main{background:white;font-size:10pt;margin:0;padding:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}
header{padding-bottom:8px}h1{font-size:27pt;margin-top:12px}.summary{font-size:12pt;margin-top:9px}
figure{margin:10px 0}dl{padding:9px 0}dd{font-size:18pt}
aside{margin-top:10px;padding:8px 12px;font-size:10pt}
h2{margin:13px 0 5px;break-after:avoid}.table{overflow:visible}
table,.notes{font-size:9pt}thead,footer{font-size:8pt}th,td{padding:5px 3px}td{white-space:normal}
tfoot{display:table-row-group}figure,dl,aside,tr,.notes,footer{break-inside:avoid}
}`;

/** Generate a self-contained, script-free snapshot. Include only the displayed fields. */
export function buildBrief(dataset, t = 0) {
  const report = analyze(dataset.rows);
  const title = label(dataset.title, 'Group rate review');
  const before = label(dataset.before, 'Earlier');
  const after = label(dataset.after, 'Later');
  const metric = label(dataset.metric, 'Success rate');
  const unit = label(dataset.unit, 'observations');
  const story = label(dataset.story, '');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Mixframe</title><style>${style}</style></head>
<body><main>
<header><div class="brand">Mixframe</div><span class="tag">Rate review</span></header>
<h1><bdi>${title}</bdi></h1>
<p class="meta"><bdi>${metric}</bdi> &nbsp;·&nbsp; <bdi>${before}</bdi> → <bdi>${after}</bdi></p>
<p class="summary">${finding(report)}</p>
${comparison(report)}
<dl>
  <div><dt>Overall change</dt><dd>${points(report.delta)}</dd></div>
  <div><dt>Within groups</dt><dd>${points(report.within)}</dd></div>
  <div><dt>Mix change</dt><dd>${points(report.mix)}</dd></div>
</dl>
${scenario(report, t)}
<h2>Source counts · <bdi>${unit}</bdi></h2>
<div class="table" role="region" aria-label="Original counts, shares and rates" tabindex="0">
<table><thead>
  <tr><th rowspan="2" scope="col">Group</th><th colspan="3" scope="colgroup"><bdi>${before}</bdi></th><th colspan="3" scope="colgroup"><bdi>${after}</bdi></th><th rowspan="2" scope="col">Change</th></tr>
  <tr>${'<th scope="col">Count / total</th><th scope="col">Share</th><th scope="col">Rate</th>'.repeat(2)}</tr>
</thead>
<tbody>${report.rows.map(row => sourceRow(row)).join('')}</tbody>
<tfoot>${sourceRow(report, true)}</tfoot>
</table></div>
${story ? `<p class="notes"><strong>Source note</strong> &nbsp;<bdi>${story}</bdi></p>` : ''}
<h2>Method &amp; limits</h2>
<div class="notes">
  <p>Each count records successes. Overall rate = sum of counts / sum of totals. Share = group total / period total. Fixed rate = sum of (earlier share × later rate) across groups.</p>
  <p>Within groups = fixed rate − earlier rate. Mix change = later rate − fixed rate. The two add up to the overall change before rounding. Changes use percentage points (pp).</p>
  <p>Check that group definitions match across periods. These counts alone cannot establish cause or statistical significance.</p>
</div>
<footer><strong>Mixframe</strong><span>Offline copy · Includes source counts</span></footer>
</main></body></html>`;
}
