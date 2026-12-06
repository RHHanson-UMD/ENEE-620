import test from 'node:test';
import assert from 'node:assert/strict';
import { pmfAtoms, PMFS, pmfF, pmfFplus, PDFS, spike, smallInterval, mixture, decompose, cantorF, cantorLevel, practiceProblem } from '../site/visualizations/laws-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const GL = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889], [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];
function quad(f, l, r, m = 400) { let s = 0; for (let k = 0; k < m; k++) { const a = l + ((r - l) * k) / m, b = l + ((r - l) * (k + 1)) / m; for (const [t, w] of GL) s += (w * (b - a)) / 2 * f((a + b) / 2 + ((b - a) / 2) * t); } return s; }

test('every pmf sums to 1 and its staircase CDF jumps by p(x) at each atom', () => {
  for (const kind of Object.keys(PMFS)) for (const lam of [0.5, 2.5, 7]) {
    const A = pmfAtoms(kind, lam); close(A.reduce((s, [, p]) => s + p, 0), 1, 1e-14, kind);
    for (const [x, p] of A.slice(0, 12)) { close(pmfFplus(A, x) - pmfF(A, x), p, 1e-15); close(pmfF(A, x), pmfF(A, x - 1e-9), 1e-15, 'left-continuous'); }
  }
});

test('every pdf integrates to 1 by quadrature, its CDF is its integral, and f = F′ where f is continuous', () => {
  for (const [k, L] of Object.entries(PDFS)) {
    const [a, b] = L.support, br = [a, ...(L.kinks ?? []), b]; let tot = 0; for (let i = 0; i + 1 < br.length; i++) tot += quad(L.f, br[i], br[i + 1]); close(tot, 1, 1e-12, k);
    for (const x of [-0.5, 0.3, 0.9, 1.7, 2.6, 4]) {
      const lo = Math.max(a, Math.min(x, b)); let I = 0; const pts = [a, ...(L.kinks ?? []).filter(t => t < lo), lo]; for (let i = 0; i + 1 < pts.length; i++) I += quad(L.f, pts[i], pts[i + 1], 80); close(L.F(x), x <= a ? 0 : I, 1e-12, `${k} F(${x})`);
      if (!(L.kinks ?? []).includes(x) && x !== 0) { const e = 1e-5; close((L.F(x + e) - L.F(x - e)) / (2 * e), L.f(x), 1e-8, `${k} F′(${x})`); }
    }
  }
});

test('a density is not a probability: the spike family has unbounded peaks and total mass 1, and f·dx → P as dx → 0', () => {
  for (const c of [0, 1, 5, 30]) { close(quad(x => spike.f(c, x), 0, 1), 1, 1e-10, `c=${c}`); assert.equal(spike.f(c, 1 - 1e-12) > c, true); }
  for (const x of [0.5, 0.9, 0.99]) { let prev = Infinity; for (const dx of [0.1, 0.01, 0.001, 1e-4]) { const S = smallInterval(12, x, dx), err = Math.abs(S.fdx - S.P) / S.P; assert.ok(err < prev); prev = err; } assert.ok(prev < 2e-3); }
});

test('the decomposition recovers α, the atoms and the continuous part from the mixed CDF alone', () => {
  for (const [pdf, pmf] of [['gamma2', 'four'], ['tri', 'four'], ['logistic', 'four']]) for (const alpha of [0, 0.3, 0.65, 1]) {
    const M = mixture(alpha, pdf, pmf), view = [-8, 12], D = decompose(M.F, M.Fplus, view);
    close(D.alpha, alpha, 1e-9, `${pdf} ${alpha}`);
    const want = M.atoms.filter(([x, p]) => p > 1e-12 && x >= view[0] && x < view[1]);
    assert.equal(D.jumps.length, want.length, `${pdf} ${alpha} count`);
    want.forEach(([x, p]) => { const j = D.jumps.find(([y]) => Math.abs(y - x) < 1e-7); assert.ok(j, `atom ${x}`); close(j[1], p, 1e-10); });
    if (alpha > 0) for (let x = view[0]; x < view[1]; x += 0.37) close(D.Fcont(x), M.Fc(x), 1e-8, `${pdf} Fc(${x})`);
  }
});

test('the Cantor iterates converge in sup norm, with the level set shrinking and its density growing', () => {
  let prevSup = Infinity;
  for (let n = 0; n <= 12; n++) {
    let sup = 0; for (let i = 0; i <= 3000; i++) { const x = i / 3000; sup = Math.max(sup, Math.abs(cantorF(n, x) - cantorF(Infinity, x))); }
    assert.ok(sup <= 2 ** -n + 1e-12, `level ${n}: ${sup}`); assert.ok(sup <= prevSup + 1e-15); prevSup = sup;
    const L = cantorLevel(n); close(L.length * L.height, 1, 1e-12);
  }
  for (const [x, v] of [[1 / 3, 0.5], [2 / 3, 0.5], [1 / 9, 0.25], [0.25, 1 / 3], [0.75, 2 / 3]]) close(cantorF(Infinity, x), v, 1e-12, `C(${x})`);
  let mono = true; for (let i = 1; i <= 2000; i++) mono &&= cantorF(Infinity, i / 2000) >= cantorF(Infinity, (i - 1) / 2000); assert.ok(mono);
});

test('practice answers are checked against the mixed law', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), atoms = [[0.5, (1 - P.alpha) * P.s], [1.5, (1 - P.alpha) * (1 - P.s)]], U = x => P.alpha * Math.min(Math.max(x / 2, 0), 1);
    const lt = x => U(x) + pmfF(atoms, x), le = x => U(x) + pmfFplus(atoms, x);
    close(P.answers.F1, lt(1), 1e-15); close(P.answers.atom, le(1.5) - lt(1.5), 1e-15); close(P.answers.closed, le(1.5) - lt(0.5), 1e-15);
  }
});
