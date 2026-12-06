/** Pure engine: distributions of transformed random variables (change of variables).
 *
 *  Course grounding (Lectures 9–10): the derived measure P_Y(B) = P_X(f⁻¹(B)); the discrete
 *  case p_Y(y) = Σ_{x ∈ f⁻¹(y)} p_X(x); and, for a one-to-one map with C¹ inverse g = f⁻¹,
 *  f_Y(y) = f_X(g(y)) |det J_g(y)|.
 *  Supplemental (derived here, tested independently): when f is piecewise monotone the
 *  density is the sum of that formula over the inverse branches, and pieces on which f is
 *  constant create point masses instead of density.
 *
 *  One-dimensional transforms are described as pieces of the x-axis on which f is strictly
 *  increasing ('inc'), strictly decreasing ('dec') or constant ('const'). Exact probabilities
 *  come from measuring preimages with the law's CDF, independently of the density formula.
 *  No DOM access; deterministic given the arguments.
 */
import {createUniform, createNormal} from './prng.js';
import {normalCdf, NORMAL_CDF_MAX_ERROR} from './numerics.js';

const finite = (...v) => v.every(x => typeof x === 'number' && Number.isFinite(x));

/** Normal CDF Φ from the shared numerics.js (Abramowitz & Stegun 7.1.26 erf). NORMAL_CDF_MAX_ERROR,
 *  its largest |error| (half the erf bound), is re-exported unchanged. */
const Phi = normalCdf;
export {NORMAL_CDF_MAX_ERROR};

/** Upper bound on the probability outside law.window, which is all the pieces cover. Normal:
 *  2Φ(−12) ≤ 2φ(12)/12 (Mills ratio) < 3.6e-33. Exponential: e^(−40) < 4.3e-18 exactly. Uniform: 0.
 *  Every CDF, point mass and density integral therefore omits at most this much probability, far
 *  below the normal-CDF error above; for many-branch maps such as sin X it is the total mass of
 *  all inverse branches beyond the window. */
export function omittedProbability(law) {
  if (law.kind === 'normal') return 2 * Math.exp(-72) / (12 * Math.sqrt(2 * Math.PI));
  if (law.kind === 'exponential') return Math.exp(-40);
  return 0;
}

// ---------------------------------------------------------------- input laws (1-D)

export const LAW_KINDS = ['normal', 'uniform', 'exponential'];

export function makeLaw(spec = {}) {
  const kind = spec.kind;
  if (kind === 'normal') {
    const mu = spec.mu ?? 0, sigma = spec.sigma ?? 1;
    if (!finite(mu, sigma) || sigma <= 0 || sigma > 100 || Math.abs(mu) > 100) throw new RangeError('Normal law needs |μ| ≤ 100 and 0 < σ ≤ 100.');
    return {kind, mu, sigma,
      pdf: x => Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI)),
      cdf: x => Phi((x - mu) / sigma),
      support: [-Infinity, Infinity], window: [mu - 12 * sigma, mu + 12 * sigma]};
  }
  if (kind === 'uniform') {
    const a = spec.a ?? 0, b = spec.b ?? 1;
    if (!finite(a, b) || !(b > a) || Math.abs(a) > 100 || Math.abs(b) > 100) throw new RangeError('Uniform law needs a < b within ±100.');
    return {kind, a, b,
      pdf: x => (x >= a && x <= b ? 1 / (b - a) : 0),
      cdf: x => (x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)),
      support: [a, b], window: [a, b]};
  }
  if (kind === 'exponential') {
    const rate = spec.rate ?? 1;
    if (!finite(rate) || rate <= 0 || rate > 100) throw new RangeError('Exponential law needs 0 < rate ≤ 100.');
    return {kind, rate,
      pdf: x => (x < 0 ? 0 : rate * Math.exp(-rate * x)),
      cdf: x => (x <= 0 ? 0 : 1 - Math.exp(-rate * x)),
      support: [0, Infinity], window: [0, 40 / rate]};
  }
  throw new RangeError('Unknown input law.');
}

const prob = (law, lo, hi) => (hi > lo ? Math.max(0, law.cdf(hi) - law.cdf(lo)) : 0);

function lawSampler(law, seed) {
  const u = createUniform(seed), z = createNormal((seed ^ 0x2545f491) >>> 0);
  if (law.kind === 'normal') return () => law.mu + law.sigma * z();
  if (law.kind === 'uniform') return () => law.a + (law.b - law.a) * u();
  return () => -Math.log(1 - u()) / law.rate;
}

// ---------------------------------------------------------------- transforms (1-D)

export const TRANSFORM_KINDS = ['affine', 'exp', 'cube', 'square', 'abs', 'sine', 'relu', 'floor'];

/** A transform: forward map plus its piece decomposition over [L, H] (the law's window). */
export function makeTransform(spec = {}) {
  const kind = spec.kind;
  if (!TRANSFORM_KINDS.includes(kind)) throw new RangeError('Unknown transform.');
  if (kind === 'affine') {
    const a = spec.a ?? 2, b = spec.b ?? 0;
    if (!finite(a, b) || Math.abs(a) > 10 || Math.abs(b) > 10) throw new RangeError('Affine map needs |a|, |b| ≤ 10.');
    return {kind, a, b, f: x => a * x + b, label: `y = ${a}x ${b < 0 ? '−' : '+'} ${Math.abs(b)}`};
  }
  const labels = {exp: 'y = eˣ', cube: 'y = x³', square: 'y = x²', abs: 'y = |x|', sine: 'y = sin x', relu: 'y = max(0, x)', floor: 'y = ⌊x⌋'};
  const fwd = {exp: Math.exp, cube: x => x * x * x, square: x => x * x, abs: Math.abs, sine: Math.sin, relu: x => Math.max(0, x), floor: Math.floor};
  return {kind, f: fwd[kind], label: labels[kind]};
}

/** Monotone/constant pieces of f restricted to the interval [L, H]. */
export function pieces(T, L, H) {
  const out = [];
  const add = (lo, hi, p) => { const a = Math.max(lo, L), b = Math.min(hi, H); if (b > a) out.push({lo: a, hi: b, ...p}); };
  const sq = {inc: {kind: 'inc', inv: y => Math.sqrt(y), dinv: y => 0.5 / Math.sqrt(y)}, dec: {kind: 'dec', inv: y => -Math.sqrt(y), dinv: y => 0.5 / Math.sqrt(y)}};
  switch (T.kind) {
    case 'affine':
      if (T.a === 0) add(-Infinity, Infinity, {kind: 'const', value: T.b});
      else add(-Infinity, Infinity, {kind: T.a > 0 ? 'inc' : 'dec', inv: y => (y - T.b) / T.a, dinv: () => 1 / Math.abs(T.a)});
      break;
    case 'exp': add(-Infinity, Infinity, {kind: 'inc', inv: y => Math.log(y), dinv: y => 1 / y}); break;
    case 'cube': add(-Infinity, Infinity, {kind: 'inc', inv: Math.cbrt, dinv: y => 1 / (3 * Math.cbrt(y) ** 2)}); break;
    case 'square': add(-Infinity, 0, sq.dec); add(0, Infinity, sq.inc); break;
    case 'abs': add(-Infinity, 0, {kind: 'dec', inv: y => -y, dinv: () => 1}); add(0, Infinity, {kind: 'inc', inv: y => y, dinv: () => 1}); break;
    case 'relu': add(-Infinity, 0, {kind: 'const', value: 0}); add(0, Infinity, {kind: 'inc', inv: y => y, dinv: () => 1}); break;
    case 'sine': {
      // Monotone on [kπ − π/2, kπ + π/2]: increasing for even k, decreasing for odd k.
      const k0 = Math.floor((L + Math.PI / 2) / Math.PI), k1 = Math.ceil((H - Math.PI / 2) / Math.PI);
      if (k1 - k0 > 400) throw new RangeError('Too many sine branches; narrow the input law.');
      for (let k = k0; k <= k1; k++) {
        const even = k % 2 === 0, c = k * Math.PI;
        add(c - Math.PI / 2, c + Math.PI / 2, {kind: even ? 'inc' : 'dec', inv: y => (even ? c + Math.asin(y) : c - Math.asin(y)), dinv: y => 1 / Math.sqrt(1 - y * y)});
      }
      break;
    }
    case 'floor': {
      if (H - L > 400) throw new RangeError('Too many floor levels; narrow the input law.');
      for (let k = Math.floor(L); k < H; k++) add(k, k + 1, {kind: 'const', value: k});
      break;
    }
  }
  for (const p of out) {
    if (p.kind === 'const') { p.ylo = p.yhi = p.value; continue; }
    const fa = T.f(p.lo), fb = T.f(p.hi);
    [p.ylo, p.yhi] = p.kind === 'inc' ? [fa, fb] : [fb, fa];
  }
  return out;
}

/** Everything the page and tests need for one (law, transform) pair. */
export function model1(lawSpec, transformSpec) {
  const law = makeLaw(lawSpec), T = makeTransform(transformSpec);
  const ps = pieces(T, law.window[0], law.window[1]);
  return {law, T, pieces: ps, omitted: omittedProbability(law)};
}

/** Exact P(Y ≤ y) = Σ over pieces of P_X({x in piece : f(x) ≤ y}). */
export function cdfY(m, y) {
  let s = 0;
  for (const p of m.pieces) {
    if (p.kind === 'const') { if (p.value <= y) s += prob(m.law, p.lo, p.hi); continue; }
    if (y <= p.ylo) continue;
    if (y >= p.yhi) { s += prob(m.law, p.lo, p.hi); continue; }
    const x = p.inv(y);
    s += p.kind === 'inc' ? prob(m.law, p.lo, x) : prob(m.law, x, p.hi);
  }
  return Math.min(1, Math.max(0, s));
}

/** Inverse branches at y: [{x, dinv, contribution}] for every monotone piece whose range contains y. */
export function branchesAt(m, y) {
  const out = [];
  for (const p of m.pieces) {
    if (p.kind === 'const' || !(y > p.ylo && y < p.yhi)) continue;
    const x = p.inv(y), d = p.dinv(y);
    out.push({x, dinv: d, contribution: m.law.pdf(x) * d, kind: p.kind});
  }
  return out;
}

/** f_Y(y) = Σ_k f_X(g_k(y)) |g_k′(y)| (continuous part only; point masses are reported by atoms()). */
export function densityY(m, y) {
  return branchesAt(m, y).reduce((s, b) => s + b.contribution, 0);
}

/** Point masses from pieces where f is constant: [{y, p}], merged by value. */
export function atoms(m) {
  const map = new Map();
  for (const p of m.pieces) if (p.kind === 'const') map.set(p.value, (map.get(p.value) ?? 0) + prob(m.law, p.lo, p.hi));
  return [...map.entries()].filter(([, p]) => p > 0).map(([y, p]) => ({y, p})).sort((a, b) => a.y - b.y);
}

/** Range of Y over the law's window (for plotting). */
export function rangeY(m) {
  let lo = Infinity, hi = -Infinity;
  for (const p of m.pieces) { lo = Math.min(lo, p.ylo); hi = Math.max(hi, p.yhi); }
  return [lo, hi];
}

const GL = [[-0.9602898564975363, 0.1012285362903763], [-0.7966664774136267, 0.2223810344533745], [-0.5255324099163290, 0.3137066458778873], [-0.1834346424956498, 0.3626837833783620],
  [0.1834346424956498, 0.3626837833783620], [0.5255324099163290, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
function gaussLegendre(fn, a, b) { const h = (b - a) / 2, c = (a + b) / 2; return GL.reduce((s, [t, w]) => s + w * fn(c + h * t), 0) * h; }

/** ∫ f_Y dy over each branch's y-range. The range is split at the images of 64 evenly spaced
 *  x-points of the branch (only to place quadrature nodes where the mass is) and at y = 0, and
 *  each part is graded geometrically toward both ends so integrable singularities such as
 *  y^(−1/2), y^(−2/3) and (1 − y²)^(−1/2) are handled. The integrand is the density formula itself. */
const integralCache = new WeakMap();
export function densityIntegral(m) {
  if (integralCache.has(m)) return integralCache.get(m);
  let total = 0;
  for (const p of m.pieces) {
    if (p.kind === 'const' || !(p.yhi > p.ylo)) continue;
    if (!Number.isFinite(p.ylo) || !Number.isFinite(p.yhi)) throw new RangeError('Unbounded branch range.');
    const f = y => { const v = m.law.pdf(p.inv(y)) * p.dinv(y); return Number.isFinite(v) ? v : 0; }; // rounding at the very ends can leave the domain
    const nodes = new Set([p.ylo, p.yhi]);
    for (let i = 1; i < 64; i++) nodes.add(m.T.f(p.lo + (p.hi - p.lo) * i / 64));
    if (p.ylo < 0 && p.yhi > 0) nodes.add(0);
    const ys = [...nodes].filter(v => v >= p.ylo && v <= p.yhi).sort((u, v) => u - v);
    for (let i = 0; i + 1 < ys.length; i++) {
      const lo = ys[i], hi = ys[i + 1], mid = (lo + hi) / 2;
      if (!(hi > lo)) continue;
      const cuts = [lo];
      for (let k = 60; k >= 1; k--) cuts.push(lo + (mid - lo) * 2 ** -k);
      cuts.push(mid);
      for (let k = 1; k <= 60; k++) cuts.push(hi - (hi - mid) * 2 ** -k);
      cuts.push(hi);
      for (let j = 0; j + 1 < cuts.length; j++) total += gaussLegendre(f, cuts[j], cuts[j + 1]);
    }
  }
  integralCache.set(m, total);
  return total;
}

export function sample1(m, count, seed) {
  if (!Number.isInteger(count) || count < 2 || count > 200000) throw new RangeError('Sample count must be 2..200000.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const draw = lawSampler(m.law, seed), out = new Float64Array(count);
  for (let i = 0; i < count; i++) out[i] = m.T.f(draw());
  return out;
}

/** Kolmogorov–Smirnov distance between the empirical CDF of ys and the exact CDF. */
export function ksDistance(m, ys) {
  const s = Float64Array.from(ys).sort(), n = s.length, atomAt = new Set(atoms(m).map(a => a.y));
  let d = 0;
  for (let i = 0; i < n; i++) {
    if (i + 1 < n && s[i + 1] === s[i]) continue; // jump at an atom: compare after the last tied sample
    const F = cdfY(m, s[i]), Fm = atomAt.has(s[i]) ? cdfY(m, s[i] - 1e-12 * Math.max(1, Math.abs(s[i]))) : F; // F(y−) = F(y) away from point masses
    let j = i; while (j > 0 && s[j - 1] === s[i]) j--;
    d = Math.max(d, Math.abs((i + 1) / n - F), Math.abs(j / n - Fm));
  }
  return d;
}

/** Probability conservation for a small target interval [y, y + dy]: P(Y in it) equals the sum
 *  of P(X in each preimage interval). */
export function conservation(m, y, dy) {
  const pY = cdfY(m, y + dy) - cdfY(m, y);
  const pre = [];
  for (const p of m.pieces) {
    if (p.kind === 'const') { if (p.value > y && p.value <= y + dy) pre.push({lo: p.lo, hi: p.hi, p: prob(m.law, p.lo, p.hi), kind: 'const'}); continue; }
    const a = Math.max(y, p.ylo), b = Math.min(y + dy, p.yhi);
    if (!(b > a)) continue;
    const xa = p.inv(a), xb = p.inv(b), lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    pre.push({lo, hi, p: prob(m.law, lo, hi), kind: p.kind});
  }
  return {pY, preimages: pre, pX: pre.reduce((s, q) => s + q.p, 0)};
}

// ---------------------------------------------------------------- two dimensions

export const LAW2_KINDS = ['normal2', 'square2'];
export const TRANSFORM2_KINDS = ['linear', 'polar', 'fold'];

export function makeLaw2(kind) {
  if (kind === 'normal2') return {kind, pdf: ([a, b]) => Math.exp(-0.5 * (a * a + b * b)) / (2 * Math.PI), box: [[-4, 4], [-4, 4]]};
  if (kind === 'square2') return {kind, pdf: ([a, b]) => (Math.abs(a) <= 1 && Math.abs(b) <= 1 ? 0.25 : 0), box: [[-1, 1], [-1, 1]]};
  throw new RangeError('Unknown two-dimensional law.');
}

const det2 = M => M[0][0] * M[1][1] - M[0][1] * M[1][0];

/** Two-dimensional transforms with forward map, Jacobian determinant of f, and inverse branches. */
export function makeTransform2(spec = {}) {
  const kind = spec.kind;
  if (kind === 'linear') {
    const A = spec.A ?? [[2, 1], [0.5, 1]];
    if (!A.flat().every(v => finite(v) && Math.abs(v) <= 10)) throw new RangeError('Matrix entries must be finite and within ±10.');
    const d = det2(A), singular = Math.abs(d) < 1e-12;
    return {kind, A, det: d, singular,
      f: ([a, b]) => [A[0][0] * a + A[0][1] * b, A[1][0] * a + A[1][1] * b],
      detJf: () => d,
      branches: y => (singular ? [] : [{x: [(A[1][1] * y[0] - A[0][1] * y[1]) / d, (-A[1][0] * y[0] + A[0][0] * y[1]) / d], absDetJg: 1 / Math.abs(d)}]),
      label: `Y = A X, det A = ${+d.toFixed(4)}`};
  }
  if (kind === 'polar') {
    return {kind, singular: false,
      f: ([a, b]) => [Math.hypot(a, b), Math.atan2(b, a)],
      detJf: ([a, b]) => 1 / Math.hypot(a, b),
      branches: ([r, t]) => (r > 0 && t > -Math.PI && t <= Math.PI ? [{x: [r * Math.cos(t), r * Math.sin(t)], absDetJg: r}] : []),
      label: '(R, Θ) = (√(X₁² + X₂²), atan2(X₂, X₁))'};
  }
  if (kind === 'fold') {
    return {kind, singular: false,
      f: ([a, b]) => [a * a, b],
      detJf: ([a]) => 2 * a,
      branches: ([u, v]) => (u > 0 ? [{x: [Math.sqrt(u), v], absDetJg: 0.5 / Math.sqrt(u)}, {x: [-Math.sqrt(u), v], absDetJg: 0.5 / Math.sqrt(u)}] : []),
      label: '(Y₁, Y₂) = (X₁², X₂)'};
  }
  throw new RangeError('Unknown two-dimensional transform.');
}

/** f_Y(y) = Σ_k f_X(g_k(y)) |det J_{g_k}(y)|, or null when no density exists (singular linear map). */
export function densityY2(law, T, y) {
  if (T.singular) return null;
  return T.branches(y).reduce((s, b) => s + law.pdf(b.x) * b.absDetJg, 0);
}

/** Central-difference Jacobian of the forward map (independent check of detJf). */
export function numericDetJf(T, x, h = 1e-6) {
  const fx1 = T.f([x[0] + h, x[1]]), fx0 = T.f([x[0] - h, x[1]]), fy1 = T.f([x[0], x[1] + h]), fy0 = T.f([x[0], x[1] - h]);
  return det2([[(fx1[0] - fx0[0]) / (2 * h), (fy1[0] - fy0[0]) / (2 * h)], [(fx1[1] - fx0[1]) / (2 * h), (fy1[1] - fy0[1]) / (2 * h)]]);
}

/** Image of the boundary of the cell [x0, x0+w] × [y0, y0+w] (polygon of 4·n points) and its area. */
export function cellImage(T, [x0, y0], w, n = 24) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([x0 + w * i / n, y0]);
  for (let i = 0; i < n; i++) pts.push([x0 + w, y0 + w * i / n]);
  for (let i = 0; i < n; i++) pts.push([x0 + w - w * i / n, y0 + w]);
  for (let i = 0; i < n; i++) pts.push([x0, y0 + w - w * i / n]);
  const img = pts.map(T.f);
  let a = 0;
  for (let i = 0; i < img.length; i++) { const p = img[i], q = img[(i + 1) % img.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return {polygon: img, area: Math.abs(a) / 2};
}

/** Probability that X lies in an axis-aligned cell. */
export function cellProbability(law, [x0, y0], w) {
  if (law.kind === 'square2') {
    const len = (a, b) => Math.max(0, Math.min(b, 1) - Math.max(a, -1)) / 2;
    return len(x0, x0 + w) * len(y0, y0 + w);
  }
  return (Phi(x0 + w) - Phi(x0)) * (Phi(y0 + w) - Phi(y0));
}

export function sample2(lawKind, count, seed) {
  if (!Number.isInteger(count) || count < 2 || count > 200000) throw new RangeError('Sample count must be 2..200000.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const out = [];
  if (lawKind === 'normal2') { const z = createNormal(seed); for (let i = 0; i < count; i++) out.push([z(), z()]); }
  else if (lawKind === 'square2') { const u = createUniform(seed); for (let i = 0; i < count; i++) out.push([2 * u() - 1, 2 * u() - 1]); }
  else throw new RangeError('Unknown two-dimensional law.');
  return out;
}

/** Mapped grid lines of the input box, for drawing how the transform bends coordinates. */
export function mappedGrid(T, box, lines = 9, n = 60) {
  const out = [];
  const [[x0, x1], [y0, y1]] = box;
  for (let i = 0; i < lines; i++) {
    const xv = x0 + (x1 - x0) * i / (lines - 1), yv = y0 + (y1 - y0) * i / (lines - 1);
    out.push(Array.from({length: n + 1}, (_, k) => T.f([xv, y0 + (y1 - y0) * k / n])));
    out.push(Array.from({length: n + 1}, (_, k) => T.f([x0 + (x1 - x0) * k / n, yv])));
  }
  return out;
}

// ---------------------------------------------------------------- teaching helpers

const f4 = v => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4);

export function derivationSteps(m, y, dy = 0.05) {
  const br = branchesAt(m, y), at = atoms(m), c = conservation(m, y, dy);
  return [
    {title: 'Probability moves with the points', formula: 'P_Y(B) = P(f(X) ∈ B) = P_X(f⁻¹(B))',
      detail: 'Y = f(X) has a law determined by the law of X and the map f: the probability of any set B of y-values is the probability of its preimage.'},
    {title: 'Conservation on a small interval', formula: `B = [${f4(y)}, ${f4(y + dy)}]:  P(Y ∈ B) = ${f4(c.pY)},  Σ P(X ∈ preimage) = ${f4(c.pX)}  (${c.preimages.length} preimage interval${c.preimages.length === 1 ? '' : 's'})`,
      detail: 'Each monotone piece of f maps one x-interval onto B; the probabilities of those intervals add up to P(Y ∈ B).'},
    {title: 'One monotone branch: the Jacobian factor', formula: 'f_Y(y) = f_X(g(y)) · |g′(y)|,   g = f⁻¹ on the branch',
      detail: 'Differentiate F_Y(y) = P(X ≤ g(y)) (increasing f) or 1 − P(X ≤ g(y)) (decreasing f) with Leibniz’s rule; the absolute value covers both cases. In n dimensions |g′| becomes |det J_g|.'},
    {title: 'Several branches add', formula: br.length ? `f_Y(${f4(y)}) = ${br.slice(0, br.length > 4 ? 3 : 4).map(b => `f_X(${f4(b.x)})·${f4(b.dinv)}`).join(' + ')}${br.length > 4 ? ` + … (${br.length} branches in all)` : ''} = ${f4(densityY(m, y))}` : `No inverse branch reaches y = ${f4(y)}: f_Y(${f4(y)}) = 0`,
      detail: 'When f is not one-to-one, the preimage of a small interval is several small intervals. Their contributions add. (The lecture handles Y = X² through the CDF; this sum is the same result written per branch.)'},
    {title: 'Flat pieces make point masses', formula: at.length ? at.map(a => `P(Y = ${+a.y.toFixed(4)}) = ${f4(a.p)}`).slice(0, 4).join(',  ') + (at.length > 4 ? ', …' : '') : 'No flat pieces: Y has no point masses',
      detail: 'If f is constant on an interval of positive probability, Y takes that value with positive probability. No density formula can describe that mass; the CDF jumps instead.'},
    {title: 'Total probability is conserved', formula: `∫ f_Y(y) dy + Σ P(Y = y_j) = ${f4(densityIntegral(m) + at.reduce((s, a) => s + a.p, 0))}`,
      detail: 'Density plus point masses must account for all of the probability carried by X. A missing branch or a missing |·| shows up here immediately.'},
  ];
}

/** Practice: X ~ Uniform[−a, b], Y = X². Densities by hand from the branch formula. */
export function practiceProblem(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const u = createUniform(seed), pick = arr => arr[Math.floor(u() * arr.length)];
  const a = pick([1, 2]), b = a + pick([1, 2]), L = a + b; // b > a, so both the two-branch and one-branch regions exist
  const yIn = pick([0.25, 0.5]) * a * a, yOut = pick([0.5, 0.75]) * (b * b - a * a) + a * a, yC = pick([1, 2, 3]) * a * a / 4;
  // f_Y(y) = (1/L)/√y for 0 < y < a² (two branches), (1/L)/(2√y) for a² < y < b² (one branch).
  const m = model1({kind: 'uniform', a: -a, b}, {kind: 'square'});
  return {a, b, yIn, yOut, yC, answers: {
    branchesIn: 2, densityIn: 1 / (L * Math.sqrt(yIn)), densityOut: 1 / (2 * L * Math.sqrt(yOut)),
    cdf: 2 * Math.sqrt(yC) / L, engine: {densityIn: densityY(m, yIn), densityOut: densityY(m, yOut), cdf: cdfY(m, yC)}}};
}

export function checkNumeric(expected, given, tol = 0.005) {
  const s = typeof given === 'string' ? given.trim() : '';
  if (!s) return false;
  let g = Number(s);
  const frac = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) g = Number(frac[2]) === 0 ? NaN : Number(frac[1]) / Number(frac[2]);
  return Number.isFinite(g) && Math.abs(g - expected) <= (expected === 0 ? 1e-9 : tol * Math.abs(expected)); // relative, as the page promises
}

// ---- practice text, solution and grading (moved from the page controller) ----

const fmtPractice = (v, d = 4) => (!Number.isFinite(v) ? (v > 0 ? '∞' : '—') : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));

/** Answer controls of the practice form, in grading order. */
export const PRACTICE_FIELDS = [
  { id: 'ans-nb', label: 'Branches at the first y' },
  { id: 'ans-in', label: 'f_Y at the first y' },
  { id: 'ans-out', label: 'f_Y at the second y' },
  { id: 'ans-cdf', label: 'P(Y ≤ third y)' },
];

/** Plain-text prompt for practiceProblem(seed). */
export function problemText(P) {
  const {a, b, yIn, yOut, yC} = P;
  return `X is uniform on [−${a}, ${b}] and Y = X². Find the number of inverse branches and f_Y at y = ${+yIn.toFixed(4)}, then f_Y at y = ${+yOut.toFixed(4)}, then P(Y ≤ ${+yC.toFixed(4)}).`;
}

/** Worked solution, one plain-text step per entry. */
export function solutionText(P) {
  const {a, b, yIn, yOut, yC, answers: A} = P, L = a + b;
  return [
    `f_X = 1/${L} on [−${a}, ${b}]. Y ranges over [0, ${b * b}].`,
    `y = ${+yIn.toFixed(4)} < a² = ${a * a}: both branches ±√y lie in [−${a}, ${b}], so 2 branches and f_Y = 2 · (1/${L}) · 1/(2√y) = 1/(${L}√y) = ${fmtPractice(A.densityIn)}.`,
    `y = ${+yOut.toFixed(4)} is between a² = ${a * a} and b² = ${b * b}: only x = √y is in the support, so f_Y = (1/${L}) · 1/(2√y) = ${fmtPractice(A.densityOut)}.`,
    `P(Y ≤ ${+yC.toFixed(4)}) = P(−√y ≤ X ≤ √y) = 2√y/${L} = ${fmtPractice(A.cdf)}.`,
    `Cross-check with the engine: ${fmtPractice(A.engine.densityIn)}, ${fmtPractice(A.engine.densityOut)}, ${fmtPractice(A.engine.cdf)}.`,
  ];
}

/** One boolean per PRACTICE_FIELDS entry: the branch count to 1e-9, the rest to 0.5% relative. */
export function grade(answers, raw) {
  return [checkNumeric(answers.branchesIn, raw[0], 1e-9), checkNumeric(answers.densityIn, raw[1]),
    checkNumeric(answers.densityOut, raw[2]), checkNumeric(answers.cdf, raw[3])];
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(P) {
  const A = P.answers;
  return [A.branchesIn, A.densityIn, A.densityOut, A.cdf].map(String);
}
