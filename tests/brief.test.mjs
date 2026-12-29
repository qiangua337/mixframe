import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBrief } from '../public/brief.mjs';
import { analyze, crossing } from '../public/math.mjs';

const sample = {
  title: 'On-time buses', metric: 'On-time trips', before: 'April', after: 'May',
  unit: 'trips', story: 'Express trips now make up 80% of the schedule.',
  rows: [
    { name: 'Express', a: 180, n: 200, b: 680, m: 800 },
    { name: 'Local', a: 480, n: 800, b: 110, m: 200 },
  ],
};

test('complete deterministic offline document with no scripts, external assets or links', () => {
  const original = structuredClone(sample);
  const html = buildBrief(sample);
  assert.equal(html, buildBrief(sample, 0));
  assert.deepEqual(sample, original);
  assert.match(html, /^<!doctype html>\s*<html lang="en">/);
  assert.match(html, /<\/body><\/html>$/);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<(?:script|iframe|object|embed|link|form|img|a)\b|\b(?:src|href|on\w+)\s*=|url\(|@import|https?:/i);
  assert.match(html, /@page\s*{\s*size:\s*A4/);
  assert.equal(html.match(/<svg\b/g)?.length, 1);
  for (const text of [sample.title, sample.metric, sample.before, sample.after, sample.unit, sample.story]) {
    assert.ok(html.includes(text));
  }
});

test('reversal includes original counts, actual rates, fixed result and units', () => {
  const html = buildBrief(sample);
  assert.match(html, /overall rate rose while the rate in every group fell/);
  assert.match(html, /<span>66%<\/span><span>79%<\/span><span>61%<\/span>/);
  assert.match(html, /<dd>\+13 pp<\/dd>[\s\S]*<dd>−5 pp<\/dd>[\s\S]*<dd>\+18 pp<\/dd>/);
  assert.match(html, /<td>180 \/ 200<\/td><td>20%<\/td><td>90%<\/td>/);
  assert.match(html, /<td>680 \/ 800<\/td><td>80%<\/td><td>85%<\/td>/);
  assert.match(html, /660 \/ 1,000[\s\S]*790 \/ 1,000/);
  assert.equal(html.match(/<td>−5 pp<\/td>/g)?.length, 2);
  assert.match(html, /earlier share × later rate/);
  assert.match(html, /cannot establish cause or statistical significance/);
});

test('selected mix is independent of the fixed comparison and retains the crossing', () => {
  for (const [t, rate, delta] of [[0, 61, '−5'], [.5, 70, '+4'], [1, 79, '+13']]) {
    const html = buildBrief(sample, t);
    const selected = html.match(/<aside>(.*?)<\/aside>/s)[1];
    assert.ok(selected.includes(`<strong>${100 * t}%</strong>`));
    assert.ok(selected.includes(`<strong>${rate}%</strong> (${delta} pp`));
    assert.match(selected, /27\.78% of that shift/);
    assert.match(html, /later rate would be <strong>61%<\/strong>/);
  }
  assert.throws(() => buildBrief(sample, NaN), RangeError);
});

test('opposite reversal, tied rates and mixed changes are distinguished', () => {
  const inverted = sample.rows.map(row => ({ ...row, a: row.n - row.a, b: row.m - row.b }));
  assert.match(buildBrief({ rows: inverted }), /overall rate fell while the rate in every group rose/);
  const mixed = buildBrief({ rows: [sample.rows[0], { ...sample.rows[1], b: 130 }] });
  assert.match(mixed, /No strict reversal/);
  assert.match(mixed, /rose in 1, fell in 1/);
  const flat = buildBrief({ rows: [{ name: 'A', a: 0, n: 7, b: 0, m: 9 }] });
  assert.match(flat, /overall rate held steady/);
  assert.doesNotMatch(flat, /of that shift|paradox|Incomplete comparison/);
});

test('all text fields including title and group names are inert', () => {
  const attack = `</title></style><script>alert("test&'")</script><svg onload=alert(1)>`;
  const fields = Object.fromEntries(['title', 'metric', 'before', 'after', 'unit', 'story'].map(k => [k, attack]));
  const html = buildBrief({ ...fields, rows: [{ ...sample.rows[0], name: attack }] });
  assert.doesNotMatch(html, /<script|<svg onload=|<\/title><\/style>/i);
  assert.equal(html.match(/&lt;script&gt;alert\(&quot;test&amp;&#39;&quot;\)&lt;\/script&gt;/g)?.length, 10);
  assert.equal(html.match(/<\/title>/g)?.length, 1);
  assert.equal(html.match(/<svg\b/g)?.length, 1);
  assert.equal(html.match(/<\/style>/g)?.length, 1);
});

test('anonymous inputs export only visible fields and never infer absent metadata', () => {
  const rows = sample.rows.map((row, i) => ({ ...row, name: `Group ${i + 1}`, original: row.name }));
  const html = buildBrief({ rows, filename: 'clients.csv', id: 'private-id', notes: 'hidden@example.test' });
  assert.match(html, /Group rate review/);
  assert.match(html, /Group 1[\s\S]*Group 2/);
  assert.doesNotMatch(html, /Express|Local|April|May|clients\.csv|private-id|hidden@|undefined|null|NaN|Infinity/);
});

test('missing denominators retain counts and observed totals but withhold attribution', () => {
  const absent = { name: 'New', a: 0, n: 0, b: 10, m: 10 };
  const lost = { name: 'Lost', a: 5, n: 10, b: 0, m: 0 };
  for (const rows of [[absent], [lost], [lost, absent], [absent, sample.rows[0]]]) {
    const html = buildBrief({ rows }, .75);
    assert.match(html, /Incomplete comparison/);
    assert.match(html, /<td>0 \/ 0<\/td><td>(?:—|0%)<\/td><td>—<\/td>/);
    assert.match(html, /Within groups<\/dt><dd>—<\/dd>/);
    assert.doesNotMatch(html, /Simpson|No strict reversal|Selected mix|undefined|null|NaN|Infinity/);
  }
  assert.match(buildBrief({ rows: [lost, absent] }), /Overall change<\/dt><dd>\+50 pp/);
});

test('tiny nonzero differences keep their sign after formatting', () => {
  const html = buildBrief({ rows: [{ name: 'A', a: 1, n: 100000, b: 0, m: 100000 }] });
  assert.match(html, /overall rate fell/);
  assert.match(html, /&lt;0\.01%/);
  assert.doesNotMatch(html, /[+−]0 pp/);
});

test('the selected crossing displays an actual tie despite floating-point interpolation', () => {
  const rows = [
    { name: 'A', a: 240, n: 300, b: 85, m: 100 },
    { name: 'B', a: 105, n: 150, b: 108, m: 150 },
    { name: 'C', a: 20, n: 50, b: 115, m: 250 },
  ];
  const html = buildBrief({ rows }, crossing(analyze(rows)));
  assert.match(html, /<aside>.*26\.92%.*<strong>73%<\/strong> \(0 pp vs\. earlier\)/);
});
