import test from 'node:test';
import assert from 'node:assert/strict';
import { V, PRESETS, normalise, analyse, status, events, FAMILY, groupGap, GROUPINGS, practiceProblem } from '../site/visualizations/condind-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('every preset is a probability table, and its claimed independence and conditional-independence status holds exactly', () => {
  for (const [key, P] of Object.entries(PRESETS)) {
    const A = analyse(P.w()); close(A.px.reduce((s, v) => s + v, 0), 1, 1e-14);
    assert.deepEqual(status(A), P.expect, `${key}: gaps ${A.indepGap} ${A.ciGap}`);
    if (!P.expect.indep) assert.ok(A.indepGap > 1e-3, key); if (!P.expect.ci) assert.ok(A.ciGap > 1e-3, key);
  }
});

test('the chain passes X ⫫ Z | Y and fails X ⫫ Z, by a direct factorization independent of the analyser', () => {
  const p = normalise(PRESETS.chain.w());
  for (const y of V) { const py = V.reduce((s, x) => s + V.reduce((t, z) => t + p[x][y][z], 0), 0);
    for (const x of V) for (const z of V) close(p[x][y][z] * py, V.reduce((s, zz) => s + p[x][y][zz], 0) * V.reduce((s, xx) => s + p[xx][y][z], 0), 1e-15); }
  const pxz = (x, z) => V.reduce((s, y) => s + p[x][y][z], 0), px = x => V.reduce((s, z) => s + pxz(x, z), 0), pz = z => V.reduce((s, x) => s + pxz(x, z), 0);
  assert.ok(Math.abs(pxz(0, 0) - px(0) * pz(0)) > 0.02);
});

test('editing one weight of a conditionally independent table generally breaks the factorization; scaling all weights does not', () => {
  const w = PRESETS.fork.w(), w2 = w.map(a => a.map(b => [...b])); w2[1][2][0] += 0.05;
  assert.ok(!status(analyse(w2)).ci);
  const w3 = w.map(a => a.map(b => b.map(v => 7 * v))); assert.deepEqual(status(analyse(w3)), status(analyse(w)));
  assert.throws(() => analyse(V.map(() => V.map(() => V.map(() => 0)))), RangeError);
});

test('events: a single triple can factor by coincidence, but conditional independence of the variables makes every triple factor', () => {
  for (const key of ['fork', 'chain']) for (const a of V) for (const b of V) for (const c of V) { const E = events(PRESETS[key].w(), a, b, c); close(E.pabc, E.prodC, 1e-15, `${key} ${a}${b}${c}`); }
  let failures = 0; for (const a of V) for (const b of V) for (const c of V) { const E = events(PRESETS.collider.w(), a, b, c); if (Math.abs(E.pabc - E.prodC) > 1e-9) failures++; }
  assert.ok(failures > 10);
});

test('grouping: disjoint groups of a mutually independent family are independent given a third group; overlapping groups are not', () => {
  close(FAMILY.flat().reduce((s, v) => s + v, 0), 4, 1e-14);
  assert.ok(groupGap(GROUPINGS.disjoint.groups) < 1e-15); assert.ok(groupGap(GROUPINGS.disjoint2.groups) < 1e-15);
  assert.ok(groupGap(GROUPINGS.overlap.groups) > 0.01);
});

test('practice answers are checked independently against an enumerated table', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s); let joint = 0, px = 0, pz = 0; close(P.p.reduce((t, v) => t + v, 0), 1, 1e-15); assert.equal(P.p.length, 3);
    // Enumerate the full table of (Y, X, Z) with X, Z ∈ {0, 1} drawn separately given Y.
    for (const y of [0, 1, 2]) for (const x of [0, 1]) for (const z of [0, 1]) { const pr = P.p[y] * (x ? P.a[y] : 1 - P.a[y]) * (z ? P.b[y] : 1 - P.b[y]); if (x && z) joint += pr; if (x) px += pr; if (z) pz += pr; }
    close(P.answers.joint, joint, 1e-15); close(P.answers.product, px * pz, 1e-15); close(P.answers.given, P.a[2] * P.b[2], 1e-15);
    assert.ok(Math.abs(P.answers.joint - P.answers.product) > 1e-4);
  }
});
