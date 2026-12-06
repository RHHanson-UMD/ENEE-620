import test from 'node:test';
import assert from 'node:assert/strict';
import { G_PRESETS, AFFINE, gPreset, LAWS, law, expect, expectG, jensen, chord, consequences, amgm, PRACTICE_G, practiceProblem } from '../site/visualizations/jensen-engine.js';
import { createUniform } from '../site/visualizations/prng.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const FINITE = Object.keys(LAWS).filter(k => !LAWS[k].heavy);

test('quadrature reproduces exact moments of the continuous laws', () => {
  const U = law('uniform'), G = law('gamma');
  close(expect(() => 1, U), 1, 1e-12); close(expect(x => x, U), 1, 1e-12); close(expect(x => x * x, U), (1.8 ** 3 - 0.2 ** 3) / (3 * 1.6), 1e-12);
  close(expect(() => 1, G), 1, 1e-7); close(expect(x => x, G), 1.25, 1e-7); close(expect(x => x * x, G), 2.1875, 1e-6);
  close(expect(Math.exp, G), 0.5 ** -2.5, 1e-5); close(expect(x => x ** 4, G), 0.0625 * 2.5 * 3.5 * 4.5 * 5.5, 1e-4);
  // E[−log X] = −(ψ(2.5) + log 0.5), with ψ(2.5) = ψ(1/2) + 2 + 2/3 and ψ(1/2) = −γ − 2 log 2
  const psi25 = -0.5772156649015329 - 2 * Math.log(2) + 2 + 2 / 3;
  close(expectG(gPreset('neglog'), G), -(psi25 + Math.log(0.5)), 1e-5);
});

test('the gap is ≥ 0 for every convex preset and every finite-mean law', () => {
  for (const gk of Object.keys(G_PRESETS)) for (const lk of FINITE) {
    const J = jensen(gk, lk); assert.ok(J.valid);
    assert.ok(J.gap >= -1e-9, `${gk} ${lk}: ${J.gap}`);
  }
  // domain exits give +∞, and only then
  assert.equal(jensen('neglog', 'twopoint').Eg, Infinity); assert.equal(jensen('barrier', 'gamma').Eg, Infinity);
  assert.ok(Number.isFinite(jensen('barrier', 'uniform').Eg)); assert.ok(Number.isFinite(jensen('neglog', 'gamma').Eg));
});

test('the gap is 0 for affine g and for a point mass', () => {
  for (const lk of FINITE) close(jensen('exp', lk, { affine: true }).gap, 0, LAWS[lk].density ? 1e-7 : 1e-12, lk); // quadrature on a truncated range for densities
  for (const gk of Object.keys(G_PRESETS)) close(jensen(gk, 'point').gap, 0, 1e-15, gk);
  for (const lk of FINITE.filter(k => k !== 'point')) assert.ok(jensen('quartic', lk).gap > 1e-3, lk);
});

test('the concave flip reverses the sign, including E log X ≤ log EX', () => {
  for (const gk of Object.keys(G_PRESETS)) for (const lk of FINITE) {
    const a = jensen(gk, lk), b = jensen(gk, lk, { flip: true });
    if (Number.isFinite(a.gap)) close(b.gap, -a.gap, 1e-12); else assert.equal(b.gap, -Infinity);
    assert.ok(b.gap <= 1e-9, `${gk} ${lk}`);
  }
  for (const lk of ['uniform', 'gamma', 'discrete']) { const b = jensen('neglog', lk, { flip: true }); assert.ok(b.Eg <= Math.log(law(lk).mean) + 1e-12); close(b.gEX, Math.log(law(lk).mean), 1e-15); }
});

test('the supporting line touches at EX and lies below g on a dense grid', () => {
  for (const gk of Object.keys(G_PRESETS)) for (const lk of FINITE) {
    const J = jensen(gk, lk); if (!J.line) continue;
    const l = x => J.line.slope * x + J.line.intercept, g = J.g.f;
    close(l(J.EX), g(J.EX), 1e-12, `${gk} ${lk} touch`);
    for (let i = 0; i <= 8000; i++) { const x = -4 + i * 0.001; if (Number.isFinite(g(x))) assert.ok(g(x) >= l(x) - 1e-9, `${gk} ${lk} x=${x}`); }
  }
  // at a kink the subgradient lies between the one-sided slopes
  for (const [gk, x] of [['abs', 0], ['pwl', -0.4], ['pwl', 1.6]]) { const g = gPreset(gk), s = g.sub(x), h = 1e-7; assert.ok(s >= (g.f(x) - g.f(x - h)) / h - 1e-6 && s <= (g.f(x + h) - g.f(x)) / h + 1e-6, `${gk} ${x}`); }
});

test('chords lie above the graph for every preset', () => {
  const r = createUniform(41);
  for (const gk of Object.keys(G_PRESETS)) for (let i = 0; i < 400; i++) {
    const x = -3 + 6 * r(), xp = -3 + 6 * r(), a = r(), C = chord(gk, x, xp, a);
    assert.ok(C.holds, `${gk} ${x} ${xp} ${a}: ${C.lhs} > ${C.rhs}`);
  }
  assert.throws(() => chord('exp', 0, 1, 1.5), RangeError);
});

test('the infinite-mean law makes the hypothesis fail', () => {
  const J = jensen('abs', 'heavy'); assert.equal(J.valid, false); assert.equal(J.EX, Infinity); assert.equal(J.Eg, Infinity);
  close(jensen('neglog', 'heavy').Eg, -1.25, 1e-15); close(jensen('neglog', 'heavy', { flip: true }).Eg, 1.25, 1e-15); assert.equal(jensen('exp', 'heavy', { flip: true }).Eg, -Infinity); assert.equal(consequences('heavy', 2).finite, false);
});

test('consequence cards: E X² ≥ (EX)², (E|X|)ᵖ ≤ E|X|ᵖ, and exp(E log X) ≤ EX for X > 0', () => {
  for (const lk of FINITE) for (const p of [1, 1.5, 2, 3, 4]) {
    const c = consequences(lk, p);
    assert.ok(c.EX2 >= c.sqMean - 1e-9 && c.powMean <= c.EabsP + 1e-9, `${lk} p=${p}`);
    if (c.positive) assert.ok(c.gm <= c.am + 1e-9, lk); else assert.ok(Number.isNaN(c.gm));
  }
  assert.equal(consequences('twopoint', 2).positive, false); assert.equal(consequences('gamma', 2).positive, true);
  close(consequences('point', 2).gm, 0.8, 1e-15); assert.throws(() => consequences('uniform', 0.5), RangeError);
});

test('AM–GM holds on random positive tuples (fixed seed), with equality for equal entries', () => {
  const r = createUniform(2026);
  for (let t = 0; t < 2000; t++) {
    const n = 2 + Math.floor(r() * 6), xs = Array.from({ length: n }, () => 0.01 + 10 * r()), raw = xs.map(() => r() + 0.01), sum = raw.reduce((s, v) => s + v, 0);
    for (const ws of [undefined, raw.map(v => v / sum)]) { const { am, gm } = amgm(xs, ws); assert.ok(gm <= am * (1 + 1e-12), `${am} ${gm}`); }
  }
  const e = amgm([1.7, 1.7, 1.7]); close(e.am, e.gm, 1e-14); assert.throws(() => amgm([1, 0]), RangeError);
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), f = PRACTICE_G[P.g].f;
    close(P.atoms.reduce((a, t) => a + t.p, 0), 1, 1e-12);
    let EX = 0, Eg = 0; for (const { x, p } of P.atoms) { EX += x * p; Eg += f(x) * p; }
    close(P.answers.gEX, f(EX), 1e-12); close(P.answers.Eg, Eg, 1e-12); close(P.answers.gap, Eg - f(EX), 1e-12); assert.ok(P.answers.gap >= -1e-12);
  }
  assert.equal(AFFINE.f(1), 1);
});
