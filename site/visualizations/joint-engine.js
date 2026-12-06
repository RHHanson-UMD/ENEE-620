/** Joint CDFs, rectangles and marginals: original joint laws for ENEE 620 Lectures 8–9. Pure functions, no DOM.
 *
 *  CDF convention, as in the lectures: F(a₁, a₂) = P(X₁ < a₁, X₂ < a₂), left-continuous in each argument. With it the
 *  rectangle formula gives P(a₁ ≤ X₁ < b₁, a₂ ≤ X₂ < b₂) exactly, atoms included.
 */

const clamp01 = t => Math.min(Math.max(t, 0), 1);
const logistic = t => 1 / (1 + Math.exp(-t));

// ---------------------------------------------------------------- the laws

/** Discrete law: atoms on {0, 0.5, 1}², weights by row (x) then column (y). */
export const ATOMS = [0, 0.5, 1];
export const PMF = [[0.10, 0.05, 0.15], [0.20, 0.05, 0.10], [0.05, 0.25, 0.05]];

/** The curve law: X uniform on [0, 1) and Y = g(X); all mass on the graph of g. */
export const CURVE = { mid: 0.5, amp: 0.35 };
export const g = x => CURVE.mid + CURVE.amp * Math.sin(2 * Math.PI * x);
/** Lebesgue measure of {x ∈ [0, a) : g(x) < b}, in closed form from the arcsine roots. */
function curveCdf(a, b) {
  const A = clamp01(a); if (A === 0) return 0;
  const s = (b - CURVE.mid) / CURVE.amp; if (s <= -1) return 0; if (s > 1) return A;
  const al = Math.asin(s), tp = 2 * Math.PI;  // g(x) ≥ b on these x-intervals
  const hi = al >= 0 ? [[al / tp, (Math.PI - al) / tp]] : [[0, (Math.PI - al) / tp], [(tp + al) / tp, 1]];
  const above = hi.reduce((t, [l, r]) => t + Math.max(0, Math.min(r, A) - l), 0);
  return A - above;
}

const THETA = 0.8;
export const LAWS = {
  logistic: {
    label: 'Bivariate logistic, F = 1/(1 + e^{−a₁} + e^{−a₂})', view: [-4, 4], kind: 'pdf',
    F: (a, b) => 1 / (1 + Math.exp(-a) + Math.exp(-b)), FX: logistic, FY: logistic,
    pdf: (x, y) => { const d = 1 + Math.exp(-x) + Math.exp(-y); return (2 * Math.exp(-x) * Math.exp(-y)) / d ** 3; },
  },
  quad: {
    label: 'f = (3/2)(x² + y²) on the unit square', view: [-0.1, 1.1], kind: 'pdf',
    F: (a, b) => { const A = clamp01(a), B = clamp01(b); return (A ** 3 * B + A * B ** 3) / 2; },
    FX: a => { const A = clamp01(a); return (A ** 3 + A) / 2; }, FY: b => { const B = clamp01(b); return (B ** 3 + B) / 2; },
    pdf: (x, y) => (x >= 0 && x < 1 && y >= 0 && y < 1 ? 1.5 * (x * x + y * y) : 0),
  },
  quadprod: {
    label: 'Product of the marginals of (3/2)(x² + y²)', view: [-0.1, 1.1], kind: 'pdf',
    F: (a, b) => { const A = clamp01(a), B = clamp01(b); return ((A ** 3 + A) / 2) * ((B ** 3 + B) / 2); },
    FX: a => { const A = clamp01(a); return (A ** 3 + A) / 2; }, FY: b => { const B = clamp01(b); return (B ** 3 + B) / 2; },
    pdf: (x, y) => (x >= 0 && x < 1 && y >= 0 && y < 1 ? (1.5 * x * x + 0.5) * (1.5 * y * y + 0.5) : 0),
  },
  tilt: {
    label: `Uniform marginals with a tilt, f = 1 + ${THETA}(1 − 2x)(1 − 2y)`, view: [-0.1, 1.1], kind: 'pdf',
    F: (a, b) => { const A = clamp01(a), B = clamp01(b); return A * B * (1 + THETA * (1 - A) * (1 - B)); },
    FX: clamp01, FY: clamp01,
    pdf: (x, y) => (x >= 0 && x < 1 && y >= 0 && y < 1 ? 1 + THETA * (1 - 2 * x) * (1 - 2 * y) : 0),
  },
  uniform: {
    label: 'Independent uniforms on the unit square', view: [-0.1, 1.1], kind: 'pdf',
    F: (a, b) => clamp01(a) * clamp01(b), FX: clamp01, FY: clamp01, pdf: (x, y) => (x >= 0 && x < 1 && y >= 0 && y < 1 ? 1 : 0),
  },
  atoms: {
    label: 'Nine atoms on {0, 0.5, 1}²', view: [-0.25, 1.25], kind: 'pmf',
    F: (a, b) => PMF.reduce((s, row, i) => s + (ATOMS[i] < a ? row.reduce((t, p, j) => t + (ATOMS[j] < b ? p : 0), 0) : 0), 0),
    FX: a => PMF.reduce((s, row, i) => s + (ATOMS[i] < a ? row.reduce((t, p) => t + p, 0) : 0), 0),
    FY: b => PMF.reduce((s, row) => s + row.reduce((t, p, j) => t + (ATOMS[j] < b ? p : 0), 0), 0),
  },
  curve: {
    label: 'Mass on the curve y = 0.5 + 0.35 sin 2πx', view: [-0.1, 1.1], kind: 'curve',
    F: curveCdf, FX: clamp01, FY: b => curveCdf(1, b),
  },
};

/** Same-marginal pairs for section 04. */
export const PAIRS = { quad: ['quad', 'quadprod'], tilt: ['tilt', 'uniform'] };

// ---------------------------------------------------------------- rectangles

/** P(a₁ ≤ X < b₁, a₂ ≤ Y < b₂) from four values of F, with the signed corners. */
export function rectangle(law, a1, b1, a2, b2) {
  const F = LAWS[law].F, c = { bb: F(b1, b2), ab: -F(a1, b2), ba: -F(b1, a2), aa: F(a1, a2) };
  return { corners: c, prob: b1 <= a1 || b2 <= a2 ? 0 : c.bb + c.ab + c.ba + c.aa };
}

/** Marginalization: F(a, t) as t grows, and its limit F_X(a). */
export function marginalLimit(law, a, ts) { const L = LAWS[law]; return { values: ts.map(t => L.F(a, t)), limit: L.FX(a) }; }

// ---------------------------------------------------------------- a region under a curve

/** Region R = {0 ≤ x < 1, y < h(x)}, with h increasing on [0, 1]. */
export const H = { c0: 0.25, c3: 0.5 };
export const h = x => H.c0 + H.c3 * x ** 3;

/** Partial derivative ∂F/∂a for the polynomial laws, used for the exact region probability ∫₀¹ ∂₁F(x, h(x)) dx. */
const D1 = { quad: (a, b) => (3 * a * a * b + b ** 3) / 2, tilt: (a, b) => b * (1 + THETA * (1 - b) * (1 - 2 * a)), uniform: (a, b) => b };
const GL5 = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889], [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];
export function regionExact(law) {
  let s = 0; const m = 4;  // composite 5-point Gauss–Legendre: exact for these polynomial integrands
  for (let k = 0; k < m; k++) { const l = k / m, r = (k + 1) / m; for (const [t, w] of GL5) { const x = (l + r) / 2 + ((r - l) / 2) * t; s += (w * (r - l)) / 2 * D1[law](x, h(x)); } }
  return s;
}
/** Staircases from F alone: n strips [x_{k−1}, x_k) × (−∞, c). Because h increases, c = h(x_{k−1}) gives an inner
 *  union and c = h(x_k) an outer union, which bracket P(R). */
export function staircase(law, n) {
  const F = LAWS[law].F; let lower = 0, upper = 0;
  for (let k = 1; k <= n; k++) { const l = (k - 1) / n, r = k / n; lower += F(r, h(l)) - F(l, h(l)); upper += F(r, h(r)) - F(l, h(r)); }
  return { lower, upper };
}

// ---------------------------------------------------------------- the curve

/** A band of half-width δ about the curve: probability 1, area at most 2δ, so P/area ≥ 1/(2δ) → ∞: no joint pdf. */
export function band(delta) { return { prob: 1, area: 2 * delta, ratio: 1 / (2 * delta) }; }
/** The pdf of Y = g(X): arcsine shape on (0.15, 0.85). */
export const curveYpdf = y => { const s = (y - CURVE.mid) / CURVE.amp; return Math.abs(s) < 1 ? 1 / (Math.PI * CURVE.amp * Math.sqrt(1 - s * s)) : 0; };

export function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- practice

/** The law f = (3/2)(x² + y²) on the unit square, with F(a, b) = (a³b + ab³)/2 there. Find a rectangle probability, the
 *  marginal F_X(b₁) = F(b₁, +∞), and P(X ≥ a₁, Y < b₂) = F_Y(b₂) − F(a₁, b₂). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 29), pick = xs => xs[Math.floor(r() * xs.length)];
  const a1 = pick([0.2, 0.3]), b1 = pick([0.6, 0.7, 0.8]), a2 = pick([0.25, 0.4]), b2 = pick([0.65, 0.75, 0.9]);
  const L = LAWS.quad, F = L.F, vals = { bb: F(b1, b2), ab: F(a1, b2), ba: F(b1, a2), aa: F(a1, a2) };
  return { a1, b1, a2, b2, vals, answers: { rect: vals.bb - vals.ab - vals.ba + vals.aa, marginal: L.FX(b1), strip: L.FY(b2) - vals.ab } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from joint-distributions.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => fmt(v, v * 100 === Math.round(v * 100) ? 2 : 4);
export const problemText = P => `(X, Y) has pdf f(x, y) = (3/2)(x² + y²) on the unit square, so F(a, b) = (a³b + ab³)/2 for a, b in [0, 1]. Let a₁ = ${num(P.a1)}, b₁ = ${num(P.b1)}, a₂ = ${num(P.a2)}, b₂ = ${num(P.b2)}. Find P(a₁ ≤ X < b₁, a₂ ≤ Y < b₂), F_X(b₁) and P(X ≥ a₁, Y < b₂).`;
export function solutionText(P) {
  const v = P.vals;
  return [`Corners: F(b₁, b₂) = ${fmt(v.bb, 6)}, F(a₁, b₂) = ${fmt(v.ab, 6)}, F(b₁, a₂) = ${fmt(v.ba, 6)}, F(a₁, a₂) = ${fmt(v.aa, 6)}, so the rectangle has probability ${fmt(v.bb, 6)} − ${fmt(v.ab, 6)} − ${fmt(v.ba, 6)} + ${fmt(v.aa, 6)} = ${fmt(P.answers.rect, 4)}.`,
    `Send the second argument past the support: F_X(b₁) = F(b₁, 1) = (b₁³ + b₁)/2 = ${fmt(P.answers.marginal, 4)}.`,
    `P(X ≥ a₁, Y < b₂) = F(1, b₂) − F(a₁, b₂) = ${fmt(P.answers.strip + v.ab, 6)} − ${fmt(v.ab, 6)} = ${fmt(P.answers.strip, 4)}.`];
}
export function grade(answers, raw) { return ['rect', 'marginal', 'strip'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-rect', label: 'P(rectangle)' },
  { id: 'ans-marg', label: 'F_X(b₁)' },
  { id: 'ans-strip', label: 'P(X ≥ a₁, Y < b₂)' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.rect), String(P.answers.marginal), String(P.answers.strip)]; }
