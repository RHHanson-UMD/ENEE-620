import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, preset, INITIAL, initialLaw, checkMatrix, normalizeRows, matMul, matPow, vecMul, laws, tv, reach, classify, solveStationary, stationaryLaws, limitMatrix, longRunLaw, chainView, samplePath, occupation, pathTarget, practiceProblem } from '../site/visualizations/markov-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const closeVec = (a, b, tol, msg = '') => { assert.equal(a.length, b.length, msg); a.forEach((x, i) => close(x, b[i], tol, `${msg}[${i}]`)); };

// Independent oracles. n-step probabilities by summing the path law over every intermediate state sequence, and the
// stationary law of an irreducible chain on three states by the Markov chain tree theorem: π(i) is proportional to
// the sum, over spanning trees directed into i, of the products of their edge probabilities.
function nStepByPaths(P, n, i, j) {
  const m = P.length; let total = 0;
  const walk = (state, left, prob) => { if (left === 0) { if (state === j) total += prob; return; } for (let k = 0; k < m; k++) if (P[state][k]) walk(k, left - 1, prob * P[state][k]); };
  walk(i, n, 1); return total;
}
function treeStationary3(P) {
  const w = [0, 1, 2].map(i => { const [j, k] = [0, 1, 2].filter(s => s !== i); return P[j][i] * P[k][i] + P[j][k] * P[k][i] + P[k][j] * P[j][i]; });
  const s = w[0] + w[1] + w[2]; return w.map(x => x / s);
}

test('presets are row-stochastic and the initial laws are laws', () => {
  for (const key of Object.keys(PRESETS)) { const P = preset(key); assert.deepEqual(checkMatrix(P), [], key); for (const k of Object.keys(INITIAL)) close(initialLaw(k, P.length).reduce((a, b) => a + b, 0), 1, 1e-15); }
  assert.throws(() => preset('nope'), RangeError); assert.throws(() => initialLaw('nope', 3), RangeError);
  preset('mixing3')[0][0] = 9; assert.equal(PRESETS.mixing3.P[0][0], 0.5, 'preset returns a copy');
});

test('checkMatrix flags bad rows and normalizeRows repairs them', () => {
  const bad = [[0.5, 0.6, 0], [-0.1, 0.6, 0.5], [0.2, NaN, 0.8]];
  assert.deepEqual(checkMatrix(bad).map(p => p.row), [0, 1, 2]);
  assert.match(checkMatrix(bad)[0].text, /^Row 1 sums to 1\.1, not 1\.$/);
  const fixed = normalizeRows(bad); assert.deepEqual(checkMatrix(fixed), []);
  closeVec(fixed[0], [0.5 / 1.1, 0.6 / 1.1, 0], 1e-15); closeVec(fixed[1], [0, 0.6 / 1.1, 0.5 / 1.1], 1e-15);
  assert.deepEqual(normalizeRows([[0, 0], [0.3, 0.7]])[0], [1, 0], 'an all-zero row becomes a hold');
});

test('Chapman–Kolmogorov: Pⁿ matches path enumeration, and P^(m+n) = P^m P^n', () => {
  for (const key of Object.keys(PRESETS)) {
    const P = preset(key), m = P.length;
    for (const n of [0, 1, 2, 3, 5]) { const Pn = matPow(P, n); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) close(Pn[i][j], nStepByPaths(P, n, i, j), 1e-12, `${key} n=${n} ${i}${j}`); }
    const A = matPow(P, 7), B = matMul(matPow(P, 3), matPow(P, 4)); A.forEach((r, i) => closeVec(r, B[i], 1e-13, key));
  }
  assert.throws(() => matPow(preset('mixing3'), -1), RangeError);
  // the n-step law is π₀Pⁿ, the law of total probability
  const P = preset('loop4'), pi0 = [0.1, 0.2, 0.3, 0.4], L = laws(pi0, P, 6);
  closeVec(L[6], vecMul(pi0, matPow(P, 6)), 1e-14);
  for (let j = 0; j < 4; j++) close(L[3][j], pi0.reduce((s, p, i) => s + p * nStepByPaths(P, 3, i, j), 0), 1e-14);
});

test('the three-state preset: two-step probabilities and the stationary law by the tree theorem', () => {
  const P = preset('mixing3');
  close(nStepByPaths(P, 2, 0, 0), 0.33, 1e-15); close(nStepByPaths(P, 2, 2, 0), 0.17, 1e-15);
  closeVec(stationaryLaws(P)[0], treeStationary3(P), 1e-14); closeVec(treeStationary3(P), [5 / 21, 9 / 21, 7 / 21], 1e-15);
});

test('classification: classes, closedness, periods and recurrence', () => {
  const sets = key => classify(preset(key)).classes.map(c => [c.states, c.closed, c.period]);
  assert.deepEqual(sets('mixing3'), [[[0, 1, 2], true, 1]]);
  assert.deepEqual(sets('loop4'), [[[0, 1, 2, 3], true, 1]]);
  assert.deepEqual(sets('periodic4'), [[[0, 1, 2, 3], true, 2]]);
  assert.deepEqual(sets('split4'), [[[0], false, 1], [[1, 2], true, 1], [[3], true, 1]]);
  const C = classify(preset('split4')); assert.equal(C.irreducible, false); assert.deepEqual(C.classes.map(c => c.recurrent), [false, true, true]);
  // a pure three-cycle has period 3; a state with no return has no period; cycles of lengths 2 and 3 give period 1
  assert.equal(classify([[0, 1, 0], [0, 0, 1], [1, 0, 0]]).period, 3);
  assert.deepEqual(classify([[0, 1], [0, 1]]).classes.map(c => [c.states, c.closed, c.period]), [[[0], false, null], [[1], true, 1]]);
  assert.equal(classify([[0, 1, 0], [0.5, 0, 0.5], [1, 0, 0]]).period, 1);
  assert.equal(classify([[0, 0.5, 0.5, 0], [1, 0, 0, 0], [0, 0, 0, 1], [1, 0, 0, 0]]).period, 1, 'gcd(2, 3) = 1');
  assert.equal(classify([[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0.5, 0, 0.5, 0]]).period, 2, 'cycles of lengths 4 and 2');
  // reachability by matrix powers: i → j iff (Σ_{n<m} Pⁿ)_ij > 0
  for (const key of Object.keys(PRESETS)) {
    const P = preset(key), m = P.length, R = reach(P); let S = matPow(P, 0);
    for (let n = 1; n < m; n++) S = S.map((r, i) => r.map((x, j) => x + matPow(P, n)[i][j]));
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) assert.equal(R[i][j], S[i][j] > 0, `${key} ${i}→${j}`);
  }
});

test('stationary laws solve πP = π, one per closed class', () => {
  for (const key of Object.keys(PRESETS)) for (const pi of stationaryLaws(preset(key))) { close(pi.reduce((a, b) => a + b, 0), 1, 1e-14, key); closeVec(vecMul(pi, preset(key)), pi, 1e-14, key); assert.ok(pi.every(x => x >= 0)); }
  const per = stationaryLaws(preset('periodic4')); assert.equal(per.length, 1); close(per[0][0] + per[0][2], 0.5, 1e-14, 'half the mass on {1, 3}');
  const split = stationaryLaws(preset('split4')); assert.equal(split.length, 2);
  closeVec(split[0], [0, 5 / 9, 4 / 9, 0], 1e-14); closeVec(split[1], [0, 0, 0, 1], 1e-15);
  // a mixture of the two is stationary too
  const mix = split[0].map((x, i) => 0.3 * x + 0.7 * split[1][i]); closeVec(vecMul(mix, preset('split4')), mix, 1e-14);
  closeVec(solveStationary([[0.7, 0.3], [0.6, 0.4]]), [2 / 3, 1 / 3], 1e-15, 'two states: (b, a)/(a + b)');
});

test('long-run laws: the Cesàro limit, with the hand-derived absorption probability ½ for the split chain', () => {
  const P = preset('split4');
  // from state 1: absorbed in {2, 3} with probability h = 0.3/(1 − 0.4) = ½, and in {4} with probability ½
  closeVec(longRunLaw([1, 0, 0, 0], P), [0, 5 / 18, 4 / 18, 1 / 2], 1e-12);
  closeVec(longRunLaw([0, 0, 1, 0], P), [0, 5 / 9, 4 / 9, 0], 1e-12);
  for (const key of Object.keys(PRESETS)) {
    const L = limitMatrix(preset(key)); L.forEach(r => closeVec(vecMul(r, preset(key)), r, 1e-12, key));
    // Cesàro averages of the n-step matrices approach the same limit (error ≤ const/N)
    const Q = preset(key), m = Q.length, N = 4000; let acc = Q.map(r => r.map(() => 0)), Pn = matPow(Q, 0);
    for (let n = 0; n < N; n++) { acc = acc.map((r, i) => r.map((x, j) => x + Pn[i][j] / N)); Pn = matMul(Pn, Q); }
    for (let i = 0; i < m; i++) closeVec(acc[i], L[i], 3e-3, `${key} Cesàro row ${i}`);
  }
});

test('convergence for the irreducible aperiodic presets, and its failure for the periodic one', () => {
  for (const key of ['mixing3', 'loop4']) {
    const P = preset(key), pi = stationaryLaws(P)[0];
    for (let i = 0; i < P.length; i++) { const e = P.map((_, j) => (j === i ? 1 : 0)), V = chainView(P, e, 40); assert.ok(V.tvs[40] < 1e-6, `${key} from ${i}`); closeVec(V.lim, pi, 1e-12); }
  }
  const P = preset('periodic4'), V = chainView(P, [1, 0, 0, 0], 40);
  V.path.forEach((l, n) => { const odd = l[1] + l[3]; close(odd, n % 2, 1e-12, `n=${n}`); assert.ok(V.tvs[n] >= 0.5 - 1e-12, `tv n=${n}`); });
  assert.equal(chainView([[0.5, 0.6], [0.5, 0.5]], [1, 0], 3).ok, false);
  close(tv([1, 0, 0], [0, 0.5, 0.5]), 1, 1e-15);
});

test('sample paths: seeded, moving only along positive entries, with transition and occupation frequencies near P and π', () => {
  const P = preset('mixing3');
  assert.deepEqual(samplePath(P, 0, 500, 7), samplePath(P, 0, 500, 7)); assert.notDeepEqual(samplePath(P, 0, 500, 7), samplePath(P, 0, 500, 8));
  for (const key of Object.keys(PRESETS)) { const Q = preset(key), x = samplePath(Q, 0, 5000, 3); for (let k = 1; k < x.length; k++) assert.ok(Q[x[k - 1]][x[k]] > 0, key); }
  const x = samplePath(P, 0, 200000, 11), counts = P.map(r => r.map(() => 0));
  for (let k = 1; k < x.length; k++) counts[x[k - 1]][x[k]]++;
  counts.forEach((r, i) => { const s = r.reduce((a, b) => a + b, 0); r.forEach((c, j) => close(c / s, P[i][j], 0.01, `p${i}${j}`)); });
  closeVec(occupation(x, 3), treeStationary3(P), 0.01, 'ergodic average');
  closeVec(pathTarget(P, x), treeStationary3(P), 1e-14);
  // the periodic chain: the ergodic average still converges although π_n does not
  closeVec(occupation(samplePath(preset('periodic4'), 0, 200000, 5), 4), stationaryLaws(preset('periodic4'))[0], 0.01);
  // the split chain started in {4} stays there; started in state 1 for one step it has not left
  assert.deepEqual(occupation(samplePath(preset('split4'), 3, 50, 1), 4), [0, 0, 0, 1]);
  assert.equal(pathTarget(preset('split4'), [0]), null);
});

test('practice answers are checked independently', () => {
  let two = 0, three = 0;
  for (let s = 1; s < 300; s++) {
    const p = practiceProblem(s), { P, m } = p;
    if (m === 2) two++; else three++;
    assert.deepEqual(checkMatrix(P), []); assert.ok(classify(P).aperiodic, `seed ${s}`);
    P.flat().forEach(x => close(x * 10, Math.round(x * 10), 1e-12));
    close(p.answers.step, nStepByPaths(P, p.n, p.i, p.j), 1e-12, `step ${s}`);
    close(p.answers.law, p.pi0.reduce((acc, q, i) => acc + q * nStepByPaths(P, 2, i, p.k), 0), 1e-12, `law ${s}`);
    const pi = m === 2 ? [P[1][0] / (P[0][1] + P[1][0]), P[0][1] / (P[0][1] + P[1][0])] : treeStationary3(P);
    close(p.answers.stat, pi[p.s], 1e-12, `stat ${s}`);
  }
  assert.ok(two > 50 && three > 50, `${two} two-state and ${three} three-state problems`);
});
