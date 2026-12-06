/** Pure engine: uncorrelated is weaker than independent.
 *
 *  Notation follows Lecture 14: X ⫫ Y (independent) implies X ⊥ Y
 *  (uncorrelated, Cov[X,Y] = 0) when both variances are finite; the converse fails.
 *
 *  Every model is built from a single latent random variable t (plus, for the
 *  random-sign model, an independent fair sign), so exact rectangle
 *  probabilities reduce to measuring finite unions of t-intervals:
 *    angle         t ~ Uniform[-c, c], X = sin t, Y = cos t          (0 < c <= pi)
 *    square        t ~ Uniform[m-w, m+w], X = t, Y = t^2             (w > 0)
 *    gauss-square  t ~ N(0,1), X = t, Y = t^2
 *    random-sign   t ~ N(0,1), S = ±1 fair and independent, X = t, Y = S t
 *    independent   X, Y i.i.d. Uniform[-1, 1]                        (control case)
 *  Rectangles use closed intervals A = [a1, a2], B = [b1, b2]; boundaries have
 *  probability zero because every law here is continuous.
 *  No DOM access; deterministic given the arguments.
 */
import {createUniform, createNormal} from './prng.js';
import {erfA, normalCdf, normalPdf, NORMAL_CDF_MAX_ERROR} from './numerics.js';

const finite = (...v) => v.every(x => typeof x === 'number' && Number.isFinite(x));

/** erf (Abramowitz & Stegun 7.1.26, |error| <= 1.5e-7), normalCdf and NORMAL_CDF_MAX_ERROR (largest
 *  |error| of normalCdf, half the erf bound) come from the shared numerics.js, re-exported unchanged. */
export {erfA as erf, normalCdf, NORMAL_CDF_MAX_ERROR};
/** A rectangle is reported as a dependence witness only when |gap| exceeds GAP_TOL. For the Gaussian
 *  models each probability is a sum of normal-CDF differences whose errors cancel at shared interior
 *  breakpoints: P(X∈A) has at most 2 finite evaluation points, P(Y∈B) at most 4 and P(X∈A, Y∈B) at
 *  most 6, so |numerical gap error| ≤ 12 × 0.75e-7 = 9e-7 < GAP_TOL = 1e-6. The uniform-law models
 *  involve no erf at all. */
export const GAP_TOL = 1e-6;

export const MODEL_KINDS = ['angle', 'square', 'gauss-square', 'random-sign', 'independent'];

/** Validate and normalize a model description. */
export function makeModel(spec = {}) {
  const kind = spec.kind;
  if (!MODEL_KINDS.includes(kind)) throw new RangeError('Unknown model kind.');
  if (kind === 'angle') {
    const c = spec.c ?? Math.PI / 2;
    if (!finite(c) || c <= 0 || c > Math.PI + 1e-12) throw new RangeError('Angle half-range c must satisfy 0 < c <= π.');
    return {kind, c: Math.min(c, Math.PI)};
  }
  if (kind === 'square') {
    const m = spec.m ?? 0, w = spec.w ?? 1;
    if (!finite(m, w) || w <= 0 || w > 10 || Math.abs(m) > 10) throw new RangeError('Need 0 < w <= 10 and |m| <= 10.');
    return {kind, m, w};
  }
  return {kind};
}

/** Map a slider reading to a valid half-range c. Range inputs snap to their step, so a slider
 *  whose maximum is the decimal 3.1416 can report a value just above π; clamp it into (0, π]. */
export function angleFromSlider(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) throw new RangeError('Slider value must be a finite number.');
  return Math.min(Math.max(v, 1e-6), Math.PI);
}

/** Latent components: weight, law of t, and the maps t -> (x, y). */
function components(model) {
  switch (model.kind) {
    case 'angle': return [{w: 1, law: {type: 'uniform', lo: -model.c, hi: model.c}, x: Math.sin, y: Math.cos}];
    case 'square': return [{w: 1, law: {type: 'uniform', lo: model.m - model.w, hi: model.m + model.w}, x: t => t, y: t => t * t}];
    case 'gauss-square': return [{w: 1, law: {type: 'normal'}, x: t => t, y: t => t * t}];
    case 'random-sign': return [
      {w: 0.5, law: {type: 'normal'}, x: t => t, y: t => t},
      {w: 0.5, law: {type: 'normal'}, x: t => t, y: t => -t}];
    default: return null;
  }
}

function lawMeasure(law, lo, hi) {
  if (hi <= lo) return 0;
  if (law.type === 'uniform') { const a = Math.max(lo, law.lo), b = Math.min(hi, law.hi); return b > a ? (b - a) / (law.hi - law.lo) : 0; }
  return normalCdf(hi) - normalCdf(lo);
}

/** t-values where x(t) or y(t) crosses an interval endpoint. */
function breakpoints(model, comp, A, B) {
  const pts = [];
  const add = (...v) => { for (const t of v) if (Number.isFinite(t)) pts.push(t); };
  if (model.kind === 'angle') {
    for (const v of A) if (Math.abs(v) <= 1) { const s = Math.asin(v); add(s, Math.PI - s, -Math.PI - s); }
    for (const v of B) if (Math.abs(v) <= 1) { const a = Math.acos(v); add(a, -a); }
  } else {
    add(...A);
    for (const v of B) {
      if (model.kind === 'random-sign') add(comp.y(1) > 0 ? v : -v);
      else if (v >= 0) add(Math.sqrt(v), -Math.sqrt(v));
    }
  }
  return pts;
}

function measureWhere(model, comp, A, B, test) {
  const law = comp.law;
  const lo = law.type === 'uniform' ? law.lo : -40, hi = law.type === 'uniform' ? law.hi : 40;
  const pts = [lo, hi, ...breakpoints(model, comp, A, B).filter(t => t > lo && t < hi)].sort((p, q) => p - q);
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    if (pts[i + 1] - pts[i] <= 0) continue;
    const mid = (pts[i] + pts[i + 1]) / 2;
    if (test(comp.x(mid), comp.y(mid))) total += lawMeasure(law, i === 0 && law.type === 'normal' ? -Infinity : pts[i], i + 2 === pts.length && law.type === 'normal' ? Infinity : pts[i + 1]);
  }
  return total;
}

function checkInterval(I, name) {
  if (!Array.isArray(I) || I.length !== 2 || !finite(I[0], I[1]) || I[0] > I[1]) throw new RangeError(`${name} must be [lower, upper] with lower <= upper.`);
}

/** Exact P(X in A), P(Y in B), P(X in A, Y in B) and the dependence gap. */
export function rectangleProbabilities(model, A, B) {
  checkInterval(A, 'A'); checkInterval(B, 'B');
  const inA = x => x >= A[0] && x <= A[1], inB = y => y >= B[0] && y <= B[1];
  let pA, pB, pAB;
  if (model.kind === 'independent') {
    const len = I => Math.max(0, Math.min(1, I[1]) - Math.max(-1, I[0])) / 2;
    pA = len(A); pB = len(B); pAB = pA * pB;
  } else {
    pA = 0; pB = 0; pAB = 0;
    for (const comp of components(model)) {
      pA += comp.w * measureWhere(model, comp, A, B, x => inA(x));
      pB += comp.w * measureWhere(model, comp, A, B, (_, y) => inB(y));
      pAB += comp.w * measureWhere(model, comp, A, B, (x, y) => inA(x) && inB(y));
    }
  }
  const clamp = p => Math.min(1, Math.max(0, p));
  pA = clamp(pA); pB = clamp(pB); pAB = clamp(pAB);
  return {pA, pB, pAB, product: pA * pB, gap: pAB - pA * pB};
}

/** Exact first and second moments (closed forms derived by hand; see tests for an independent quadrature check). */
export function moments(model) {
  let EX, EY, EX2, EY2, EXY;
  switch (model.kind) {
    case 'angle': { const c = model.c; EX = 0; EY = Math.sin(c) / c; EX2 = 0.5 - Math.sin(2 * c) / (4 * c); EY2 = 0.5 + Math.sin(2 * c) / (4 * c); EXY = 0; break; }
    case 'square': { const {m, w} = model; EX = m; EX2 = m * m + w * w / 3; EY = EX2; EXY = m ** 3 + m * w * w; EY2 = m ** 4 + 2 * m * m * w * w + w ** 4 / 5; break; }
    case 'gauss-square': EX = 0; EX2 = 1; EY = 1; EXY = 0; EY2 = 3; break;
    case 'random-sign': EX = 0; EX2 = 1; EY = 0; EY2 = 1; EXY = 0; break;
    default: EX = 0; EY = 0; EX2 = 1 / 3; EY2 = 1 / 3; EXY = 0;
  }
  const varX = EX2 - EX * EX, varY = EY2 - EY * EY, cov = EXY - EX * EY;
  const corr = varX > 0 && varY > 0 ? cov / Math.sqrt(varX * varY) : null;
  return {EX, EY, varX, varY, cov: Math.abs(cov) < 1e-15 ? 0 : cov, corr: corr != null && Math.abs(corr) < 1e-15 ? 0 : corr};
}

/** E[g(X, Y)] by composite Simpson quadrature over the latent variable (independent of the closed forms). */
export function expectation(model, g, n = 4000) {
  if (!Number.isInteger(n) || n < 10 || n % 2) throw new RangeError('n must be an even integer >= 10.');
  if (model.kind === 'independent') {
    // Two-dimensional Simpson over [-1,1]^2 with density 1/4.
    const m = 200, h = 2 / m, wts = i => (i === 0 || i === m ? 1 : i % 2 ? 4 : 2);
    let s = 0;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) s += wts(i) * wts(j) * g(-1 + i * h, -1 + j * h);
    return s * (h / 3) * (h / 3) / 4;
  }
  let total = 0;
  for (const comp of components(model)) {
    const {law} = comp;
    const lo = law.type === 'uniform' ? law.lo : -12, hi = law.type === 'uniform' ? law.hi : 12;
    const dens = law.type === 'uniform' ? () => 1 / (law.hi - law.lo) : normalPdf;
    const h = (hi - lo) / n;
    let s = 0;
    for (let i = 0; i <= n; i++) { const t = lo + i * h; s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * g(comp.x(t), comp.y(t)) * dens(t); }
    total += comp.w * s * h / 3;
  }
  return total;
}

/** Ranges of X and Y (for plotting and witness search). */
export function supportBox(model) {
  switch (model.kind) {
    case 'angle': { const c = model.c; return {x: [-Math.sin(Math.min(c, Math.PI / 2)), Math.sin(Math.min(c, Math.PI / 2))], y: [Math.cos(c), 1]}; }
    case 'square': { const {m, w} = model, lo = m - w, hi = m + w; return {x: [lo, hi], y: [lo <= 0 && hi >= 0 ? 0 : Math.min(lo * lo, hi * hi), Math.max(lo * lo, hi * hi)]}; }
    case 'gauss-square': return {x: [-4, 4], y: [0, 9]};
    case 'random-sign': return {x: [-4, 4], y: [-4, 4]};
    default: return {x: [-1, 1], y: [-1, 1]};
  }
}

/** E[Y | X = x], or null outside the support. For functional models this averages over all preimages of x. */
export function conditionalMean(model, x) {
  if (!finite(x)) throw new RangeError('x must be finite.');
  switch (model.kind) {
    case 'angle': {
      if (Math.abs(x) > 1) return null;
      const s = Math.asin(x);
      // Solutions of sin t = x in [-pi, pi]: s = asin x, plus pi - s (x >= 0) or -pi - s (x <= 0).
      // Each preimage carries density (1/2c)/|cos t|, and |cos| is the same at both, so they are equally likely.
      const other = x >= 0 ? Math.PI - s : -Math.PI - s;
      const pre = [s, other].filter((t, i) => Math.abs(t) <= model.c + 1e-12 && !(i === 1 && Math.abs(other - s) < 1e-12));
      if (!pre.length) return null;
      return pre.reduce((a, t) => a + Math.cos(t), 0) / pre.length;
    }
    case 'square': return x < model.m - model.w || x > model.m + model.w ? null : x * x;
    case 'gauss-square': return x * x;
    case 'random-sign': return 0;
    default: return Math.abs(x) <= 1 ? 0 : null;
  }
}

/** Best linear (affine) predictor of Y from X and its mean-square error, versus the conditional-mean error. */
export function predictorComparison(model) {
  const mo = moments(model);
  const slope = mo.varX > 0 ? mo.cov / mo.varX : 0;
  const intercept = mo.EY - slope * mo.EX;
  const linearMse = mo.varY - (mo.varX > 0 ? mo.cov * mo.cov / mo.varX : 0);
  const conditionalMse = expectation(model, (x, y) => { const g = conditionalMean(model, x) ?? 0; return (y - g) ** 2; });
  return {slope, intercept, linearMse, conditionalMse: Math.max(0, conditionalMse)};
}

/** Cov(X², Y²): a nonlinear statistic that vanishes under independence. */
export function squaresCovariance(model) {
  return expectation(model, (x, y) => x * x * y * y) - expectation(model, x => x * x) * expectation(model, (_, y) => y * y);
}

/** Search a grid of rectangles for the largest |P(A×B) − P(A)P(B)|. */
export function findWitness(model, gridSize = 9) {
  if (!Number.isInteger(gridSize) || gridSize < 3 || gridSize > 25) throw new RangeError('gridSize must be 3..25.');
  const box = supportBox(model);
  const grid = ([lo, hi]) => Array.from({length: gridSize}, (_, i) => +(lo + (hi - lo) * i / (gridSize - 1)).toFixed(6));
  const gx = grid(box.x), gy = grid(box.y);
  let best = {gap: 0, A: [gx[0], gx[gridSize - 1]], B: [gy[0], gy[gridSize - 1]]};
  for (let i = 0; i < gridSize; i++) for (let j = i + 1; j < gridSize; j++) for (let k = 0; k < gridSize; k++) for (let l = k + 1; l < gridSize; l++) {
    const A = [gx[i], gx[j]], B = [gy[k], gy[l]];
    const r = rectangleProbabilities(model, A, B);
    if (Math.abs(r.gap) > Math.abs(best.gap) + 1e-12) best = {gap: r.gap, A, B, ...r};
  }
  return best;
}

/** Seeded samples (x, y). */
export function sample(model, count = 600, seed = 14) {
  if (!Number.isInteger(count) || count < 2 || count > 250000) throw new RangeError('Sample count must be 2..250000.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const u = createUniform(seed), z = createNormal((seed ^ 0x5bd1e995) >>> 0);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (model.kind === 'independent') { out.push([2 * u() - 1, 2 * u() - 1]); continue; }
    const comps = components(model);
    const comp = comps.length === 1 || u() < comps[0].w ? comps[0] : comps[1];
    const t = comp.law.type === 'uniform' ? comp.law.lo + (comp.law.hi - comp.law.lo) * u() : z();
    out.push([comp.x(t), comp.y(t)]);
  }
  return out;
}

/** Sample correlation, or null when a sample variance is zero. */
export function sampleCorrelation(points) {
  const n = points.length;
  if (n < 2) return null;
  let mx = 0, my = 0;
  for (const [x, y] of points) { mx += x; my += y; }
  mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of points) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx < 1e-24 || syy < 1e-24 ? null : sxy / Math.sqrt(sxx * syy);
}

/** Step-through: independence ⇒ uncorrelated, and why the converse fails, using the current model and rectangle. */
export function derivationSteps(model, A, B) {
  const mo = moments(model), r = rectangleProbabilities(model, A, B), f = v => (Math.abs(v) < 5e-7 ? 0 : v).toFixed(4);
  const I = ([a, b]) => `[${(+a.toFixed(3))}, ${(+b.toFixed(3))}]`;
  return [
    {title: 'Independence means every pair of events factorizes', formula: 'X ⫫ Y  ⇔  P(X ∈ A, Y ∈ B) = P(X ∈ A)·P(Y ∈ B) for all Borel A, B',
      detail: 'Equivalently, the joint CDF or the joint characteristic function factors into the marginals. One failing pair of events is enough to prove dependence.'},
    {title: 'Independence ⇒ uncorrelated (finite variances)', formula: 'Cov[X,Y] = E[(X − μX)(Y − μY)] = E[X − μX]·E[Y − μY] = 0·0 = 0',
      detail: 'X − μX and Y − μY are measurable functions of independent variables, so they are independent and the expectation of their product factors.'},
    {title: 'This model is uncorrelated?', formula: `Cov[X,Y] = ${f(mo.cov)}${mo.corr == null ? '' : `,  ρ = ${f(mo.corr)}`}`,
      detail: mo.cov === 0 ? 'Yes: covariance measures only the best straight-line fit, and here that line is flat.' : 'No: this model is correlated, so it is also dependent (the contrapositive of step 2).'},
    {title: 'Test one rectangle', formula: `A = ${I(A)}, B = ${I(B)}:  P(A∩B) = ${f(r.pAB)},  P(A)·P(B) = ${f(r.pA)} × ${f(r.pB)} = ${f(r.product)}`,
      detail: Math.abs(r.gap) > GAP_TOL ? `The joint probability differs from the product by ${f(r.gap)}, so X and Y are dependent.` : 'This rectangle factorizes. That alone does not prove independence: try another rectangle or press “Find a witness”.'},
    {title: 'So the converse fails', formula: 'X ⊥ Y  ⇏  X ⫫ Y',
      detail: 'Zero covariance rules out only a linear trend. A nonlinear link (Y a function of X, or |Y| = |X|) can leave the covariance at exactly zero while making some events impossible together.'},
    {title: 'When the converse does hold', formula: '(X, Y) jointly Gaussian and Cov[X,Y] = 0  ⇒  X ⫫ Y',
      detail: 'For a jointly Gaussian pair the joint characteristic function depends only on the means and covariance matrix, so a diagonal covariance makes it factor. The random-sign model shows that two marginally Gaussian variables need not be jointly Gaussian.'},
  ];
}

/** Original practice: X ~ Uniform[-w, w], Y = X², A = [-a, a], B = [b, w²]. Answers in closed form. */
export function practiceProblem(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const u = createUniform(seed), pick = arr => arr[Math.floor(u() * arr.length)];
  const w = pick([1, 2]), a = pick([0.25, 0.5, 0.75]) * w, s = pick([0.25, 0.5, 0.75]) * w, b = s * s;
  // P(|X| <= a) = a/w;  P(X² >= b) = P(|X| >= √b) = 1 - √b/w;  joint: √b <= |X| <= a.
  const pA = a / w, pB = 1 - s / w, pAB = Math.max(0, a - s) / w;
  return {w, a, b, answers: {pA, pB, pAB, independent: Math.abs(pAB - pA * pB) < 1e-12}};
}

export function checkNumeric(expected, given) {
  const s = typeof given === 'string' ? given.trim() : '';
  if (!s) return false;
  let g = Number(s);
  if (/^-?\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test(s)) { const [p, q] = s.split('/').map(Number); g = q === 0 ? NaN : p / q; }
  return Number.isFinite(g) && Math.abs(g - expected) <= 0.005;
}

// ---- practice text, solution and grading (moved from the page controller) ----

const fmtPractice = (n, d = 4) => (n == null ? '—' : (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d));
const num = v => +v.toFixed(4);

/** Answer controls of the practice form, in grading order. */
export const PRACTICE_FIELDS = [
  { id: 'ans-pa', label: 'P(X ∈ A)' },
  { id: 'ans-pb', label: 'P(Y ∈ B)' },
  { id: 'ans-pab', label: 'P(X ∈ A, Y ∈ B)' },
  { id: 'ans-ind', label: 'Does this rectangle factor?', options: [['', 'Choose…'], ['yes', 'Yes'], ['no', 'No']] },
];

/** Plain-text prompt for practiceProblem(seed). */
export function problemText(p) {
  return `X ~ Uniform[−${p.w}, ${p.w}] and Y = X². Let A = [−${num(p.a)}, ${num(p.a)}] for X and B = [${num(p.b)}, ${p.w * p.w}] for Y. Find the three probabilities and decide whether this rectangle factors.`;
}

/** Worked solution, one plain-text step per entry. */
export function solutionText(p) {
  const A = p.answers, s = Math.sqrt(p.b);
  return [`P(X ∈ A) = 2·${num(p.a)} / ${2 * p.w} = ${fmtPractice(A.pA)}.`,
    `P(Y ∈ B) = P(|X| ≥ ${num(s)}) = 2·(${p.w} − ${num(s)}) / ${2 * p.w} = ${fmtPractice(A.pB)}.`,
    A.pAB > 0 ? `P(A∩B) = P(${num(s)} ≤ |X| ≤ ${num(p.a)}) = 2·(${num(p.a)} − ${num(s)}) / ${2 * p.w} = ${fmtPractice(A.pAB)}.` : `P(A∩B) = 0 because |X| ≤ ${num(p.a)} forces Y ≤ ${num(p.a * p.a)} < ${num(p.b)}.`,
    `Product P(A)P(B) = ${fmtPractice(A.pA * A.pB)} ${A.independent ? '=' : '≠'} ${fmtPractice(A.pAB)}, so the rectangle ${A.independent ? 'factors' : 'does not factor and X, Y are dependent'}. (Cov[X,Y] = E[X³] = 0 nevertheless.)`];
}

/** One boolean per PRACTICE_FIELDS entry: three probabilities through checkNumeric (0.005 absolute), then the yes/no select. */
export function grade(answers, raw) {
  return [checkNumeric(answers.pA, raw[0]), checkNumeric(answers.pB, raw[1]), checkNumeric(answers.pAB, raw[2]),
    raw[3] === (answers.independent ? 'yes' : 'no')];
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(p) {
  const A = p.answers;
  return [String(A.pA), String(A.pB), String(A.pAB), A.independent ? 'yes' : 'no'];
}
