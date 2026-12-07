// Axis labels of the power-spectral-density figures: for every family over its slider grid, every AR(1) setting on
// the grid and every band preset, each axis's tick labels are distinct and read back as their tick values to within
// half a step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spectrumAxes, arAxes, bandAxes } from '../site/visualizations/power-spectral-density.js';
import { FAMILIES, BAND_PRESETS, PARAM_RANGES } from '../site/visualizations/psd-engine.js';
import { axisTicks, stepDecimals, tickLabel } from '../site/visualizations/axis-ticks.js';

const back = s => Number(s.replace(/−/g, '-'));
function checkAxis(ticks, what) {
  assert.ok(ticks.length >= 2, `${what}: ${ticks.length} ticks`);
  const labels = ticks.map(t => t[1]), step = Math.min(...ticks.slice(1).map((t, i) => t[0] - ticks[i][0]));
  assert.equal(new Set(labels).size, labels.length, `${what}: duplicate labels ${labels.join(' ')}`);
  for (const [v, s] of ticks) assert.ok(Math.abs(back(s) - v) <= step / 2, `${what}: ${s} for ${v} (step ${step})`);
}

test('the tick helper takes its decimals from the step', () => {
  assert.deepEqual([1, 2, 5, 0.5, 0.25, 0.05, 2.5, 20].map(stepDecimals), [0, 0, 0, 1, 2, 2, 1, 0]);
  assert.deepEqual(axisTicks(0, 0.3).map(t => t[1]), ['0.00', '0.05', '0.10', '0.15', '0.20', '0.25', '0.30']);
  assert.equal(tickLabel(-1e-12, 0.1), '0.0'); assert.equal(tickLabel(-2, 1), '−2');
  for (const [a, b, s] of [[0, 1, 0.25], [0, 10, 2.5], [-3, 3, undefined], [0, 0.007, undefined]]) checkAxis(axisTicks(a, b, s), `[${a}, ${b}]`);
});

test('every figure axis has distinct labels that read back within half a step', () => {
  const grid = k => { const [lo, hi] = PARAM_RANGES[k]; return [lo, (lo + hi) / 2, hi]; };
  for (const key of Object.keys(FAMILIES)) {
    const uses = FAMILIES[key].uses, combos = uses.reduce((acc, k) => acc.flatMap(c => grid(k).map(v => ({ ...c, [k]: v }))), [{}]);
    for (const p of combos) { const A = spectrumAxes(key, p); checkAxis(A.r, `${key} R ${JSON.stringify(p)}`); checkAxis(A.s, `${key} S ${JSON.stringify(p)}`); }
  }
  for (const a of [-0.9, 0, 0.8, 0.9]) for (const s2 of [0.2, 0.6, 2]) for (const N of [32, 128]) for (const K of [1, 64]) checkAxis(arAxes(a, s2, N, K, 9).y, `AR a=${a} σ²=${s2} N=${N} K=${K}`);
  for (const key of Object.keys(BAND_PRESETS)) checkAxis(bandAxes(key).y, `band ${key}`);
});
