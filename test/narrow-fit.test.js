// The narrow-screen layout helpers (site/visualizations/narrow-fit.js): outside a browser, and on wide screens, every
// figure keeps its design size; tick thinning keeps the centre tick and spaces the kept labels at least `gap` apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitSize, fontScale, thinTicks, isNarrow } from '../site/visualizations/narrow-fit.js';

test('without a narrow screen the design size and font scale are kept', () => {
  assert.equal(isNarrow(), false);
  const svg = { getBoundingClientRect: () => ({ width: 279 }) };
  assert.deepEqual(fitSize(svg, 880, 300), [880, 300]);
  assert.equal(fontScale(svg, 880), 1);
});

test('thinning keeps the centre tick and the gap', () => {
  const px = v => 140 + 20 * v, ticks = [-3, -2, -1, 0, 1, 2, 3];
  assert.deepEqual(thinTicks(ticks, px, 15), ticks);
  for (const gap of [25, 45, 65]) {
    const kept = thinTicks(ticks, px, gap);
    assert.ok(kept.includes(0), `gap ${gap}`);
    for (let i = 1; i < kept.length; i++) assert.ok(px(kept[i]) - px(kept[i - 1]) >= gap, `gap ${gap}: ${kept}`);
  }
  assert.deepEqual(thinTicks([[0, '0'], [0.5, '0.5'], [1, '1']], v => 200 * v, 150).map(t => t[1]), ['0', '1']);
  assert.deepEqual(thinTicks([2, 4, 6, 8, 10], v => 10 * v, 35), [2, 6, 10]);
});
