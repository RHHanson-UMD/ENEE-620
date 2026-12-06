import test from 'node:test';
import assert from 'node:assert/strict';
import { LAWS, ATOMS, PMF, PAIRS, g, rectangle, marginalLimit, h, regionExact, staircase, band, curveYpdf, lcg, practiceProblem } from '../site/visualizations/joint-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
/** Composite Gauss–Legendre on [l, r] with m panels. */
const GL = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889], [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];
function quad1(f, l, r, m = 40) { let s = 0; for (let k = 0; k < m; k++) { const a = l + ((r - l) * k) / m, b = l + ((r - l) * (k + 1)) / m; for (const [t, w] of GL) s += (w * (b - a)) / 2 * f((a + b) / 2 + ((b - a) / 2) * t); } return s; }
const quad2 = (f, x0, x1, y0, y1, m = 40) => quad1(x => quad1(y => f(x, y), y0, y1, m), x0, x1, m);

test('every law is a CDF: limits, monotone corners, and marginals from sending one argument to +∞', () => {
  for (const [k, L] of Object.entries(LAWS)) {
    const [lo, hi] = L.view, big = 60;
    close(L.F(big, big), 1, 1e-12, k); close(L.F(lo - 50, big), 0, 1e-12, k); close(L.F(big, lo - 50), 0, 1e-12, k);
    for (const a of [lo, (lo + hi) / 3, (lo + hi) / 2, hi]) { close(L.F(a, big), L.FX(a), 1e-12, `${k} FX ${a}`); close(L.F(big, a), L.FY(a), 1e-12, `${k} FY ${a}`); }
    const r = lcg(7); for (let i = 0; i < 300; i++) { const x = [lo + (hi - lo) * r(), lo + (hi - lo) * r()].sort((u, v) => u - v), y = [lo + (hi - lo) * r(), lo + (hi - lo) * r()].sort((u, v) => u - v); assert.ok(rectangle(k, x[0], x[1], y[0], y[1]).prob >= -1e-14, k); }
  }
  const M = marginalLimit('logistic', 0.7, [0, 2, 5, 10, 20]); assert.ok(M.values.every((v, i, a) => i === 0 || v > a[i - 1])); close(M.values.at(-1), M.limit, 1e-8);
});

test('the rectangle formula matches direct integration, enumeration, and the curve measure', () => {
  const boxes = [[0.1, 0.6, 0.2, 0.9], [0.35, 0.95, 0.05, 0.4], [-0.3, 0.5, 0.5, 1.4]];
  for (const k of ['quad', 'quadprod', 'tilt', 'uniform']) for (const [a1, b1, a2, b2] of boxes) {
    const clip = t => Math.min(Math.max(t, 0), 1), d = quad2(LAWS[k].pdf, clip(a1), clip(b1), clip(a2), clip(b2), 4);
    close(rectangle(k, a1, b1, a2, b2).prob, d, 1e-12, `${k} ${a1}`);
  }
  for (const [a1, b1, a2, b2] of [[-1, 0.5, -2, 1], [0.3, 3, 0.2, 2.5]]) close(rectangle('logistic', a1, b1, a2, b2).prob, quad2(LAWS.logistic.pdf, a1, b1, a2, b2), 1e-10, 'logistic');
  // atoms: half-open rectangles include the lower-left edge, so the atom at the corner (a₁, a₂) counts
  for (const [a1, b1, a2, b2] of [[0, 0.5, 0, 1], [0.5, 1.01, 0.5, 1], [0, 1, 0.5, 0.5001], [0.25, 0.75, -1, 2]]) {
    let e = 0; ATOMS.forEach((x, i) => ATOMS.forEach((y, j) => { if (x >= a1 && x < b1 && y >= a2 && y < b2) e += PMF[i][j]; }));
    close(rectangle('atoms', a1, b1, a2, b2).prob, e, 1e-15, `atoms ${a1},${a2}`);
  }
  close(LAWS.atoms.F(0.5, 0.5), PMF[0][0], 1e-15, 'left-continuous: the atom at (0.5, 0.5) is excluded');
  for (const [a1, b1, a2, b2] of [[0.1, 0.4, 0.3, 0.8], [0, 1, 0.5, 0.86], [0.55, 0.9, 0.1, 0.45]]) {
    const n = 200000; let c = 0; for (let i = 0; i < n; i++) { const x = (i + 0.5) / n, y = g(x); if (x >= a1 && x < b1 && y >= a2 && y < b2) c++; }
    close(rectangle('curve', a1, b1, a2, b2).prob, c / n, 2e-5, `curve ${a1}`);
  }
});

test('the staircase from F brackets the exact region probability and converges', () => {
  for (const k of ['quad', 'tilt', 'uniform']) {
    const ex = regionExact(k), d = quad1(x => quad1(y => LAWS[k].pdf(x, y), 0, h(x), 4), 0, 1, 8); close(ex, d, 1e-12, k);
    let prev = Infinity;
    for (const n of [2, 4, 8, 16, 64, 256]) { const S = staircase(k, n); assert.ok(S.lower <= ex + 1e-15 && ex <= S.upper + 1e-15, `${k} ${n}`); const w = S.upper - S.lower; assert.ok(w < prev); prev = w; }
    assert.ok(staircase(k, 256).upper - staircase(k, 256).lower < 0.004, k);
  }
  close(regionExact('uniform'), 0.25 + 0.5 / 4, 1e-14);
});

test('marginals do not determine the joint law: both same-marginal pairs agree to 1e−12 while a joint probability differs', () => {
  for (const [p, q] of Object.values(PAIRS)) {
    for (let t = -0.2; t <= 1.2; t += 0.05) { close(LAWS[p].FX(t), LAWS[q].FX(t), 1e-12); close(LAWS[p].FY(t), LAWS[q].FY(t), 1e-12); close(LAWS[p].F(t, 9), LAWS[q].F(t, 9), 1e-12); close(LAWS[p].F(9, t), LAWS[q].F(9, t), 1e-12); }
    assert.ok(Math.abs(rectangle(p, 0, 0.5, 0, 0.5).prob - rectangle(q, 0, 0.5, 0, 0.5).prob) > 0.01, p);
  }
});

test('the curve law puts all its mass on the curve, while each coordinate has a pdf', () => {
  const r = lcg(2026); for (let i = 0; i < 5000; i++) { const x = r(), y = g(x); assert.ok(Math.abs(y - g(x)) === 0); assert.ok(rectangle('curve', x - 1e-9, x + 1e-9, y - 1e-6, y + 1e-6).prob > 0); }
  for (const d of [0.1, 0.01, 0.001]) { const B = band(d); assert.equal(B.prob, 1); close(B.ratio, 1 / (2 * d), 1e-9); }
  close(quad1(curveYpdf, 0.15, 0.85, 400), 1, 2e-2, 'Y pdf integrates to 1 (endpoint singularities)');
  for (const y of [0.2, 0.4, 0.5, 0.7, 0.8]) { const e = 1e-6; close((LAWS.curve.FY(y + e) - LAWS.curve.FY(y - e)) / (2 * e), curveYpdf(y), 1e-5, `Y pdf ${y}`); }
});

test('practice answers are checked against the polynomial pdf', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), f = LAWS.quad.pdf;
    close(P.answers.rect, quad2(f, P.a1, P.b1, P.a2, P.b2, 2), 1e-12); close(P.answers.marginal, quad2(f, 0, P.b1, 0, 1, 2), 1e-12); close(P.answers.strip, quad2(f, P.a1, 1, 0, P.b2, 2), 1e-12);
  }
});
