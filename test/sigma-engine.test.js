import test from 'node:test';
import assert from 'node:assert/strict';
import { N_OMEGA, FULL, maskName, parseClass, CLASSES, closure, generated, squaresCount, SEQS, inA, tailMembership, inLimit, envelopes, pointApprox, closedApprox, practiceProblem } from '../site/visualizations/sigma-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const brute = masks => { const s = new Set(masks); return masks.every(a => s.has(FULL & ~a)) && masks.every(a => masks.every(b => s.has(a | b))); };

test('the closure checker is right on hand-built classes, and the generated σ-field is the smallest closed class', () => {
  const C = Object.fromEntries(Object.entries(CLASSES).map(([k, v]) => [k, parseClass(v.text)]));
  assert.equal(closure(C.blocks).complement && closure(C.blocks).union, true);
  assert.equal(closure(C.chain).union, true); assert.equal(closure(C.chain).complement, false);
  assert.equal(closure(C.singles).union, false); assert.equal(closure(C.singles).complement, false);
  assert.equal(parseClass('1,7'), null); assert.deepEqual(parseClass(' ∅ ; 2,1 ; 1,2'), [0, 3]); assert.equal(maskName(FULL), 'Ω'); assert.equal(maskName(5), '{ω₁, ω₃}');
  for (const k of Object.keys(C)) {
    const G = generated(C[k]).sets; assert.ok(brute(G), k); for (const m of C[k]) assert.ok(G.includes(m), k);
    // smallest: every σ-field containing the class contains G (check against all closed supersets found by brute closure)
    let S = new Set(C[k]); for (let changed = true; changed;) { changed = false; for (const a of [...S]) for (const b of [...S, null]) { const v = b === null ? FULL & ~a : a | b; if (!S.has(v)) { S.add(v); changed = true; } } }
    assert.deepEqual([...S].sort((a, b) => a - b), G, k);
  }
  // random classes: checker agrees with brute force
  let seed = 9; const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let t = 0; t < 500; t++) { const m = [...new Set(Array.from({ length: 1 + Math.floor(r() * 6) }, () => Math.floor(r() * 32)))]; const c = closure(m); assert.equal(c.complement && c.union, brute(m)); }
  assert.equal(N_OMEGA, 5);
});

test('finite-or-cofinite: the squares have unboundedly many members and non-members', () => {
  let prev = { members: 0, nonMembers: 0 };
  for (const N of [10, 100, 1e4, 1e6]) { const S = squaresCount(N); assert.ok(S.members > prev.members && S.nonMembers > prev.nonMembers); assert.equal(S.members + S.nonMembers, N); prev = S; }
});

test('lim inf ⊆ lim sup on a dense ω grid for every preset, and both equal the limit for the convergent ones', () => {
  for (const seq of Object.keys(SEQS)) for (let i = 0; i < 1000; i++) {
    const w = i / 1000, T = tailMembership(seq, w); if (T.liminf) assert.ok(T.limsup, `${seq} ${w}`);
    const L = inLimit(seq, w), ends = (SEQS[seq].limit ?? []).flatMap(([l, r]) => [l, r]); if (L !== null && ends.every(e => Math.abs(w - e) > 0.01)) { assert.equal(T.liminf, L, `${seq} liminf ${w}`); assert.equal(T.limsup, L, `${seq} limsup ${w}`); }
  }
  // boundary points, exactly: the marching sequence keeps 0.6 and never has 0.1; the wobbling one keeps 0.75 and never has 0.25
  for (let n = 1; n < 3000; n++) { assert.ok(inA('march', n, 0.6) && !inA('march', n, 0.1)); assert.ok(inA('wobble', n, 0.75) && !inA('wobble', n, 0.25)); assert.ok(inA('shrink', n, 0.3)); }
  // the rotating window: every grid point is in infinitely often and out infinitely often
  for (let i = 0; i < 200; i++) { const T = tailMembership('rotate', i / 200); assert.ok(T.limsup && !T.liminf); }
});

test('sequential continuity: P(A_n) → P(lim A_n) for each monotone and convergent preset, with the envelopes sandwiching it', () => {
  for (const seq of ['shrink', 'grow', 'march', 'wobble']) {
    const S = SEQS[seq]; for (const n of [1, 3, 10, 50]) { const len = S.A(n).reduce((t, [l, r]) => t + (r - l), 0); close(S.P(n), len, 1e-15, `${seq} P(${n})`); }
    close(S.P(20000), S.Plim, 1e-4, seq);
  }
  for (let n = 1; n < 1000; n++) { const a = SEQS.shrink.P(n), b = SEQS.shrink.P(n + 1); assert.ok(b < a); assert.ok(SEQS.grow.P(n + 1) > SEQS.grow.P(n)); }
  let prevC = -1, prevB = 2;
  for (const n of [1, 2, 5, 10, 40, 200, 2000]) {
    const E = envelopes(n), P = SEQS.wobble.P(n); assert.ok(E.PC <= P + 1e-15 && P <= E.PB + 1e-15, `${n}`); assert.ok(E.PC >= prevC - 1e-15 && E.PB <= prevB + 1e-15); prevC = E.PC; prevB = E.PB;
  }
  close(envelopes(20000).PC, 0.5, 2e-5); close(envelopes(20000).PB, 0.5, 2e-5);
});

test('points and closed intervals: P([a, b]) = P([a, b)) = b − a and P({b}) = 0, as limits of half-open intervals', () => {
  for (const [a, b] of [[0.1, 0.4], [0.25, 0.9], [0, 0.5]]) { close(closedApprox(a, b, 1e7), b - a, 1e-6); close(pointApprox(b, 1e7), 0, 1e-6); for (const n of [1, 10, 100]) assert.ok(pointApprox(b, n) <= 1 / n + 1e-15); }
});

test('practice answers are checked against interval lengths and a tail union', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), A = n => [P.p / n, P.q + P.r / n];
    const [l4, r4] = A(4); close(P.answers.P4, r4 - l4, 1e-15); close(P.answers.Plim, A(1e9)[1] - A(1e9)[0], 1e-8);
    let lo = Infinity, hi = -Infinity; for (let k = 2; k < 200000; k++) { const [l, r] = A(k); lo = Math.min(lo, l); hi = Math.max(hi, r); } close(P.answers.Punion, hi - lo, 1e-5);
  }
});
