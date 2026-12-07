/** Axis ticks shared by the lesson figures: steps of 1, 2 or 5 × 10^k, each label written with exactly the decimals
 *  its step needs (0.05 → 2, 0.25 → 2, 2.5 → 1, 20 → 0), so neighbouring labels never round to the same text. */
const minus = s => String(s).replace(/-/g, '−');

/** A step of 1, 2 or 5 × 10^k giving about four intervals over span. */
export const niceStep = span => { const p = 10 ** Math.floor(Math.log10(span / 4)), m = span / 4 / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : 5) * p; };

/** The fewest decimals d ≥ 0 for which step is a whole number of units 10^−d. */
export function stepDecimals(step) {
  if (!(step > 0) || !Number.isFinite(step)) throw new RangeError('the step must be positive and finite');
  for (let d = 0; d < 12; d++) { const u = step * 10 ** d; if (Math.abs(u - Math.round(u)) <= 1e-6 * Math.max(1, u)) return d; }
  return 12;
}

/** The label of tick v on an axis with the given step (unicode minus, no "−0"). */
export const tickLabel = (v, step) => { const d = stepDecimals(step); return minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)); };

/** Ticks on [a, b] as [value, label] pairs, every multiple of the step inside the interval. */
export function axisTicks(a, b, step = niceStep(b - a)) {
  if (!(b > a)) throw new RangeError('need a < b');
  const out = [], d = stepDecimals(step);
  for (let i = Math.ceil(a / step - 1e-9); i * step <= b + 1e-9 * Math.max(1, Math.abs(b)); i++) { const v = +(i * step).toFixed(d + 6); out.push([v, tickLabel(v, step)]); }
  return out;
}
