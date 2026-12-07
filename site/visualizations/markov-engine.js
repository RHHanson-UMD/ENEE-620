/** Finite-state, time-homogeneous Markov chains in discrete time: transition matrices, n-step laws, communicating
 *  classes and periods, stationary laws, long-run limits and simulated paths. Original chains. Pure functions, no DOM.
 *
 *  Conventions: states are numbered 1, …, m on the page and 0, …, m − 1 here. P is row-stochastic:
 *  P[i][j] = P(X_{n+1} = j | X_n = i), every row sums to 1, and a law is a row vector, so π_{n+1} = π_n P.
 */
import { createUniform } from './prng.js';

const sum = a => a.reduce((s, v) => s + v, 0);
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
export const SUB = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);

// ---------------------------------------------------------------- preset chains (original)

export const PRESETS = {
  mixing3: { label: 'Three states, every move possible', P: [[0.5, 0.3, 0.2], [0.2, 0.6, 0.2], [0.1, 0.3, 0.6]] },
  loop4: { label: 'Four states on a loop, with holds at 2 and 4', P: [[0, 1, 0, 0], [0, 0.4, 0.6, 0], [0.3, 0, 0, 0.7], [0.5, 0, 0, 0.5]] },
  periodic4: { label: 'Four states that alternate between {1, 3} and {2, 4}', P: [[0, 0.5, 0, 0.5], [0.7, 0, 0.3, 0], [0, 0.4, 0, 0.6], [0.2, 0, 0.8, 0]] },
  split4: { label: 'Four states, two closed classes and a transient state', P: [[0.4, 0.3, 0, 0.3], [0, 0.6, 0.4, 0], [0, 0.5, 0.5, 0], [0, 0, 0, 1]] },
};
export const preset = key => { const p = PRESETS[key]; if (!p) throw new RangeError(`Unknown chain ${key}.`); return p.P.map(r => r.slice()); };

/** Initial laws π₀ offered on the page. */
export const INITIAL = {
  one: { label: 'Start in state 1', law: m => Array.from({ length: m }, (_, i) => (i === 0 ? 1 : 0)) },
  three: { label: 'Start in state 3', law: m => Array.from({ length: m }, (_, i) => (i === 2 ? 1 : 0)) },
  uniform: { label: 'Uniform over the states', law: m => Array(m).fill(1 / m) },
};
export const initialLaw = (key, m) => { const I = INITIAL[key]; if (!I) throw new RangeError(`Unknown initial law ${key}.`); return I.law(m); };

// ---------------------------------------------------------------- matrices and laws

/** Problems with P as a row-stochastic matrix: one message per bad row (empty when P is valid). */
export function checkMatrix(P, tol = 1e-9) {
  const m = P.length, out = [];
  P.forEach((row, i) => {
    if (row.length !== m) out.push({ row: i, text: `Row ${i + 1} has ${row.length} entries, not ${m}.` });
    else if (row.some(x => !Number.isFinite(x))) out.push({ row: i, text: `Row ${i + 1} has an entry that is not a number.` });
    else if (row.some(x => x < 0 || x > 1)) out.push({ row: i, text: `Row ${i + 1} has an entry outside [0, 1].` });
    else if (Math.abs(sum(row) - 1) > tol) out.push({ row: i, text: `Row ${i + 1} sums to ${+sum(row).toFixed(6)}, not 1.` });
  });
  return out;
}
/** Each row divided by its sum; negative or missing entries count as 0, and an all-zero row becomes a hold. */
export function normalizeRows(P) {
  return P.map((r, i) => { const c = r.map(x => (Number.isFinite(x) && x > 0 ? x : 0)), s = sum(c); return s > 0 ? c.map(x => x / s) : c.map((_, j) => (j === i ? 1 : 0)); });
}
export const identity = m => Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)));
export const matMul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, a, k) => s + a * B[k][j], 0)));
/** Row vector times matrix: (vP)_j = Σ_k v_k P_kj. */
export const vecMul = (v, P) => P[0].map((_, j) => v.reduce((s, a, k) => s + a * P[k][j], 0));
/** Pⁿ by repeated squaring; P⁰ = I. By Chapman–Kolmogorov, (Pⁿ)_ij = P(X_{m+n} = j | X_m = i). */
export function matPow(P, n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a whole number.');
  let R = identity(P.length), B = P;
  for (let k = n; k > 0; k >>= 1) { if (k & 1) R = matMul(R, B); if (k > 1) B = matMul(B, B); }
  return R;
}
/** π₀, π₁, …, π_N with π_{n+1} = π_n P. */
export function laws(pi0, P, N) { const out = [pi0.slice()]; for (let n = 0; n < N; n++) out.push(vecMul(out[n], P)); return out; }
/** Total-variation distance ½ Σ |a_i − b_i|. */
export const tv = (a, b) => sum(a.map((x, i) => Math.abs(x - b[i]))) / 2;

// ---------------------------------------------------------------- classification

/** R[i][j] is true when j can be reached from i in n ≥ 0 steps (i → j). */
export function reach(P) {
  const m = P.length;
  return P.map((_, i) => { const seen = Array(m).fill(false), stack = [i]; seen[i] = true; while (stack.length) { const u = stack.pop(); for (let v = 0; v < m; v++) if (P[u][v] > 0 && !seen[v]) { seen[v] = true; stack.push(v); } } return seen; });
}
/** Communicating classes in order of their smallest state. For each: its states, whether it is closed, its period
 *  (gcd of return times; null for a state with no return at all) and, for a finite chain, recurrent = closed. */
export function classify(P) {
  const m = P.length, R = reach(P), done = Array(m).fill(false), classes = [];
  for (let i = 0; i < m; i++) {
    if (done[i]) continue;
    const states = []; for (let j = 0; j < m; j++) if (R[i][j] && R[j][i]) { states.push(j); done[j] = true; }
    const inC = new Set(states), closed = states.every(a => P[a].every((p, b) => p === 0 || inC.has(b)));
    // breadth-first levels inside the class; every internal edge u → v gives a cycle-length difference level(u) + 1 − level(v)
    const level = new Map([[states[0], 0]]), queue = [states[0]];
    while (queue.length) { const u = queue.shift(); for (const v of states) if (P[u][v] > 0 && !level.has(v)) { level.set(v, level.get(u) + 1); queue.push(v); } }
    let g = 0; for (const u of states) for (const v of states) if (P[u][v] > 0) g = gcd(g, level.get(u) + 1 - level.get(v));
    classes.push({ states, closed, recurrent: closed, period: g === 0 ? null : g });
  }
  const irreducible = classes.length === 1;
  return { classes, irreducible, period: irreducible ? classes[0].period : null, aperiodic: irreducible && classes[0].period === 1 };
}

// ---------------------------------------------------------------- stationary laws and long-run limits

/** Solves x(Q − I) = 0, Σx = 1 for an irreducible stochastic Q by Gaussian elimination with partial pivoting:
 *  the transposed system with its last equation replaced by the normalisation is nonsingular. */
export function solveStationary(Q) {
  const m = Q.length, A = Array.from({ length: m }, (_, r) => [...Array.from({ length: m }, (_, c) => (r === m - 1 ? 1 : Q[c][r] - (r === c ? 1 : 0))), r === m - 1 ? 1 : 0]);
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, r) => Math.max(0, row[m] / row[r]));
}
/** One stationary law per closed class, each supported on its class. Every stationary law of the chain is a mixture
 *  of these, so the stationary law is unique exactly when there is one closed class. */
export function stationaryLaws(P) {
  const m = P.length;
  return classify(P).classes.filter(c => c.closed).map(c => {
    const x = solveStationary(c.states.map(i => c.states.map(j => P[i][j]))), full = Array(m).fill(0), s = sum(x);
    c.states.forEach((st, k) => { full[st] = x[k] / s; });
    return full;
  });
}
/** lim_N (1/N) Σ_{n<N} Pⁿ, the long-run average of the n-step matrices. The lazy chain (I + P)/2 has the same
 *  stationary laws and is aperiodic, and its powers converge to this same matrix; 2⁶⁰ steps by squaring. */
export function limitMatrix(P) {
  let L = P.map((r, i) => r.map((x, j) => (x + (i === j ? 1 : 0)) / 2));
  const renorm = M => M.map(r => { const s = sum(r); return r.map(x => x / s); }); // rounding must not compound over 60 squarings
  for (let k = 0; k < 60; k++) L = renorm(matMul(L, L));
  return L;
}
/** The long-run (Cesàro) law from π₀: lim (1/N) Σ_{n<N} π_n. It is always stationary; for an irreducible chain it is π. */
export const longRunLaw = (pi0, P) => vecMul(pi0, limitMatrix(P));

/** Everything the n-step figure shows for a chain, an initial law and a step count n ≤ N. */
export function chainView(P, pi0, n, N = 40) {
  const problems = checkMatrix(P);
  if (problems.length) return { ok: false, problems };
  const C = classify(P), stat = stationaryLaws(P), lim = longRunLaw(pi0, P), path = laws(pi0, P, Math.max(N, n));
  return { ok: true, problems, C, stat, lim, path, pin: path[n], tv: tv(path[n], lim), tvs: path.map(l => tv(l, lim)) };
}

// ---------------------------------------------------------------- simulation

/** A sample path X₀ = start, X₁, …, X_{N−1}, seeded: the same (P, start, N, seed) always gives the same path. */
export function samplePath(P, start, N, seed) {
  const u = createUniform(seed >>> 0), x = [start], m = P.length;
  for (let k = 1; k < N; k++) {
    const row = P[x[k - 1]], r = u(); let acc = 0, j = 0, last = 0;
    for (; j < m; j++) { if (row[j] > 0) last = j; acc += row[j]; if (r < acc && row[j] > 0) break; }
    x.push(j < m ? j : last);
  }
  return x;
}
/** Occupation fractions (1/N) Σ_{k<N} 1{X_k = j}. */
export function occupation(path, m) { const c = Array(m).fill(0); for (const s of path) c[s]++; return c.map(v => v / path.length); }
/** The law the occupation fractions approach along this path: the stationary law of the closed class the path ends
 *  in, or null if the path has not yet left the transient states. */
export function pathTarget(P, path) {
  const last = path[path.length - 1], C = classify(P).classes.find(c => c.states.includes(last));
  if (!C.closed) return null;
  const law = stationaryLaws(P).find(l => l[last] > 0);
  return law;
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const ROWS3 = [[5, 3, 2], [2, 6, 2], [1, 3, 6], [0, 5, 5], [4, 0, 6], [7, 3, 0], [3, 3, 4], [0, 2, 8], [6, 0, 4], [2, 2, 6], [1, 8, 1], [5, 0, 5], [0, 7, 3], [3, 7, 0]];
const LAWS2 = [[5, 5], [2, 8], [7, 3], [10, 0], [0, 10]], LAWS3 = [[2, 5, 3], [10, 0, 0], [0, 0, 10], [4, 4, 2], [1, 6, 3], [5, 0, 5]];
/** An original irreducible, aperiodic chain on 2 or 3 states with entries in tenths; give (Pⁿ)_ij, P(X₂ = k) from π₀,
 *  and the stationary probability π_s. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), m = r() < 0.4 ? 2 : 3;
  let K;
  for (;;) {
    if (m === 2) { const a = pick(r, [1, 2, 3, 4, 5, 6, 7, 8, 9]), b = pick(r, [1, 2, 3, 4, 5, 6, 7, 8]); K = [[10 - a, a], [b, 10 - b]]; }
    else K = [0, 1, 2].map(() => pick(r, ROWS3));
    const C = classify(K.map(row => row.map(k => k / 10)));
    if (C.aperiodic) break;
  }
  const P = K.map(row => row.map(k => k / 10)), n = pick(r, [2, 3]), i = Math.floor(r() * m), j = Math.floor(r() * m), k = Math.floor(r() * m), s = Math.floor(r() * m);
  const pi0 = pick(r, m === 2 ? LAWS2 : LAWS3).map(v => v / 10), Pn = matPow(P, n), law2 = vecMul(vecMul(pi0, P), P), pi = stationaryLaws(P)[0];
  return { m, P, n, i, j, k, s, pi0, Pn, law2, pi, answers: { step: Pn[i][j], law: law2[k], stat: pi[s] } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const vec = (v, d) => `(${v.map(x => (d == null ? String(+x.toFixed(6)) : fmt(x, d))).join(', ')})`;
const st = q => q + 1;
export const problemText = P => `A chain on the states ${Array.from({ length: P.m }, (_, i) => i + 1).join(', ')} has transition matrix P with rows ${P.P.map(row => vec(row)).join(', ')}; row i lists P(X_{n+1} = j | X_n = i) for j = ${Array.from({ length: P.m }, (_, i) => i + 1).join(', ')}. Give P(X_${P.n} = ${st(P.j)} | X₀ = ${st(P.i)}); with the initial law π₀ = ${vec(P.pi0)}, give P(X₂ = ${st(P.k)}); and give the stationary probability π${SUB(st(P.s))}.`;
export function solutionText(P) {
  const P2 = matPow(P.P, 2), pi1 = vecMul(P.pi0, P.P);
  const step = P.n === 2
    ? `(P²)${SUB(st(P.i))}${SUB(st(P.j))} = Σₖ p${SUB(st(P.i))}ₖ pₖ${SUB(st(P.j))} = ${P.P[P.i].map((p, q) => `${+p.toFixed(6)}·${+P.P[q][P.j].toFixed(6)}`).join(' + ')} = ${fmt(P.answers.step)}.`
    : `Row ${st(P.i)} of P² is ${vec(P2[P.i], 4)}; times column ${st(P.j)} of P: (P³)${SUB(st(P.i))}${SUB(st(P.j))} = ${fmt(P.answers.step)}.`;
  const stat = P.m === 2
    ? `For two states with p₁₂ = a and p₂₁ = b, πP = π gives π₁a = π₂b, so π = (b, a)/(a + b) = ${vec(P.pi, 4)}; π${SUB(st(P.s))} = ${fmt(P.answers.stat)}.`
    : `Solve πP = π with π₁ + π₂ + π₃ = 1 (the chain is irreducible, so the solution is unique): π = ${vec(P.pi, 4)}; π${SUB(st(P.s))} = ${fmt(P.answers.stat)}.`;
  return [step, `π₁ = π₀P = ${vec(pi1, 4)}, and π₂ = π₁P = ${vec(P.law2, 4)}, so P(X₂ = ${st(P.k)}) = ${fmt(P.answers.law)}.`, stat];
}
export function grade(answers, raw) {
  return ['step', 'law', 'stat'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-step', label: 'P(X_n = j | X₀ = i)' },
  { id: 'ans-law', label: 'P(X₂ = k)' },
  { id: 'ans-stat', label: 'π_s' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.step), String(P.answers.law), String(P.answers.stat)]; }
