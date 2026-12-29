// Keep counts as ordinary numbers in the public API and reports. Inside a
// difference, subtract integer cross-products before converting to a Number.
// Distinct rates can round to the same double, even for safe integer counts.
function fraction(numerator, denominator) {
  if (numerator === 0n) return 0;
  if (denominator <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(numerator) / Number(denominator);

  // For large products, rounding both operands separately can make equal
  // fractions disagree. Compute 53 significant bits and round once, ties to even.
  const magnitude = numerator < 0n ? -numerator : numerator;
  let shift = 52 + denominator.toString(2).length - magnitude.toString(2).length;
  let scaled = magnitude << BigInt(shift);
  if (scaled < (denominator << 52n)) {
    scaled <<= 1n;
    shift++;
  }
  let significand = scaled / denominator;
  const twiceRemainder = 2n * (scaled % denominator);
  if (twiceRemainder > denominator || (twiceRemainder === denominator && significand % 2n === 1n)) {
    significand++;
  }
  return Number(numerator < 0n ? -significand : significand) * 2 ** -shift;
}

function rates({ a, n, b, m }) {
  return {
    p: n ? a / n : null,
    q: m ? b / m : null,
    delta: n && m
      ? fraction(BigInt(b) * BigInt(n) - BigInt(a) * BigInt(m), BigInt(n) * BigInt(m))
      : null,
  };
}

function validate(input) {
  if (!Array.isArray(input)) throw new TypeError('Expected a list of groups.');
  if (input.length < 1 || input.length > 12) {
    throw new RangeError('Enter between 1 and 12 groups.');
  }
  const names = new Set();
  return Array.from(input, (row, index) => {
    const label = `Row ${index + 1}`;
    if (!row || typeof row.name !== 'string' || !row.name.trim()) {
      throw new TypeError(`${label} needs a group name.`);
    }
    const name = row.name.trim();
    const key = name.normalize('NFC').toLowerCase();
    if (names.has(key)) throw new RangeError(`${label} repeats a group name.`);
    names.add(key);

    const { a, n, b, m } = row;
    if (![a, n, b, m].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw new RangeError(`${label} needs four non-negative, safe whole numbers.`);
    }
    if (a > n || b > m) throw new RangeError(`${label} has more successes than observations.`);
    if (!n && !m) throw new RangeError(`${label} needs observations in at least one period.`);
    return { name, a, n, b, m };
  });
}

/**
 * Compare previous (a successes in n observations) and current (b in m)
 * counts. Rates use units of 1. Missing rates remain null. Standardization
 * needs observations in both periods of every group.
 */
export function analyze(input) {
  const groups = validate(input);
  const totals = { a: 0, n: 0, b: 0, m: 0 };
  for (const group of groups) {
    for (const field of Object.keys(totals)) totals[field] += group[field];
  }
  if (!Number.isSafeInteger(totals.n) || !Number.isSafeInteger(totals.m)) {
    throw new RangeError('The total observations in each period must be safe integers.');
  }

  const overall = rates(totals);
  const comparable = groups.every(({ n, m }) => n > 0 && m > 0);
  const N = BigInt(totals.n);
  const M = BigInt(totals.m);
  // Express fixed = sum((n/N) * (b/m)) over a shared denominator N * scale.
  // With at most 12 groups, even N * M * scale fits below 2^742, so conversion
  // to a double keeps all nonzero differences finite and preserves their signs.
  const scale = groups.reduce((product, row) => product * BigInt(row.m), 1n);
  let fixedNumerator = 0n;
  const rows = groups.map(group => {
    const wa = totals.n ? group.n / totals.n : null;
    const wb = totals.m ? group.m / totals.m : null;
    let within = null;
    let mix = null;
    if (comparable) {
      const n = BigInt(group.n);
      const m = BigInt(group.m);
      const b = BigInt(group.b);
      fixedNumerator += n * b * (scale / m);
      within = fraction(n * b - BigInt(group.a) * m, N * m);
      mix = fraction((m * N - n * M) * b, M * N * m);
    }
    return { ...group, ...rates(group), wa, wb, within, mix };
  });

  const denominator = N * scale;
  const fixed = comparable ? fraction(fixedNumerator, denominator) : null;
  const within = comparable ? fraction(fixedNumerator - BigInt(totals.a) * scale, denominator) : null;
  const mix = comparable
    ? fraction(BigInt(totals.b) * denominator - fixedNumerator * M, M * denominator)
    : null;
  const reversal = comparable && (
    (overall.delta > 0 && rows.every(row => row.delta < 0)) ||
    (overall.delta < 0 && rows.every(row => row.delta > 0))
  );
  return { rows, ...totals, ...overall, fixed, within, mix, reversal, comparable };
}

/** Interpolate group weights from previous (0) to current (1), holding current rates fixed. */
export function blend(report, t) {
  if (!Number.isFinite(t) || t < 0 || t > 1) {
    throw new RangeError('The mix fraction must be a number between 0 and 1.');
  }
  if (!report.comparable) return null;
  const interpolate = (start, end) => start === end ? start : (1 - t) * start + t * end;
  // A user selecting the computed intersection should see an exact tie.
  // Keep both actual endpoints intact even when an interior t rounds to 0 or 1.
  const atCrossing = t > 0 && t < 1 && t === crossing(report);
  return {
    rate: atCrossing ? report.p : interpolate(report.fixed, report.q),
    delta: atCrossing ? 0 : interpolate(report.within, report.delta),
    weights: report.rows.map(({ wa, wb }) => interpolate(wa, wb)),
  };
}

/** Return the unique t in [0, 1] at which the blended rate equals the previous rate. */
export function crossing(report) {
  if (!report.comparable) return null;
  const { within, delta } = report;
  if (within === 0) return delta === 0 ? null : 0;
  if (delta === 0) return 1;
  if (Math.sign(within) === Math.sign(delta)) return null;
  return Math.abs(within) / (Math.abs(within) + Math.abs(delta));
}
