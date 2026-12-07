// Axis labels of the filtering-processes figures: for every input × filter over a grid of slider values, every
// discrete-time setting on a grid and every spectral-estimation setting on a grid, each axis's tick labels are
// distinct and read back as their tick values to within half a step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shapingView, shapingAxes, pathAxes, estimationAxes } from '../site/visualizations/filtering-processes.js';
import { INPUTS, FILTERS, PARAM_RANGES, simulatePath, resonance } from '../site/visualizations/filter-engine.js';

const back = s => Number(s.replace(/−/g, '-').replace('π', ''));
function checkAxis(ticks, what, numeric = true) {
  assert.ok(ticks.length >= 2, `${what}: ${ticks.length} ticks`);
  const labels = ticks.map(t => t[1]);
  assert.equal(new Set(labels).size, labels.length, `${what}: duplicate labels ${labels.join(' ')}`);
  if (!numeric) return;
  const step = Math.min(...ticks.slice(1).map((t, i) => t[0] - ticks[i][0]));
  for (const [v, s] of ticks) assert.ok(Math.abs(back(s) - v) <= step / 2, `${what}: ${s} for ${v} (step ${step})`);
}
const grid = k => { const [lo, hi] = PARAM_RANGES[k]; return [lo, (lo + hi) / 2, hi]; };
const combos = keys => keys.reduce((acc, k) => acc.flatMap(c => grid(k).map(v => ({ ...c, [k]: v }))), [{}]);

test('spectra figure: every input × filter over the slider grid', () => {
  for (const x of Object.keys(INPUTS)) for (const f of Object.keys(FILTERS)) for (const ip of combos(INPUTS[x].uses)) for (const fp of combos(FILTERS[f].uses)) {
    const A = shapingAxes(shapingView(x, f, ip, fp)), what = `${x}/${f} ${JSON.stringify({ ...ip, ...fp })}`;
    checkAxis(A.xticks, `${what} x`); checkAxis(A.yticks, `${what} y`);
  }
  // the reported case: a lowpass input with small density
  const y = shapingAxes(shapingView('band', 'rc', { P: 2, B: 4 }, { fc: 2 })).yticks.map(t => t[1]);
  assert.deepEqual(y, ['0.00', '0.05', '0.10', '0.15', '0.20', '0.25']);
});

test('discrete-time figures: both filters over a grid of a, L, σ², N and seeds', () => {
  for (const s2 of [0.2, 0.5, 2]) for (const N of [500, 8000]) for (const seed of [1, 4, 99]) {
    for (const a of [-0.95, -0.5, 0, 0.7, 0.95]) { const A = pathAxes(simulatePath('ar', { a }, s2, N, seed)); for (const k of ['path', 'ry']) { checkAxis(A[k].xticks, `ar ${a} ${k} x`); checkAxis(A[k].yticks, `ar a=${a} σ²=${s2} N=${N} seed=${seed} ${k} y`); } }
    for (const L of [1, 5, 20]) { const A = pathAxes(simulatePath('ma', { L }, s2, N, seed)); for (const k of ['path', 'ry']) checkAxis(A[k].yticks, `ma L=${L} σ²=${s2} N=${N} seed=${seed} ${k} y`); }
  }
});

test('estimation figures: a grid of pole radius and angle', () => {
  for (const r of [0.5, 0.75, 0.9, 0.97]) for (const th of [0.05, 0.3, 0.5, 0.95]) {
    const A = estimationAxes(resonance(r, th * Math.PI));
    checkAxis(A.per.yticks, `r=${r} θ=${th} dB`); checkAxis(A.per.xticks, 'ω', false); checkAxis(A.vr.xticks, 'K', false); checkAxis(A.vr.yticks, 'relvar', false);
  }
});
