// All three examples use fictional counts.
export const examples = [
  {
    id: 'transit', title: 'On-time buses', metric: 'On-time trips',
    before: 'April', after: 'May', unit: 'trips',
    story: 'Both routes were less punctual. Express buses made 80% of all trips in May, up from 20% in April.',
    rows: [
      { name: 'Express', a: 180, n: 200, b: 680, m: 800 },
      { name: 'Local', a: 480, n: 800, b: 110, m: 200 },
    ],
  },
  {
    id: 'courses', title: 'Course completion', metric: 'Completed courses',
    before: 'Spring', after: 'Fall', unit: 'enrollments',
    story: 'Completion rose in every format. Seminars grew from 10% to half of all enrollments.',
    rows: [
      { name: 'Workshops', a: 240, n: 300, b: 85, m: 100 },
      { name: 'Labs', a: 105, n: 150, b: 108, m: 150 },
      { name: 'Seminars', a: 20, n: 50, b: 115, m: 250 },
    ],
  },
  {
    id: 'signup', title: 'Sign-up conversion', metric: 'Completed sign-ups',
    before: 'Week 1', after: 'Week 2', unit: 'visits',
    story: 'Conversion rose on desktop and mobile but fell on tablets. Mobile grew to 60% of visits.',
    rows: [
      { name: 'Desktop', a: 240, n: 400, b: 195, m: 300 },
      { name: 'Mobile', a: 150, n: 500, b: 204, m: 600 },
      { name: 'Tablet', a: 50, n: 100, b: 48, m: 100 },
    ],
  },
];

const columns = ['group', 'before_success', 'before_total', 'after_success', 'after_total'];
const header = columns.join(',');
const chinese = [
  /^(分组|组别|组名|组|分组名称|组名称|群组|类别)$/,
  /^(上期|前期|之前|前)成功数?$/,
  /^(上期|前期|之前|前)总(数|量)$/,
  /^(本期|后期|之后|后|当期|当前)成功数?$/,
  /^(本期|后期|之后|后|当期|当前)总(数|量)$/,
];

function fail(line, message) {
  throw new Error(`Line ${line}: ${message}`);
}

// Track physical lines separately from records because quoted fields may span lines.
function* records(source) {
  const firstLine = source.match(/^[^\S\r\n]*\S[^\r\n]*/m)?.[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : ',';
  let line = 1, start = 1, fields = [], field = '', quoted = false, closed = false;
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? '\n';
    if (ch === '\r' || ch === '\n') {
      const newline = ch === '\r' && source[i + 1] === '\n' ? '\r\n' : ch;
      if (quoted) {
        if (i === source.length) fail(start, 'Unclosed quoted field.');
        field += newline;
      } else {
        if (fields.length || field.trim() || closed) yield { line: start, fields: [...fields, field] };
        fields = [];
        field = '';
        closed = false;
        start = line + 1;
      }
      i += newline.length - 1;
      line++;
    } else if (quoted) {
      if (ch !== '"') field += ch;
      else if (source[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === delimiter) {
      if (fields.length === 4) fail(start, 'Expected 5 columns. Quote group names containing a delimiter.');
      fields.push(field);
      field = '';
      closed = false;
    } else if (closed) {
      if (ch !== ' ') fail(line, 'Unexpected text after a closing quote.');
    } else if (ch === '"') {
      if (field.trim()) fail(line, 'Unexpected quote. Double quotes inside a quoted field.');
      field = '';
      quoted = true;
    } else {
      field += ch;
    }
  }
}

function formula(value) {
  return /^[\s\p{Cc}\p{Cf}]*[=+@-]/u.test(value.normalize('NFKC'));
}

function count(value, column, line) {
  const text = String(value ?? '').trim();
  if (!text) fail(line, `Missing ${column}.`);
  if (formula(text) && !/^-\d+$/.test(text)) fail(line, `Replace the formula in ${column} with a count.`);
  if (!/^\d+$/.test(text) || Number(text) > 1_000_000_000) {
    fail(line, `${column} must be a whole number from 0 to 1,000,000,000.`);
  }
  return Number(text);
}

function readRow(fields, line, names) {
  if (names.size >= 12) fail(line, 'Use at most 12 groups.');
  if (fields.length !== columns.length) fail(line, `Expected 5 columns, found ${fields.length}.`);
  const name = fields[0].trim();
  if (!name) fail(line, 'Missing group name.');
  if (formula(name)) fail(line, 'Group names cannot start with a formula prefix (=, +, - or @).');
  const key = name.normalize('NFC').toLowerCase();
  if (names.has(key)) fail(line, `Duplicate group name. First used on line ${names.get(key)}.`);
  names.set(key, line);
  const [a, n, b, m] = fields.slice(1).map((value, i) => count(value, columns[i + 1], line));
  if (a > n) fail(line, 'before_success exceeds before_total.');
  if (b > m) fail(line, 'after_success exceeds after_total.');
  if (!n && !m) fail(line, 'At least one period must have a positive total for this group.');
  return { name, a, n, b, m };
}

export function parseCSV(text) {
  if (typeof text !== 'string') fail(1, 'Expected CSV or tab-separated text.');
  const names = new Map();
  const rows = [];
  let headerLine;
  for (const { line, fields } of records(text.replace(/^\uFEFF/, ''))) {
    if (!headerLine) {
      const valid = fields.length === columns.length && fields.every((field, i) => {
        const label = field.trim().toLowerCase().replace(/\s+/g, '_');
        return label === columns[i] || chinese[i].test(label);
      });
      if (!valid) fail(line, `Expected this header: ${header}.`);
      headerLine = line;
    } else {
      rows.push(readRow(fields, line, names));
    }
  }
  if (!headerLine) fail(1, `Missing header. Start with ${header}.`);
  if (!rows.length) fail(headerLine + 1, 'Add at least one group below the header.');
  return rows;
}

function escapeCell(text) {
  return /[",\r\n\t]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function toCSV(rows) {
  if (!Array.isArray(rows) || !rows.length) fail(2, 'Add at least one group below the header.');
  const names = new Map();
  const lines = [header];
  for (const [i, row] of rows.entries()) {
    // Names typed directly into the editor may bypass the import guard.
    const label = String(row?.name ?? '').trim();
    const safe = formula(label) ? "'" + label : label;
    const fields = [safe, row?.a, row?.n, row?.b, row?.m];
    const { name, a, n, b, m } = readRow(fields, i + 2, names);
    lines.push([escapeCell(name), a, n, b, m].join(','));
  }
  return lines.join('\r\n');
}
