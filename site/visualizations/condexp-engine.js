/** E[X | Y] as an operator: h(y) = E[X | Y = y] for discrete and density models, the random variable h(Y), conditional
 *  probability as E[1_A | Y], essential uniqueness, and the vector case. Original joint laws for ENEE 620 Lectures 16–17.
 *  Pure functions, no DOM.
 *
 *  Conventions: F(x) = P(X < x), as in the lectures (left-continuous). The event in section 02 is A = {X > t}.
 */
import { erfc } from './tail-engine.js';
import { createUniform, createNormal } from './prng.js';

export const Phi = x => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * erfc(-x / Math.SQRT2));

// ---------------------------------------------------------------- the models

/** Joint pmf table: rows y = 0, 1, 2; columns x = 0, 1, 2, 3; entries are counts out of 24. */
export const TABLE = { xs: [0, 1, 2, 3], ys: [0, 1, 2], counts: [[3, 2, 1, 0], [1, 3, 3, 1], [0, 1, 4, 5]], total: 24 };
const WAVE = { amp: 1.2, sd: 0.3 };
export const MODELS = {
  table: {
    label: 'Discrete: a joint table on x ∈ {0, 1, 2, 3}, y ∈ {0, 1, 2} (counts out of 24)', discrete: true, yRange: [0, 2], xRange: [0, 3],
    pY: y => { const i = TABLE.ys.indexOf(y); return i < 0 ? 0 : TABLE.counts[i].reduce((a, b) => a + b, 0) / TABLE.total; },
    h: y => { const i = TABLE.ys.indexOf(y); if (i < 0) return NaN; const r = TABLE.counts[i], s = r.reduce((a, b) => a + b, 0); return r.reduce((a, c, j) => a + c * TABLE.xs[j], 0) / s; },
    tail: (t, y) => { const i = TABLE.ys.indexOf(y); if (i < 0) return NaN; const r = TABLE.counts[i], s = r.reduce((a, b) => a + b, 0); return r.reduce((a, c, j) => a + (TABLE.xs[j] > t ? c : 0), 0) / s; },
    EX: 40 / 24,
    sample(rand) { let u = rand() * TABLE.total; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { u -= TABLE.counts[i][j]; if (u < 0) return [TABLE.xs[j], TABLE.ys[i]]; } return [3, 2]; },
  },
  plane: {
    label: 'Density: f(x, y) = x + y on the unit square', discrete: false, yRange: [0, 1], xRange: [0, 1],
    fY: y => (y >= 0 && y <= 1 ? y + 0.5 : 0),
    cdfY: y => (y <= 0 ? 0 : y >= 1 ? 1 : y * y / 2 + y / 2),
    h: y => (1 / 3 + y / 2) / (y + 0.5),
    tail: (t, y) => { const s = Math.min(1, Math.max(0, t)); return ((1 - s * s) / 2 + y * (1 - s)) / (y + 0.5); },
    EX: 7 / 12,
    sample(rand) { for (;;) { const x = rand(), y = rand(); if (2 * rand() < x + y) return [x, y]; } },
  },
  wave: {
    label: 'Density: Y uniform on [−1, 1], X given Y = y normal with mean 1.2 sin(πy) and sd 0.3', discrete: false, yRange: [-1, 1], xRange: [-2.2, 2.2],
    fY: y => (Math.abs(y) <= 1 ? 0.5 : 0),
    cdfY: y => Math.min(1, Math.max(0, (y + 1) / 2)),
    h: y => WAVE.amp * Math.sin(Math.PI * y),
    tail: (t, y) => 1 - Phi((t - WAVE.amp * Math.sin(Math.PI * y)) / WAVE.sd),
    EX: 0,
    sample(rand, normal) { const y = 2 * rand() - 1; return [WAVE.amp * Math.sin(Math.PI * y) + WAVE.sd * normal(), y]; },
  },
};
export function samples(key, n, seed) { const rand = createUniform(seed), normal = createNormal((seed ^ 0x5bd1e995) >>> 0), M = MODELS[key]; return Array.from({ length: n }, () => M.sample(rand, normal)); }

// ---------------------------------------------------------------- exact moments

/** E[g(Y)] exactly (sum) or by composite Simpson quadrature (2000 panels). */
export function expectY(key, g) {
  const M = MODELS[key];
  if (M.discrete) return TABLE.ys.reduce((a, y) => a + M.pY(y) * g(y), 0);
  const [a, b] = M.yRange, n = 2000, h = (b - a) / n; let s = 0;
  for (let i = 0; i <= n; i++) { const y = a + i * h, w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; s += w * M.fY(y) * g(y); }
  return (s * h) / 3;
}
/** h(y) for the plane model by direct quadrature of ∫x f(x, y)dx / ∫f(x, y)dx (an independent check of the closed form). */
export function planeQuadrature(y, n = 400) { let num = 0, den = 0; for (let i = 0; i <= n; i++) { const x = i / n, w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; num += w * x * (x + y); den += w * (x + y); } return num / den; }
/** Binned estimate: in each of B equal y-bins (or each atom), the sample mean of X against the sample mean of h(Y). */
export function binned(key, xs, B = 20) {
  const M = MODELS[key], [a, b] = M.yRange, bins = M.discrete ? TABLE.ys.map(y => ({ y, sx: 0, sh: 0, n: 0 })) : Array.from({ length: B }, (_, i) => ({ y: a + ((i + 0.5) * (b - a)) / B, sx: 0, sh: 0, n: 0 }));
  for (const [x, y] of xs) { const i = M.discrete ? TABLE.ys.indexOf(y) : Math.min(B - 1, Math.floor(((y - a) / (b - a)) * B)); bins[i].sx += x; bins[i].sh += M.h(y); bins[i].n++; }
  return bins.filter(q => q.n > 0).map(q => ({ y: q.y, n: q.n, xbar: q.sx / q.n, hbar: q.sh / q.n }));
}

// ---------------------------------------------------------------- essential uniqueness

/** Versions of h: the original, one changed on a P = 0 set, and one changed on a set of positive probability. */
export const VERSIONS = { same: 'h itself', null: 'h changed by +2 on a set with P(Y ∈ set) = 0', positive: 'h changed by +2 on a set with P(Y ∈ set) > 0' };
export function changedSet(key, version) {
  const M = MODELS[key];
  if (version === 'same') return { inSet: () => false, prob: 0, text: 'nothing changed' };
  if (M.discrete) return version === 'null' ? { inSet: y => y === 0.5 || y === 1.5, prob: 0, text: 'y = 0.5 and y = 1.5, off the support, where h̃ is given the value 2' } : { inSet: y => y === 1, prob: M.pY(1), text: 'y = 1' };
  return version === 'null' ? { inSet: y => y === 0.25 || y === 0.5, prob: 0, text: 'the single points y = 0.25 and y = 0.5' } : { inSet: y => y >= 0.4 && y <= 0.45, prob: M.cdfY(0.45) - M.cdfY(0.4), text: 'the interval 0.4 ≤ y ≤ 0.45' };
}
/** A version of h and its mean: E[h̃(Y)] = E[h(Y)] + 2·P(Y ∈ set), since the change is +2 on the set. */
export function version(key, v) { const M = MODELS[key], S = changedSet(key, v); return { ...S, h: y => { const base = M.h(y); return S.inSet(y) ? (Number.isNaN(base) ? 2 : base + 2) : base; }, mean: M.EX + 2 * S.prob }; }

// ---------------------------------------------------------------- vector X

/** Y uniform on [−1, 1]. Given Y = y, X₁ ~ N(y, 1). Model "indep": X₂ ~ N(y, 1) independent of X₁. Model "mirror": X₂ = 2y − X₁.
 *  Both give X₂ | Y = y ~ N(y, 1), so E[X | Y] = (Y, Y) for both, though the joint conditional laws differ. */
export const VECTOR = { indep: 'X₂ independent of X₁ given Y', mirror: 'X₂ = 2Y − X₁' };
export function vectorSamples(model, y, n, seed) { const z = createNormal(seed); return Array.from({ length: n }, () => { const a = y + z(), b = model === 'mirror' ? 2 * y - a : y + z(); return [a, b]; }); }
export const vectorMean = (model, y) => [y, y];
export const vectorCorr = model => (model === 'mirror' ? -1 : 0);

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** A 2 × 3 joint table (x ∈ {0, 1, 2}, y ∈ {0, 1}) with counts out of 12: h(0), h(1) and P(X ≥ 1 | Y = 1). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761), rows = pick(r, [[[2, 1, 1], [1, 3, 4]], [[3, 2, 0], [1, 2, 4]], [[1, 2, 3], [4, 1, 1]], [[2, 3, 1], [0, 2, 4]]]);
  const h = row => row.reduce((a, c, j) => a + c * j, 0) / row.reduce((a, b) => a + b, 0);
  return { rows, answers: { h0: h(rows[0]), h1: h(rows[1]), p: (rows[1][1] + rows[1][2]) / rows[1].reduce((a, b) => a + b, 0) } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const problemText = P => `X takes values 0, 1, 2 and Y takes values 0, 1. The joint counts out of 12 are: for Y = 0, (${P.rows[0].join(', ')}); for Y = 1, (${P.rows[1].join(', ')}), listed for X = 0, 1, 2. Find h(0) = E[X | Y = 0], h(1) = E[X | Y = 1] and P(X ≥ 1 | Y = 1).`;
export function solutionText(P) {
  const s0 = P.rows[0].reduce((a, b) => a + b, 0), s1 = P.rows[1].reduce((a, b) => a + b, 0);
  return [`P(Y = 0) = ${s0}/12, so h(0) = (0·${P.rows[0][0]} + 1·${P.rows[0][1]} + 2·${P.rows[0][2]})/${s0} = ${fmt(P.answers.h0, 4)}.`,
    `P(Y = 1) = ${s1}/12, so h(1) = (0·${P.rows[1][0]} + 1·${P.rows[1][1]} + 2·${P.rows[1][2]})/${s1} = ${fmt(P.answers.h1, 4)}.`,
    `P(X ≥ 1 | Y = 1) = (${P.rows[1][1]} + ${P.rows[1][2]})/${s1} = ${fmt(P.answers.p, 4)}. As a check, E[h(Y)] = (${s0}·h(0) + ${s1}·h(1))/12 = ${fmt((s0 * P.answers.h0 + s1 * P.answers.h1) / 12, 4)}, which is E[X].`];
}
export function grade(answers, raw) { return ['h0', 'h1', 'p'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-h0', label: 'h(0)' },
  { id: 'ans-h1', label: 'h(1)' },
  { id: 'ans-p', label: 'P(X ≥ 1 | Y = 1)' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.h0), String(P.answers.h1), String(P.answers.p)]; }
