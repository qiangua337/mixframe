import test from 'node:test';
import assert from 'node:assert/strict';
import { examples, parseCSV, toCSV } from '../public/data.mjs';

const header = 'group,before_success,before_total,after_success,after_total';
const csv = body => header + '\r\n' + body;
const row = { name: 'A', a: 1, n: 2, b: 3, m: 4 };

test('examples cover both reversals and one mixed result', () => {
  assert.deepEqual(examples.map(item => item.id), ['transit', 'courses', 'signup']);
  const outcomes = examples.map(({ rows }) => {
    const sum = field => rows.reduce((total, item) => total + item[field], 0);
    return [
      sum('a') / sum('n'), sum('b') / sum('m'),
      rows.map(({ a, n, b, m }) => Math.sign(b * n - a * m)),
    ];
  });
  assert.deepEqual(outcomes, [
    [0.66, 0.79, [-1, -1]],
    [0.73, 0.616, [1, 1, 1]],
    [0.44, 0.447, [1, 1, -1]],
  ]);
  for (const { rows } of examples) assert.deepEqual(parseCSV(toCSV(rows)), rows);
});

test('exports an English CSV with CRLF and escapes nested quotes', () => {
  const rows = [row, { ...row, name: 'North "A", West' }];
  assert.equal(toCSV(rows), csv('A,1,2,3,4\r\n"North ""A"", West",1,2,3,4'));
  assert.deepEqual(parseCSV(toCSV(rows)), rows);
});

test('accepts a Chinese Excel paste with BOM, blank lines and quoted fields', () => {
  const input = '\uFEFF\r\n分组\t上期成功数\t上期总数\t本期成功数\t本期总数\r\n' +
    '\r\n"东,区"\t"1"\t 2 \t3\t4\r\n"西\t区"\t1\t2\t3\t4\r\n';
  assert.deepEqual(parseCSV(input), [{ ...row, name: '东,区' }, { ...row, name: '西\t区' }]);
  assert.deepEqual(parseCSV('组别,前期成功,前期总量,后期成功,后期总量\rA,1,2,3,4'), [row]);
});

test('keeps embedded newlines and reports physical line numbers', () => {
  const record = csv('\r\n"Line one\r\nLine two",1,2,3,4');
  const rows = [{ ...row, name: 'Line one\r\nLine two' }];
  assert.deepEqual(parseCSV(record), rows);
  assert.deepEqual(parseCSV(toCSV(rows)), rows);
  assert.throws(() => parseCSV(record + '\r\nB,1,2,3,'), /Line 5: Missing after_total/);
});

test('requires a header, the correct column order and a nonempty data set', () => {
  assert.throws(() => parseCSV(' \r\n'), /Line 1: Missing header/);
  assert.throws(() => parseCSV('\nA,1,2,3,4'), /Line 2: Expected this header/);
  assert.throws(() => parseCSV(header.replace('before_total', 'after_total')), /Line 1: Expected/);
  assert.throws(() => parseCSV(csv('')), /Line 2: Add at least one group/);
  assert.throws(() => toCSV([]), /at least one group/);
});

test('rejects malformed records instead of shifting columns', () => {
  for (const [input, message] of [
    ['A,1,2,3', /Line 2: Expected 5 columns, found 4/],
    ['A,B,1,2,3,4', /Line 2: Expected 5 columns/],
    ['"A,1,2,3,4\nB,1,2,3,4', /Line 2: Unclosed/],
    ['A"B,1,2,3,4', /Line 2: Unexpected quote/],
    ['"A"B,1,2,3,4', /Line 2: Unexpected text/],
    ['" ",1,2,3,4', /Line 2: Missing group name/],
  ]) assert.throws(() => parseCSV(csv(input)), message);
});

test('does not treat blank counts as zero or accept non-integer strings', () => {
  for (const value of ['', '   ', '""', '"  "']) {
    assert.throws(() => parseCSV(csv('A,' + value + ',2,3,4')), /Line 2: Missing before_success/);
  }
  for (const value of ['-1', '0.1', '1e3', '0x3', 'Infinity', 'NaN', '1000000001']) {
    assert.throws(() => parseCSV(csv('A,1,2,3,' + value)), /Line 2: after_total must be a whole number/);
  }
  assert.throws(() => parseCSV(header.replaceAll(',', '\t') + '\nA\t1\t2\t3\t'), /Missing after_total/);
});

test('accepts one absent period and enforces success counts and the inclusive cap', () => {
  const rows = [
    { name: 'A', a: 0, n: 0, b: 1_000_000_000, m: 1_000_000_000 },
    { name: 'B', a: 0, n: 3, b: 0, m: 0 },
  ];
  assert.deepEqual(parseCSV(toCSV(rows)), rows);
  assert.throws(() => parseCSV(csv('A,0,0,0,0')), /Line 2: At least one period/);
  assert.throws(() => parseCSV(csv('A,1,0,1,1')), /Line 2: before_success exceeds before_total/);
  assert.throws(() => parseCSV(csv('A,1,1,2,1')), /Line 2: after_success exceeds after_total/);
});

test('identifies duplicates after trimming, case folding and Unicode normalization', () => {
  assert.throws(() => parseCSV(csv('\nExpress,1,2,3,4\n" express ",1,2,3,4')), /Line 4: Duplicate.*line 3/);
  assert.throws(() => parseCSV(csv('Café,1,2,3,4\nCafe\u0301,1,2,3,4')), /Line 3: Duplicate/);
});

test('allows up to twelve groups', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ ...row, name: 'Group ' + i }));
  const text = toCSV(rows);
  assert.deepEqual(parseCSV(text), rows);
  assert.throws(() => parseCSV(text + '\r\nExtra,1,2,3,4'), /Line 14: Use at most 12/);
  assert.throws(() => toCSV([...rows, row]), /Line 14: Use at most 12/);
});

test('blocks formulas on import and protects editor labels on export', () => {
  for (const name of ['  =1+1', '+1', '-2', '@test', '\u200b=1', '＝1', '\t=SUM(1,2)']) {
    assert.throws(() => parseCSV(csv('"' + name + '",1,2,3,4')), /Line 2: .*formula/);
    const input = Object.freeze({ ...row, name });
    const exported = toCSV([input]);
    assert.equal(parseCSV(exported)[0].name, "'" + name.trim());
  }
  assert.throws(() => parseCSV(csv('A,=1,2,3,4')), /Line 2: .*formula in before_success/);
  assert.throws(() => toCSV([{ ...row, b: '=1' }]), /Line 2: .*formula in after_success/);
});
