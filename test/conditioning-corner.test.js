// The axis corner of the conditioning-limits figures at desktop size: for every model, the first x tick label and the
// lowest y tick label ("0" on the CDF and density axes) are at least 1 px apart on screen. Label boxes are estimated
// from the font size: ascent 0.98 em, descent 0.3 em, 0.6 em per character, which reproduces the overlap measured in
// a browser with the earlier 16-unit tick offset. The figures are 440 units wide and render about 518 px wide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { axisOffsets, tickList } from '../site/visualizations/conditioning-limits.js';
import { makeModel } from '../site/visualizations/conditioning-engine.js';

const FONT = 11, SCALE = 518 / 440, ML = 52;
const box = (x, base, text, anchor) => { const w = 0.6 * FONT * String(text).length, l = anchor === 'end' ? x - w : x - w / 2; return { l, r: l + w, t: base - 0.98 * FONT, b: base + 0.3 * FONT }; };
/** Screen-pixel separation of the two corner labels: the larger of the horizontal and vertical gaps (negative = overlap). */
function cornerGap(off, xLabel) {
  const axis = 0, x = box(ML, axis + off.xTick, xLabel, 'middle'), y = box(ML - 6, axis + off.yTick, '0', 'end');
  return Math.max(x.l - y.r, y.l - x.r, x.t - y.b, y.t - x.b) * SCALE;
}

test('the corner labels are at least 1 px apart for every model at desktop size', () => {
  for (const kind of ['triangle', 'sum', 'gauss', 'atom']) {
    const [x0, x1] = makeModel({ kind }).xRange, first = tickList(x0, x1)[0];
    assert.ok(Math.abs(first[0] - x0) < 1e-9, `${kind}: the first x tick is at the corner`);
    const label = String(first[1]).replace(/-/g, '−'), gap = cornerGap(axisOffsets(false), label);
    assert.ok(gap >= 1, `${kind}: corner labels "${label}" and "0" are ${gap.toFixed(2)} px apart`);
  }
});

test('the box estimate flags the earlier 16-unit offset, so the check has teeth', () => {
  assert.ok(cornerGap({ xTick: 16, yTick: 4 }, '−4') < 0);
});

test('the narrow layout keeps its offsets', () => {
  assert.deepEqual(axisOffsets(true), { xTick: 16, yTick: 4, xTitle: 8 });
});
