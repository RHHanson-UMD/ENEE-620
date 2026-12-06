/** pmfs, pdfs and mixtures: original laws for ENEE 620 Lectures 5 and 8. Pure functions, no DOM.
 *  Convention, as in the lectures: F(x) = P(X < x), left-continuous, with F(x+) = P(X ≤ x).
 */

// ---------------------------------------------------------------- 01 the two forms

const fact = n => { let f = 1; for (let k = 2; k <= n; k++) f *= k; return f; };
/** Discrete laws: atoms [x, p]. The Poisson list is cut where the tail is below 1e−16. */
export function pmfAtoms(kind, lambda = 2.5) {
  if (kind === 'four') return [[-1, 0.15], [0.5, 0.4], [2, 0.3], [3.5, 0.15]];
  const out = []; for (let k = 0; k < 60; k++) { const p = Math.exp(-lambda) * lambda ** k / fact(k); out.push([k, p]); if (k > lambda && p < 1e-17) break; }
  return out;
}
export const PMFS = { poisson: { label: 'Poisson, mean λ', view: [-0.5, 10] }, four: { label: 'Four atoms at −1, 0.5, 2 and 3.5', view: [-2, 4.5] } };
export const pmfF = (atoms, x) => atoms.reduce((s, [a, p]) => s + (a < x ? p : 0), 0);
export const pmfFplus = (atoms, x) => atoms.reduce((s, [a, p]) => s + (a <= x ? p : 0), 0);

/** Continuous laws with closed-form pdf f and CDF F. */
export const PDFS = {
  gamma2: { label: 'f(x) = x e^{−x} for x > 0', view: [-0.5, 8], f: x => (x > 0 ? x * Math.exp(-x) : 0), F: x => (x > 0 ? 1 - (1 + x) * Math.exp(-x) : 0), support: [0, 60] },
  tri: { label: 'Triangle on [0, 3] with its peak at 1', view: [-0.5, 3.5], f: x => (x <= 0 || x >= 3 ? 0 : x < 1 ? (2 * x) / 3 : (3 - x) / 3), F: x => (x <= 0 ? 0 : x >= 3 ? 1 : x < 1 ? x * x / 3 : 1 - (3 - x) ** 2 / 6), support: [0, 3], kinks: [1] },
  logistic: { label: 'Logistic, f(x) = e^{−x}/(1 + e^{−x})²', view: [-6, 6], f: x => { const e = Math.exp(-Math.abs(x)); return e / (1 + e) ** 2; }, F: x => 1 / (1 + Math.exp(-x)), support: [-40, 40] },
};

// ---------------------------------------------------------------- 02 a density is not a probability

/** f_c(x) = (c + 1)x^c on [0, 1): peak c + 1 at the right end, total mass 1 for every c ≥ 0. */
export const spike = { f: (c, x) => (x >= 0 && x < 1 ? (c + 1) * x ** c : 0), F: (c, x) => (x <= 0 ? 0 : x >= 1 ? 1 : x ** (c + 1)) };
export function smallInterval(c, x, dx) { const P = spike.F(c, Math.min(x + dx, 1)) - spike.F(c, x); return { fdx: spike.f(c, x) * dx, P, ratio: P / dx }; }

// ---------------------------------------------------------------- 03 mixtures and the decomposition

/** Mixed CDF: α·(continuous law) + (1 − α)·(discrete law). */
export function mixture(alpha, pdfKind, pmfKind) {
  const C = PDFS[pdfKind], atoms = pmfAtoms(pmfKind);
  return { F: x => alpha * C.F(x) + (1 - alpha) * pmfF(atoms, x), Fplus: x => alpha * C.F(x) + (1 - alpha) * pmfFplus(atoms, x), atoms: atoms.map(([x, p]) => [x, (1 - alpha) * p]), Fc: C.F };
}
/** Recover the decomposition from F alone. Scan a grid for steps too large for a bounded density, locate each jump by
 *  bisection, read its size as F(x+) − F(x), and set α̂ = 1 − Σ jumps. Returns the jumps, α̂ and the recovered
 *  continuous CDF (F − F_d)/α̂ as a function. Needs only the left-continuous F and its right limits F(x+). Exact when
 *  every atom outweighs what a density bounded by densityBound can put in one grid cell (true for the page's mixtures). */
export function decompose(F, Fplus, [lo, hi], { n = 4000, densityBound = 1 } = {}) {
  const h = (hi - lo) / n, cut = 2 * densityBound * h + 1e-12, jumps = [];
  for (let i = 0; i < n; i++) {
    let a = lo + i * h, b = a + h;
    if (Fplus(b) - F(a) <= cut) continue;  // F(b+) − F(a) = P(a ≤ X ≤ b): includes a jump at either end
    for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (F(m) - F(a) > cut / 2) b = m; else a = m; }
    // the jump sits at a or b after bisection; take the larger right-limit step
    const sa = Fplus(a) - F(a), sb = Fplus(b) - F(b), [x, s] = sa >= sb ? [a, sa] : [b, sb];
    if (s > 1e-12 && !jumps.some(([y]) => Math.abs(y - x) < 1e-9)) jumps.push([x, s]);
  }
  const mass = jumps.reduce((t, [, s]) => t + s, 0), alpha = 1 - mass;
  const Fd = x => jumps.reduce((t, [y, s]) => t + (y < x ? s : 0), 0);
  return { jumps, alpha, Fcont: x => (alpha > 1e-12 ? (F(x) - Fd(x)) / alpha : NaN) };
}

// ---------------------------------------------------------------- Beyond the lecture: the Cantor law

/** Level-n iterate: uniform on the 2^n intervals of length 3^{−n} that remain. n = Infinity uses depth 52. */
export function cantorF(n, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const depth = Number.isFinite(n) ? n : 52; let y = x, scale = 1, acc = 0;
  for (let k = 0; k < depth; k++) {
    if (y < 1 / 3) { y *= 3; scale /= 2; }
    else if (y > 2 / 3) { acc += scale / 2; y = 3 * y - 2; scale /= 2; }
    else return acc + scale / 2;
  }
  return acc + scale * y;
}
/** Total length of the level-n set and the density height on it. */
export const cantorLevel = n => ({ length: (2 / 3) ** n, height: 1.5 ** n, pieces: 2 ** n });

// ---------------------------------------------------------------- practice

export function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** X = α·Uniform[0, 2] + (1 − α)·(atom at 0.5 with share s, atom at 1.5 with share 1 − s). Find F(1) = P(X < 1),
 *  P(X = 1.5) and P(0.5 ≤ X ≤ 1.5). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 53), pick = xs => xs[Math.floor(r() * xs.length)];
  const alpha = pick([0.4, 0.5, 0.6, 0.75]), s = pick([0.2, 0.25, 0.4, 0.5]);
  const d1 = (1 - alpha) * s, d2 = (1 - alpha) * (1 - s);
  return { alpha, s, answers: { F1: alpha * 0.5 + d1, atom: d2, closed: alpha * 0.5 + d1 + d2 } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => String(v);
export const problemText = P => `X is a mixture: with probability α = ${num(P.alpha)} it is uniform on [0, 2], and otherwise it is 0.5 with probability ${num(P.s)} or 1.5 with probability ${num(1 - P.s)}. With F(x) = P(X < x), find F(1), P(X = 1.5) and P(0.5 ≤ X ≤ 1.5).`;
export function solutionText(P) {
  const d1 = (1 - P.alpha) * P.s, d2 = (1 - P.alpha) * (1 - P.s);
  return [`The atoms carry (1 − α)·${num(P.s)} = ${fmt(d1, 4)} at 0.5 and (1 − α)·${num(1 - P.s)} = ${fmt(d2, 4)} at 1.5. F(1) = α·(1/2) + ${fmt(d1, 4)} = ${fmt(P.answers.F1, 4)}.`,
    `P(X = 1.5) is the jump at 1.5: ${fmt(P.answers.atom, 4)}; the uniform part gives a single point probability 0.`,
    `P(0.5 ≤ X ≤ 1.5) = F(1.5+) − F(0.5) = α·(1/2) + ${fmt(d1, 4)} + ${fmt(d2, 4)} = ${fmt(P.answers.closed, 4)}.`];
}
export function grade(answers, raw) { return ['F1', 'atom', 'closed'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-f1', label: 'F(1) = P(X < 1)' },
  { id: 'ans-atom', label: 'P(X = 1.5)' },
  { id: 'ans-closed', label: 'P(0.5 ≤ X ≤ 1.5)' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.F1), String(P.answers.atom), String(P.answers.closed)]; }
