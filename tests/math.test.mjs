import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, blend, crossing } from '../public/math.mjs';

const express = Object.freeze({ name: 'Express', a: 180, n: 200, b: 680, m: 800 });
const local = Object.freeze({ name: 'Local', a: 480, n: 800, b: 110, m: 200 });
const sample = Object.freeze([express, local]);
const swap = ({ name, a, n, b, m }) => ({ name, a: b, n: m, b: a, m: n });
const near = (x, y) => assert.ok(Math.abs(x - y) <= 1e-15, `${x} differs from ${y}`);

test('both groups drop 5 points while the aggregate rises 13', () => {
  const report = analyze(sample);
  assert.deepEqual(report, {
    rows: [
      { ...express, p: .9, q: .85, wa: .2, wb: .8, delta: -.05, within: -.01, mix: .51 },
      { ...local, p: .6, q: .55, wa: .8, wb: .2, delta: -.05, within: -.04, mix: -.33 },
    ],
    a: 660, n: 1000, b: 790, m: 1000,
    p: .66, q: .79, delta: .13, fixed: .61, within: -.05, mix: .18,
    comparable: true, reversal: true,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
});

test('swapping periods reverses the direction and uses the new baseline weights', () => {
  const report = analyze(sample.map(swap));
  assert.equal(report.reversal, true);
  assert.equal(report.fixed, .84);
  assert.equal(report.delta, -.13);
  assert.equal(report.within, .05);
  assert.equal(report.mix, -.18);
});

test('a tie in one group or movement in mixed directions prevents a strict reversal', () => {
  for (const b of [120, 125]) {
    const report = analyze([express, { ...local, b }]);
    assert.ok(report.delta > 0);
    assert.equal(report.reversal, false);
  }
});

test('blending uses current rates at both endpoints and crosses at 5/18', () => {
  const report = analyze(sample);
  assert.deepEqual(blend(report, 0), { rate: .61, delta: -.05, weights: [.2, .8] });
  assert.deepEqual(blend(report, 1), { rate: .79, delta: .13, weights: [.8, .2] });
  const t = crossing(report);
  near(t, 5 / 18);
  assert.equal(blend(report, t).rate, report.p);
  assert.equal(blend(report, t).delta, 0);
  assert.ok(blend(report, t - .001).delta < 0 && blend(report, t + .001).delta > 0);
  for (const value of [-.1, 1.1, NaN, Infinity, null, '0.4', undefined]) {
    assert.throws(() => blend(report, value), RangeError);
  }
});

test('crossing includes unique endpoints and excludes a flat line or no intersection', () => {
  const first = { name: 'A', a: 0, n: 2, b: 0, m: 1 };
  const second = { name: 'B', a: 2, n: 2, b: 3, m: 3 };
  assert.equal(crossing(analyze([first, second])), 0);
  const equalTotals = analyze([first, { ...second, b: 2 }]);
  assert.equal(equalTotals.delta, 0);
  assert.equal(equalTotals.reversal, false);
  assert.equal(crossing(equalTotals), 1);
  assert.equal(crossing(analyze([first])), null);
  assert.equal(crossing(analyze([express])), null);
  assert.equal(crossing(analyze([{ ...first, b: 1 }, second])), null);
});

test('absent groups preserve observed totals and pause all standardized contributions', () => {
  const entering = { name: 'New', a: 0, n: 0, b: 0, m: 2 };
  const report = analyze([entering, express]);
  assert.equal(report.p, .9);
  assert.equal(report.q, 680 / 802);
  assert.equal(report.rows[0].wa, 0);
  assert.equal(report.rows[0].p, null);
  assert.equal(report.rows[0].q, 0);
  assert.equal(report.rows[0].delta, null);
  assert.equal(report.rows[1].delta, -.05);
  assert.equal(analyze([entering]).rows[0].wa, null);
  assert.equal(analyze([swap(entering)]).rows[0].wb, null);
  for (const r of [report, analyze([swap(entering), express]), analyze([entering]), analyze([swap(entering)])]) {
    assert.equal(r.comparable, false);
    assert.equal(r.reversal, false);
    assert.equal(r.fixed, null);
    for (const item of [r, ...r.rows]) {
      assert.equal(item.within, null);
      assert.equal(item.mix, null);
    }
    if (r.n === 0 || r.m === 0) assert.equal(r.delta, null);
    assert.equal(crossing(r), null);
    assert.equal(blend(r, .5), null);
  }
});

test('names are trimmed and duplicates are rejected independently of case', () => {
  assert.equal(analyze([{ ...express, name: '  My group  ' }]).rows[0].name, 'My group');
  assert.throws(() => analyze([express, { ...local, name: ' exPRESS ' }]), /repeats/);
  assert.throws(() => analyze([{ ...express, name: 'é' }, { ...local, name: 'e\u0301' }]), /repeats/);
});

test('rejects malformed groups, impossible counts, and unsafe totals', () => {
  const max = Number.MAX_SAFE_INTEGER;
  for (const rows of [null, {}, [], [null], Array(1), Array(13).fill(local)]) {
    assert.throws(() => analyze(rows));
  }
  for (const change of [
    { name: '  ' }, { name: 1 }, { a: -1 }, { a: '0' }, { b: 1.5 }, { b: NaN },
    { n: Infinity }, { m: undefined }, { n: max + 1 }, { a: 201 }, { b: 801 },
    { a: 0, n: 0, b: 0, m: 0 },
  ]) assert.throws(() => analyze([{ ...express, ...change }]));
  for (const change of [{ n: max }, { m: max }]) {
    assert.throws(() => analyze([{ ...express, ...change }, local]), /total/);
  }
});

test('reversal survives a group or aggregate difference smaller than a double precision step', () => {
  const k = 2 ** 32;
  const tinyGroup = analyze([
    { name: 'A', a: k - 1, n: k, b: k - 2, m: k - 1 },
    { name: 'B', a: 1, n: 4, b: 0, m: 1 },
  ]);
  assert.equal(tinyGroup.rows[0].p, tinyGroup.rows[0].q);
  assert.equal(tinyGroup.rows[0].delta, -1 / (k * (k - 1)));
  assert.equal(tinyGroup.reversal, true);
  const tinyTotal = analyze([
    { name: 'A', a: 3221225471, n: 3221225472, b: 4026531839, m: 4026531841 },
    { name: 'B', a: 1073741822, n: 1073741824, b: 268435455, m: 268435456 },
  ]);
  assert.equal(tinyTotal.p, tinyTotal.q);
  assert.equal(tinyTotal.delta, 3 / (k * (k + 1)));
  assert.equal(tinyTotal.reversal, true);
  assert.equal(analyze(tinyTotal.rows.map(swap)).reversal, true);
});

test('large rates that cancel exactly keep within and mix at zero', () => {
  const size = Math.floor(Number.MAX_SAFE_INTEGER / 12);
  const groups = Array.from({ length: 12 }, (_, i) => ({
    name: String(i), a: i * 1234567, n: size - i, b: i * 1234567, m: size - i,
  }));
  const report = analyze(groups);
  assert.equal(report.within, 0);
  assert.equal(report.mix, 0);
  assert.equal(report.delta, 0);
  assert.equal(report.fixed, report.p);
  assert.equal(crossing(report), null);
  const n = 9007199254700011;
  const one = analyze([{ name: 'Large', a: 14, n, b: 14, m: n }]);
  assert.equal(one.fixed, one.p);
  assert.equal(one.fixed, one.q);
});

test('fixed rates halfway between adjacent doubles round to even', () => {
  const fixed = b => analyze([
    { name: 'A', a: 0, n: 1, b, m: 2 ** 52 },
    { name: 'B', a: 0, n: 3, b: 2, m: 3 },
  ]).fixed;
  // The exact weighted rate is 1/2 + b / 2^54.
  assert.equal(fixed(1), .5);
  assert.equal(fixed(2), .5 + 2 ** -53);
  assert.equal(fixed(3), .5 + 2 ** -52);
});

test('weighted identities hold across reproducible cases with 1 to 12 groups', () => {
  let seed = 173;
  const draw = limit => (seed = (seed * 16807) % 2147483647) % limit;
  for (let run = 0; run < 240; run++) {
    const groups = Array.from({ length: 1 + run % 12 }, (_, i) => {
      const n = 1 + draw(1000), m = 1 + draw(1000);
      return { name: String(i), a: draw(n + 1), n, b: draw(m + 1), m };
    });
    const r = analyze(groups);
    const sum = term => r.rows.reduce((total, row, i) => total + term(row, i), 0);
    near(sum(row => row.wa * row.q), r.fixed);
    near(sum(row => row.within), r.within);
    near(sum(row => row.mix), r.mix);
    near(r.within + r.mix, r.q - r.p);
    const trial = blend(r, draw(101) / 100);
    near(sum((_, i) => trial.weights[i]), 1);
    near(sum((row, i) => trial.weights[i] * row.q), trial.rate);
    near(trial.delta, trial.rate - r.p);
    const t = crossing(r);
    if (t !== null) {
      const atCrossing = blend(r, t);
      assert.equal(atCrossing.rate, r.p);
      assert.equal(atCrossing.delta, 0);
      near(sum((row, i) => atCrossing.weights[i] * row.q), r.p);
    }
  }
});
