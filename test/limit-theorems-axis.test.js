import test from 'node:test';
import assert from 'node:assert/strict';
import { thinTicks, weakAxis } from '../site/visualizations/limit-theorems.js';
import { LAWS } from '../site/visualizations/limit-theorems-engine.js';

// The running-means figure: H = 340, top margin 14, bottom margin 36·scale, label gap 15·scale (scale 1 wide, 1.45 narrow).
const parse = s => Number(s.replace(/−/g, '-'));

test('the running-means y axis always keeps the centre tick, with distinct labels that parse back within half a step', () => {
  for (const key of Object.keys(LAWS)) for (const eps of [0.02, 0.05, 0.15, 0.3, 0.6, 1]) for (const seed of [1, 7, 20]) for (const scale of [1, 1.45]) {
    const { c, h, yt } = weakAxis(key, eps, seed), H = 340, t = 14, b = 36 * scale;
    const py = y => t + (c + h - y) / (2 * h) * (H - t - b);
    const kept = thinTicks(yt, py, 15 * scale, c), at = `${key} ε=${eps} seed=${seed} scale=${scale}`;
    assert.ok(kept.some(([v]) => v === c), `centre kept: ${at}`);
    assert.equal(c, LAWS[key].center, at);
    const labels = kept.map(([, s]) => s);
    assert.equal(new Set(labels).size, labels.length, `distinct labels: ${at}`);
    for (const [v, s] of kept) assert.ok(Math.abs(parse(s) - v) <= 0.005 + 1e-12, `${s} vs ${v}: ${at}`);
    for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) assert.ok(Math.abs(py(kept[i][0]) - py(kept[j][0])) >= 15 * scale, `spacing: ${at}`);
    // symmetric: a kept tick at c + d has its partner c − d kept too
    for (const [v] of kept) assert.ok(kept.some(([u]) => Math.abs(u + v - 2 * c) < 1e-9), `symmetric: ${at}`);
  }
});

test('the Cauchy running-means axis shows the median 0 at the centre, not the band edge', () => {
  const { c, h, yt } = weakAxis('cauchy', 0.15, 1), py = y => 14 + (c + h - y) / (2 * h) * (340 - 14 - 36);
  const labels = thinTicks(yt, py, 15, c).map(([, s]) => s);
  assert.ok(labels.includes('0.00'), labels.join(' '));
  assert.ok(!labels.includes('−0.15'), labels.join(' '));
});
