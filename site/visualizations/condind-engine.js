/** Conditional independence by exact table arithmetic. Joint pmfs of (X, Y, Z) on {0, 1, 2}³, with Y the conditioning
 *  variable; event-level checks; and the grouping property for a mutually independent family. Original presets for
 *  ENEE 620 Lectures 4 and 16. Pure functions, no DOM.
 *
 *  A table is w[x][y][z] ≥ 0 (weights); probabilities are w / Σw.
 */
export const V = [0, 1, 2];
const zeros = () => V.map(() => V.map(() => V.map(() => 0)));

/** Build p(x, y, z) from factors. */
function fromFactors(f) { const w = zeros(); for (const x of V) for (const y of V) for (const z of V) w[x][y][z] = f(x, y, z); return w; }
const PX_COL = [0.5, 0.3, 0.2], PZ_COL = [0.4, 0.4, 0.2];
const PY_FORK = [0.25, 0.45, 0.3], PX_FORK = [[0.7, 0.2, 0.1], [0.2, 0.6, 0.2], [0.1, 0.3, 0.6]], PZ_FORK = [[0.5, 0.4, 0.1], [0.3, 0.3, 0.4], [0.1, 0.2, 0.7]];
const PX_CH = [0.35, 0.4, 0.25], PY_CH = [[0.6, 0.3, 0.1], [0.25, 0.5, 0.25], [0.1, 0.3, 0.6]], PZ_CH = [[0.8, 0.15, 0.05], [0.2, 0.6, 0.2], [0.05, 0.25, 0.7]];
const PI = [[0.2, 0.5, 0.3], [0.3, 0.3, 0.4], [0.6, 0.25, 0.15]];

/** Presets. collider: X, Z independent; Y depends on both with P(Y = k | x, z) = (7 − s, 3, 1 + s)/11, s = x + 2z.
 *  fork: Y first; X and Z drawn independently given Y. chain: X → Y → Z. independent: all three independent. */
export const PRESETS = {
  collider: { label: 'Common effect: X and Z independent, Y depends on both', expect: { indep: true, ci: false }, w: () => fromFactors((x, y, z) => { const s = x + 2 * z; return PX_COL[x] * PZ_COL[z] * [7 - s, 3, 1 + s][y] / 11; }) },
  fork: { label: 'Common cause: Y first, then X and Z separately given Y', expect: { indep: false, ci: true }, w: () => fromFactors((x, y, z) => PY_FORK[y] * PX_FORK[y][x] * PZ_FORK[y][z]) },
  chain: { label: 'Chain: X, then Y given X, then Z given Y', expect: { indep: false, ci: true }, w: () => fromFactors((x, y, z) => PX_CH[x] * PY_CH[x][y] * PZ_CH[y][z]) },
  independent: { label: 'All three independent', expect: { indep: true, ci: true }, w: () => fromFactors((x, y, z) => PI[0][x] * PI[1][y] * PI[2][z]) },
};

export function normalise(w) { const s = V.reduce((a, x) => a + V.reduce((b, y) => b + V.reduce((c, z) => c + w[x][y][z], 0), 0), 0); if (!(s > 0)) throw new RangeError('At least one weight must be positive.'); return w.map(a => a.map(b => b.map(v => v / s))); }
export function validWeights(w) { return w.every(a => a.every(b => b.every(v => Number.isFinite(v) && v >= 0))); }

/** Marginals and the two factorization gaps. */
export function analyse(w) {
  const p = normalise(w), sum = f => V.reduce((a, x) => a + V.reduce((b, y) => b + V.reduce((c, z) => c + f(x, y, z), 0), 0), 0);
  const px = V.map(a => sum((x, y, z) => (x === a ? p[x][y][z] : 0))), py = V.map(b => sum((x, y, z) => (y === b ? p[x][y][z] : 0))), pz = V.map(c => sum((x, y, z) => (z === c ? p[x][y][z] : 0)));
  const pxz = V.map(a => V.map(c => V.reduce((s, y) => s + p[a][y][c], 0)));
  const uncond = V.map(a => V.map(c => pxz[a][c] - px[a] * pz[c]));
  const slices = V.map(y => {
    if (py[y] === 0) return null;
    const pxy = V.map(a => V.reduce((s, z) => s + p[a][y][z], 0) / py[y]), pzy = V.map(c => V.reduce((s, x) => s + p[x][y][c], 0) / py[y]);
    return V.map(a => V.map(c => p[a][y][c] / py[y] - pxy[a] * pzy[c]));
  });
  const maxAbs = M => Math.max(...M.flat().map(Math.abs));
  return { p, px, py, pz, pxz, uncond, slices, indepGap: maxAbs(uncond), ciGap: Math.max(0, ...slices.filter(Boolean).map(maxAbs)) };
}
export const TOL = 1e-12;
export const status = A => ({ indep: A.indepGap <= TOL, ci: A.ciGap <= TOL });

/** Events A = {X = a}, B = {Z = b}, C = {Y = c}: P(A ∩ B | C) against P(A | C)P(B | C), and P(A ∩ B) against P(A)P(B). */
export function events(w, a, b, c) {
  const A = analyse(w), { p } = A; if (A.py[c] === 0) return { defined: false };
  const pabc = p[a][c][b] / A.py[c], pac = V.reduce((s, z) => s + p[a][c][z], 0) / A.py[c], pbc = V.reduce((s, x) => s + p[x][c][b], 0) / A.py[c];
  return { defined: true, pabc, prodC: pac * pbc, pab: A.pxz[a][b], prod: A.px[a] * A.pz[b], pc: A.py[c] };
}

// ---------------------------------------------------------------- grouping

/** A mutually independent family W₁, …, W₄ on {0, 1, 2} with these pmfs. */
export const FAMILY = [[0.15, 0.5, 0.35], [0.45, 0.2, 0.35], [0.3, 0.3, 0.4], [0.55, 0.3, 0.15]];
/** Gap max |P(G₁ = g, G₂ = h | G₃ = k) − P(G₁ = g | G₃ = k)P(G₂ = h | G₃ = k)| for groups given as index lists. */
export function groupGap(groups, family = FAMILY) {
  const n = family.length, atoms = [];
  const rec = (i, vals, pr) => { if (i === n) { atoms.push({ vals, pr }); return; } V.forEach(v => rec(i + 1, [...vals, v], pr * family[i][v])); };
  rec(0, [], 1);
  const key = (vals, g) => g.map(i => vals[i]).join(','), [g1, g2, g3] = groups, P = new Map(), add = (k, pr) => P.set(k, (P.get(k) ?? 0) + pr);
  for (const { vals, pr } of atoms) { const a = key(vals, g1), b = key(vals, g2), c = key(vals, g3); add(`abc|${a}|${b}|${c}`, pr); add(`ac|${a}|${c}`, pr); add(`bc|${b}|${c}`, pr); add(`c|${c}`, pr); }
  let gap = 0;
  for (const { vals } of atoms) {
    const a = key(vals, g1), b = key(vals, g2), c = key(vals, g3), pc = P.get(`c|${c}`);
    gap = Math.max(gap, Math.abs(P.get(`abc|${a}|${b}|${c}`) / pc - (P.get(`ac|${a}|${c}`) / pc) * (P.get(`bc|${b}|${c}`) / pc)));
  }
  return gap;
}
export const GROUPINGS = {
  disjoint: { label: '(W₁, W₂) and W₃ given W₄ (disjoint groups)', groups: [[0, 1], [2], [3]] },
  disjoint2: { label: 'W₁ and (W₂, W₃) given W₄ (disjoint groups)', groups: [[0], [1, 2], [3]] },
  overlap: { label: '(W₁, W₂) and (W₂, W₃) given W₄ (they share W₂)', groups: [[0, 1], [1, 2], [3]] },
};

// ---------------------------------------------------------------- practice

function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** Common cause with Y ∈ {0, 1, 2}: P(Y = y) = p_y; P(X = 1 | Y = y) = a_y and P(Z = 1 | Y = y) = b_y, with X and Z
 *  separate given Y. Find P(X = 1, Z = 1), P(X = 1)P(Z = 1) and P(X = 1, Z = 1 | Y = 2). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 5), pick = xs => xs[Math.floor(r() * xs.length)];
  const p = pick([[0.2, 0.5, 0.3], [0.25, 0.25, 0.5], [0.4, 0.35, 0.25], [0.3, 0.3, 0.4]]);
  const a = [pick([0.1, 0.2, 0.3]), pick([0.4, 0.5]), pick([0.7, 0.8, 0.9])], b = [pick([0.2, 0.25]), pick([0.4, 0.6]), pick([0.5, 0.75])];
  const sum = f => f(0) + f(1) + f(2), pxz = sum(y => p[y] * a[y] * b[y]), px = sum(y => p[y] * a[y]), pz = sum(y => p[y] * b[y]);
  return { p, a, b, answers: { joint: pxz, product: px * pz, given: a[2] * b[2] } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => fmt(v, Number.isInteger(v) ? 0 : 2);
export const problemText = P => `Y takes the values 0, 1, 2 with probabilities ${P.p.map(num).join(', ')}. Given Y = y, X and Z are drawn separately, with P(X = 1 | Y = y) = ${P.a.map(num).join(', ')} and P(Z = 1 | Y = y) = ${P.b.map(num).join(', ')} for y = 0, 1, 2. Find P(X = 1, Z = 1), P(X = 1)P(Z = 1) and P(X = 1, Z = 1 | Y = 2).`;
export function solutionText(P) {
  const px = P.p.reduce((t, v, y) => t + v * P.a[y], 0), pz = P.p.reduce((t, v, y) => t + v * P.b[y], 0);
  return [`Total probability over Y, using the factorization inside each slice: P(X = 1, Z = 1) = ${P.p.map((v, y) => `${num(v)}·${num(P.a[y])}·${num(P.b[y])}`).join(' + ')} = ${fmt(P.answers.joint, 4)}.`,
    `P(X = 1) = ${fmt(px, 4)} and P(Z = 1) = ${fmt(pz, 4)}, so the product is ${fmt(P.answers.product, 4)}, which differs from the joint probability: X and Z are dependent.`,
    `Given Y = 2 they factor: P(X = 1, Z = 1 | Y = 2) = ${num(P.a[2])}·${num(P.b[2])} = ${fmt(P.answers.given, 4)}.`];
}
export function grade(answers, raw) { return ['joint', 'product', 'given'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-joint', label: 'P(X = 1, Z = 1)' },
  { id: 'ans-product', label: 'P(X = 1)P(Z = 1)' },
  { id: 'ans-given', label: 'P(X = 1, Z = 1 | Y = 2)' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.joint), String(P.answers.product), String(P.answers.given)]; }
