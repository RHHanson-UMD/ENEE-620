// Per-figure checks, part A. Expected values come from the independent oracles below, not from site code.
// Each oracle is a small closed form or direct computation; the comment above it gives the derivation.

// ---------------------------------------------------------------- shared helpers

const MINUS = '−';
/** Fixed-point text with negative zero suppressed (|v| below half a unit in the last place shows as 0). */
const fixed = (v, d) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d);
/** Same, with the typographic minus sign used by most lesson pages. */
const fixedU = (v, d) => fixed(v, d).replace(/-/g, MINUS);
/** Parse every number in a readout (accepting the unicode minus). */
const nums = t => (String(t).replace(/−/g, '-').match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []).map(Number);
/** Matcher: the readout holds exactly `want.length` numbers, each within tol of the expected value. */
const near = (want, tol) => t => { const got = nums(t); return got.length === want.length && got.every((g, i) => Math.abs(g - want[i]) <= tol); };
const phi2 = (x, y) => Math.exp(-(x * x + y * y) / 2) / (2 * Math.PI); // standard bivariate normal density, independent components

// ---------------------------------------------------------------- change-of-variables

// Linear map Y = A X with X ~ N(0, I₂): det J_f = det A everywhere; the image of a square cell is a parallelogram with
// area |det A| · (cell area); the unique inverse branch gives f_Y(f(c)) = f_X(c) / |det A|.
// Defaults: cell corner (0.4, 0.2), width 0.3 → centre c = (0.55, 0.35). Input: a11 = 3, so A = [[3, 1], [0.5, 1]].
const cvA = [[3, 1], [0.5, 1]], cvDet = cvA[0][0] * cvA[1][1] - cvA[0][1] * cvA[1][0]; // 2.5
const cvDens = phi2(0.55, 0.35) / Math.abs(cvDet);
// ReLU of X ~ N(0, 1): Y = max(0, X) has one point mass at 0 with P(X ≤ 0) = 1/2.
const cvAtom = 0.5;

// ---------------------------------------------------------------- characteristic-functions

// Exponential(λ): φ(u) = λ/(λ − iu) = λ(λ + iu)/(λ² + u²). With λ = 1.5 and u = 2: (2.25 + 3i)/6.25 = 0.36 + 0.48i, |φ| = 0.6.
const cfLam = 1.5, cfU = 2, cfDen = cfLam ** 2 + cfU ** 2;
const cfRe = cfLam * cfLam / cfDen, cfIm = cfLam * cfU / cfDen, cfAbs = Math.hypot(cfRe, cfIm);
// Affine map: E[aX + b] = a E[X] + b = a/λ + b. With a = 2, b = 1: 2/1.5 + 1.
const cfAffMean = 2 / cfLam + 1;

// ---------------------------------------------------------------- conditional-expectation-identities

// Density law: f_Y(y) = 3y²/2 on [−1, 1], so E[Y] = E[Y³] = 0, E[Y²] = 3/5, E[Y⁴] = 3/7.
// Given Y = y, X₁ ~ Uniform[y, y + 1 + y²]: mean y + (1 + y²)/2, variance (1 + y²)²/12.
// within  = E[(1 + Y²)²]/12 = (1 + 2·3/5 + 3/7)/12
// between = var(Y + Y²/2) = E[Y²] + E[Y³] + E[Y⁴]/4 − (E[Y²]/2)²
// U ~ Uniform[0, 1] independent: E[U] = 1/2.
const ciEY2 = 3 / 5, ciEY4 = 3 / 7;
const ciWithin = (1 + 2 * ciEY2 + ciEY4) / 12, ciBetween = ciEY2 + ciEY4 / 4 - (ciEY2 / 2) ** 2, ciVar = ciWithin + ciBetween;

// ---------------------------------------------------------------- conditional-expectation-operator

// f(x, y) = x + y on the unit square: f_Y(y) = y + 1/2, ∫x f dx = 1/3 + y/2, so h(y) = (1/3 + y/2)/(y + 1/2).
// E[X] = ∫x(x + 1/2)dx = 1/3 + 1/4 = 7/12. P(X > t) = ∫_t^1 (x + 1/2)dx = (1 − t²)/2 + (1 − t)/2.
const ceH = y => (1 / 3 + y / 2) / (y + 1 / 2), ceEX = 7 / 12, ceTail = t => (1 - t * t) / 2 + (1 - t) / 2;

// ---------------------------------------------------------------- conditional-independence

// Collider preset (as stated in the page's model description): X ~ (0.5, 0.3, 0.2), Z ~ (0.4, 0.4, 0.2) independent,
// P(Y = k | x, z) = (7 − s, 3, 1 + s)[k]/11 with s = x + 2z. The input sets the weight of cell (x, y, z) = (0, 0, 0) to 1;
// the oracle renormalises and recomputes the Y marginal and the two factorization gaps.
function ckAnalyse(w) {
  const V = [0, 1, 2]; let tot = 0; for (const x of V) for (const y of V) for (const z of V) tot += w[x][y][z];
  const p = (x, y, z) => w[x][y][z] / tot, py = V.map(y => V.reduce((s, x) => s + V.reduce((t, z) => t + p(x, y, z), 0), 0));
  const px = V.map(x => V.reduce((s, y) => s + V.reduce((t, z) => t + p(x, y, z), 0), 0)), pz = V.map(z => V.reduce((s, x) => s + V.reduce((t, y) => t + p(x, y, z), 0), 0));
  let indep = 0, ci = 0;
  for (const x of V) for (const z of V) indep = Math.max(indep, Math.abs(V.reduce((s, y) => s + p(x, y, z), 0) - px[x] * pz[z]));
  for (const y of V) { const a = V.map(x => V.reduce((s, z) => s + p(x, y, z), 0) / py[y]), b = V.map(z => V.reduce((s, x) => s + p(x, y, z), 0) / py[y]); for (const x of V) for (const z of V) ci = Math.max(ci, Math.abs(p(x, y, z) / py[y] - a[x] * b[z])); }
  return { py, indep, ci };
}
const ckW = [0, 1, 2].map(x => [0, 1, 2].map(y => [0, 1, 2].map(z => { const s = x + 2 * z; return [0.5, 0.3, 0.2][x] * [0.4, 0.4, 0.2][z] * [7 - s, 3, 1 + s][y] / 11; })));
ckW[0][0][0] = 1;
const ckA = ckAnalyse(ckW);

// ---------------------------------------------------------------- conditional-probability-bayes

// Weights (3, 1, 4, 1, 5, 2, 6, 3) on ω₁…ω₈ with A = {ω₁, …, ω₄}; setting w₁ = 7 gives P(A) = (7 + 1 + 4 + 1)/(7 + 1 + 4 + 1 + 5 + 2 + 6 + 3).
const bwts = [7, 1, 4, 1, 5, 2, 6, 3], bPA = bwts.slice(0, 4).reduce((s, v) => s + v, 0) / bwts.reduce((s, v) => s + v, 0);
// n events: mutual independence needs every subset of size ≥ 2, i.e. 2ⁿ − n − 1 product rules; pairwise needs C(n, 2).
const bN = 5, bMutual = 2 ** bN - bN - 1, bPair = bN * (bN - 1) / 2;
// Pair law with P(E ∩ F) = P(E)P(F) + δ: the complements inherit gaps −δ (Eᶜ, F), −δ (E, Fᶜ) and +δ (Eᶜ, Fᶜ).
const bDelta = 0.05;
const bGap = { ef: bDelta, ecf: -bDelta, efc: -bDelta, ecfc: bDelta };

// ---------------------------------------------------------------- product-spaces

// E₂ ∩ E₅ᶜ, Eᵢ = {ωᵢ = a}, with every coordinate uniform on {a, b, c}. Independent trials: (1/3)(2/3) = 2/9. Dependent trials that
// repeat the previous value with probability 1/2: ω₅ = ω₂ when trials 3, 4, 5 all repeat (probability 1/8), otherwise
// ω₅ is a fresh uniform draw, so P(ω₅ ≠ a | ω₂ = a) = (7/8)(2/3) = 7/12 and P(E₂ ∩ E₅ᶜ) = (1/3)(7/12) = 7/36.
const psProd = 2 / 9, psSticky = 7 / 36;

// ---------------------------------------------------------------- conditioning-limits

// Uniform on the triangle 0 ≤ x ≤ y ≤ 1 (density 2): f_Y(y) = 2y, P(a ≤ Y ≤ b) = b² − a². Cell [y − ε, y + ε] with ε = 0.1.
// Given X = x the posterior of Y is uniform on [x, 1].
const clY = 0.7, clEps = 0.1, clA = clY - clEps, clB = clY + clEps;
const clMass = clB ** 2 - clA ** 2, clFy = 2 * clY, clX0 = 0.25;

// ---------------------------------------------------------------- convergence-modes

// Spike X_n = n^a 1{U < n^(−b)}: E|X_n|^ν = n^(aν − b), P(X_n ≠ 0) = n^(−b), critical ν* = b/a. At n = 10 000 with
// a = 1, b = 1.5, ν = 2: ν* = 1.5, aν − b = 0.5, moment 10⁴^0.5 = 100, tail 10⁴^(−1.5) = 10⁻⁶.
const spA = 1, spB = 1.5, spNu = 2, spN = 10000;

// ---------------------------------------------------------------- covariance-eigenbasis

// R = [[σ₁², ρσ₁σ₂], [ρσ₁σ₂, σ₂²]] with σ₁ = 2, σ₂ = 1, ρ = 0.3. Eigenvalues (tr ± √(tr² − 4 det))/2; principal axis angle
// θ = ½ atan2(2r₁₂, r₁₁ − r₂₂); density at the mean 1/(2π √det R).
function cov2(s1, s2, rho) {
  const a = s1 * s1, b = rho * s1 * s2, c = s2 * s2, tr = a + c, det = a * c - b * b, disc = Math.sqrt(tr * tr / 4 - det);
  return { l1: tr / 2 + disc, l2: tr / 2 - disc, det, theta: 0.5 * Math.atan2(2 * b, a - c) * 180 / Math.PI, dens: 1 / (2 * Math.PI * Math.sqrt(det)) };
}
const cvR = cov2(2, 1, 0.3);

// ---------------------------------------------------------------- discrete-continuous-laws

// Poisson(2.5) has an atom at 3 of mass e^(−2.5) 2.5³/3!; the density x e^(−x) at x = 3 is 3e^(−3) (and so is the CDF slope).
const dlP3 = Math.exp(-2.5) * 2.5 ** 3 / 6, dlF3 = 3 * Math.exp(-3);
// Cantor construction at level n: 2ⁿ pieces of total length (2/3)ⁿ carrying total mass 1, so the level-n density on
// the pieces is 1/(2/3)ⁿ = (3/2)ⁿ.
const dlN = 5, dlPieces = 2 ** dlN, dlLen = (2 / 3) ** dlN, dlHeight = 1 / dlLen;

// ---------------------------------------------------------------- distribution-functions

// Weibull shape 1.5 (scale 1): F(a) = 1 − exp(−a^1.5), continuous, so P(X < 1) = P(X ≤ 1) = 1 − 1/e and the jump is 0.
const dfF1 = 1 - Math.exp(-1);
// Atoms at 1/k with mass 2^(−k): masses above 1/n for n = 10² are k = 1…6 (2^(−6) = 0.0156 > 0.01 > 2^(−7)).
const dfN = 100, dfCount = Array.from({ length: 40 }, (_, i) => 2 ** -(i + 1)).filter(p => p > 1 / dfN).length;

// ---------------------------------------------------------------- expectation-simple-functions

// X = 0.5 with probability 0.25, else Uniform[1, 3]. Staircase X_n = ⌊2ⁿX⌋/2ⁿ (cap 2ⁿ not reached for n = 3).
// The atom is on the grid; on [1, 3] the rounding loss is uniform on [0, 2^(−n)), mean 2^(−n−1).
// E[X] = 0.25·0.5 + 0.75·2; E[X_3] = 0.25·0.5 + 0.75·(2 − 1/16); distinct values: the atom level + 2·2³ grid levels.
const esN = 3, esEX = 0.25 * 0.5 + 0.75 * 2, esEn = 0.25 * 0.5 + 0.75 * (2 - 2 ** -(esN + 1)), esVals = 1 + 2 * 2 ** esN, esBound = 4 ** esN + 1;

// ---------------------------------------------------------------- gaussian-conditioning

// Scalar zero-mean Gaussian pair: E[X | Y = y] = ρ(σX/σY)y, var = σX²(1 − ρ²), det R = σX²σY²(1 − ρ²).
const gc = { rho: 0.5, y: 2, sx: 2, sy: 1.5 };
const gcMean = gc.rho * gc.sx / gc.sy * gc.y, gcVar = gc.sx ** 2 * (1 - gc.rho ** 2), gcDet = gc.sx ** 2 * gc.sy ** 2 * (1 - gc.rho ** 2);

// ---------------------------------------------------------------- checks

export const FIGURES_A = {
  'visualizations/change-of-variables.html': [
    {
      name: 'linear map: det A, area ratio and f_Y at the image of the cell centre',
      readouts: ['#jac', '#ratio', '#pcell', '#d2', '#d2b'],
      input: [{ fill: '#a11', value: '3' }],
      expect: {
        '#jac': fixed(cvDet, 4),
        '#ratio': near([cvDet], 2e-4),
        '#d2': near([cvDens], 2e-4),
        '#d2b': fixed(cvDens, 4),
      },
      reset: [{ click: '#reset2' }],
    },
    {
      name: 'ReLU of a standard normal puts a point mass 1/2 at 0',
      readouts: ['#atoms', '#nbranch'],
      input: [{ select: '#transform', value: 'relu' }],
      expect: { '#atoms': `${fixed(cvAtom, 4)} (1)` },
      reset: [{ click: '#reset' }],
    },
  ],
  'visualizations/characteristic-functions.html': [
    {
      name: 'exponential CF at u = 2',
      readouts: ['#phi-u', '#phi-abs', '#phi-0'],
      input: [{ range: '#u', value: cfU }],
      expect: { '#phi-u': `${fixedU(cfRe, 3)} + ${fixedU(cfIm, 3)}i`, '#phi-abs': fixedU(cfAbs, 3), '#phi-0': '1.000' },
      reset: [{ click: 'section:has(#u) [data-reset]' }],
    },
    {
      name: 'affine map mean a/λ + b',
      readouts: ['#a-mean'],
      input: [{ range: '#aa', value: 2 }],
      expect: { '#a-mean': fixedU(cfAffMean, 3) },
      reset: [{ click: 'section:has(#aa) [data-reset]' }],
    },
  ],
  'visualizations/conditional-expectation-identities.html': [
    {
      name: 'density law: E[U] and the total-variance split of X₁',
      readouts: ['#ind-EU', '#tv-var', '#tv-within', '#tv-between'],
      input: [{ select: '#claw', value: 'density' }],
      expect: {
        '#ind-EU': near([0.5, 0.5], 2e-6),
        '#tv-var': near([ciVar], 2e-5),
        '#tv-within': near([ciWithin], 2e-5),
        '#tv-between': near([ciBetween], 2e-5),
      },
      reset: [{ click: 'section:has(#claw) [data-reset]' }],
    },
  ],
  'visualizations/conditional-expectation-operator.html': [
    {
      name: 'f(x, y) = x + y: h(0.5), E[X] and P(X > 0.5)',
      readouts: ['#c-hy', '#c-EX', '#p-avg'],
      input: [{ select: '#cmodel', value: 'plane' }, { range: '#cy', value: 0.5 }],
      expect: {
        '#c-hy': fixedU(ceH(0.5), 4),
        '#c-EX': fixedU(ceEX, 4),
        '#c-formula': 'h(y) = (1/3 + y/2)/(y + 1/2)',
        '#p-avg': near([ceTail(0.5)], 2e-4),
      },
      reset: [{ click: 'section:has(#cmodel) [data-reset]' }],
    },
  ],
  'visualizations/conditional-independence.html': [
    {
      name: 'editing one weight of the collider table breaks independence; reload restores it',
      readouts: ['#k-py', '#k-indep', '#k-ci', '#k-verdict'],
      input: [{ fill: '#w-0-0-0', value: '1' }],
      expect: {
        '#k-py': ckA.py.map(v => fixedU(v, 3)).join(', '),
        '#k-indep': `${fixedU(ckA.indep, 4)}: no`,
        '#k-ci': `${fixedU(ckA.ci, 4)}: no`,
        '#k-verdict': 'Neither factorization holds.',
      },
      reset: [{ click: '#kreset' }],
    },
  ],
  'visualizations/conditional-probability-bayes.html': [
    {
      name: 'conditioning on A after reweighting ω₁',
      readouts: ['#a-PA', '#a-total'],
      input: [{ fill: '#w-1', value: '7' }],
      expect: { '#a-PA': fixedU(bPA, 4), '#a-total': '1.000000' },
      reset: [{ click: 'section:has(#w-1) [data-reset]' }],
    },
    {
      name: 'counts of product rules and complement gaps under δ',
      readouts: ['#i-mutual', '#i-pair', '#c-ef', '#c-ecf', '#c-efc', '#c-ecfc'],
      input: [{ range: '#in', value: bN }, { range: '#idelta', value: bDelta }],
      expect: {
        '#i-mutual': String(bMutual), '#i-pair': String(bPair),
        '#c-ef': fixedU(bGap.ef, 4), '#c-ecf': fixedU(bGap.ecf, 4), '#c-efc': fixedU(bGap.efc, 4), '#c-ecfc': fixedU(bGap.ecfc, 4),
      },
      reset: [{ click: 'section:has(#in) [data-reset]' }],
    },
  ],
  'visualizations/product-spaces.html': [
    {
      name: 'E₂ ∩ E₅ᶜ under dependent trials: P(C) = 7/36 against the product 2/9',
      readouts: ['#p-event', '#p-prod', '#p-exact', '#p-verdict'],
      input: [{ select: '#pmod', value: 'sticky' }],
      expect: { '#p-event': '{ω : ω₂ = a, ω₅ ≠ a}', '#p-prod': fixed(psProd, 4), '#p-exact': fixed(psSticky, 4), '#p-verdict': 'different' },
      reset: [{ click: 'section:has(#pmod) [data-reset]' }],
    },
  ],
  'visualizations/conditioning-limits.html': [
    {
      name: 'triangle law: cell, P(Y ∈ cell), f_Y(y) and the posterior given X',
      readouts: ['#cellinfo', '#mass', '#fy', '#total-status'],
      input: [{ range: '#y', value: clY }, { range: '#x0', value: clX0 }],
      expect: {
        '#cellinfo': `[${fixed(clA, 3)}, ${fixed(clB, 3)}]`,
        '#mass': fixed(clMass, 4),
        '#fy': fixed(clFy, 4),
        '#total-status': `Posterior is uniform on [x, 1] = [${fixed(clX0, 2)}, 1].`,
      },
      reset: [{ click: '#reset' }],
    },
  ],
  'visualizations/convergence-modes.html': [
    {
      name: 'spike sequence: ν*, exponent gap, moment and tail at n = 10 000',
      readouts: ['#crit', '#gap', '#mom-n', '#tail-n'],
      input: [{ range: '#a', value: spA }],
      expect: {
        '#crit': fixed(spB / spA, 3),
        '#gap': fixed(spA * spNu - spB, 3),
        '#mom-n': fixed(spN ** (spA * spNu - spB), 4),
        '#tail-n': near([spN ** -spB], 1e-9),
      },
      reset: [{ click: '#spike-reset' }],
    },
  ],
  'visualizations/covariance-eigenbasis.html': [
    {
      name: 'eigenvalues, determinant, principal angle and peak density for ρ = 0.3',
      readouts: ['#eigs', '#rank', '#angle', '#density', '#coverage-theory'],
      input: [{ range: '#rho', value: 0.3 }],
      expect: {
        '#eigs': `${fixed(cvR.l1, 3)}, ${fixed(cvR.l2, 3)}`,
        '#rank': `2 / ${fixed(cvR.det, 3)}`,
        '#angle': t => { const g = nums(t); return t.endsWith('°') && g.length === 1 && (Math.abs(g[0] - cvR.theta) <= 0.05 || Math.abs(Math.abs(g[0] - cvR.theta) - 180) <= 0.05); },
        '#density': fixed(cvR.dens, 4),
        '#coverage-theory': fixed(1 - Math.exp(-2), 3),
      },
      reset: [{ click: '#reset' }],
    },
  ],
  'visualizations/discrete-continuous-laws.html': [
    {
      name: 'Poisson atom and x e^(−x) density at x = 3',
      readouts: ['#f-jump', '#f-p', '#f-slope', '#f-f'],
      input: [{ range: '#fx', value: 3 }],
      expect: { '#f-jump': fixedU(dlP3, 4), '#f-p': fixedU(dlP3, 4), '#f-slope': near([dlF3], 2e-4), '#f-f': fixedU(dlF3, 4) },
      reset: [{ click: 'section:has(#fx) [data-reset]' }],
    },
    {
      name: 'Cantor construction at level 5',
      readouts: ['#k-pieces', '#k-len', '#k-height'],
      input: [{ range: '#cn', value: dlN }],
      expect: { '#k-pieces': String(dlPieces), '#k-len': fixedU(dlLen, 4), '#k-height': fixedU(dlHeight, 2) },
      reset: [{ click: 'section:has(#cn) [data-reset]' }],
    },
  ],
  'visualizations/distribution-functions.html': [
    {
      name: 'Weibull CDF at a = 1 has no jump',
      readouts: ['#c-lt', '#c-le', '#c-jump'],
      input: [{ select: '#claw', value: 'weibull' }, { range: '#ca', value: 1 }],
      expect: { '#c-lt': fixedU(dfF1, 4), '#c-le': fixedU(dfF1, 4), '#c-jump': '0.0000' },
      reset: [{ click: 'section:has(#claw) [data-reset]' }],
    },
    {
      name: 'jumps larger than 1/100 for masses 2^(−k) at 1/k',
      readouts: ['#jn-value', '#j-count', '#j-bound', '#j-where'],
      input: [{ range: '#jn', value: 2 }],
      expect: {
        '#jn-value': String(dfN), '#j-count': String(dfCount), '#j-bound': `fewer than ${dfN}`,
        '#j-where': Array.from({ length: dfCount }, (_, i) => (i === 0 ? '1' : `1/${i + 1}`)).join(', '),
      },
      reset: [{ click: 'section:has(#jn) [data-reset]' }],
    },
  ],
  'visualizations/expectation-simple-functions.html': [
    {
      name: 'staircase expectation of the mixed law at n = 3',
      readouts: ['#en', '#ex', '#gap', '#nvals'],
      input: [{ range: '#n', value: esN }],
      expect: {
        '#en': fixedU(esEn, 4), '#ex': fixedU(esEX, 4), '#gap': fixedU(esEX - esEn, 4),
        '#nvals': `${esVals} (bound ${esBound})`,
      },
      reset: [{ click: 'section:has(#n) [data-reset]' }],
    },
  ],
  'visualizations/gaussian-conditioning.html': [
    {
      name: 'conditional mean, variance and covariance determinant',
      readouts: ['#estimate', '#variance', '#determinant', '#residual-correlation', '#status'],
      input: [{ range: '#rho', value: gc.rho }, { range: '#observed', value: gc.y }, { range: '#sigma-x', value: gc.sx }, { range: '#sigma-y', value: gc.sy }],
      expect: {
        '#estimate': fixed(gcMean, 3), '#variance': fixed(gcVar, 3), '#determinant': fixed(gcDet, 3),
        '#status': `Conditional X given Y = ${gc.y.toFixed(2)} is Gaussian with mean ${fixed(gcMean, 3)} and standard deviation ${fixed(Math.sqrt(gcVar), 3)}.`,
      },
      reset: [{ click: '#reset' }],
    },
  ],
};
