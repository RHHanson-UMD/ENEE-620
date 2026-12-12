// Shared lesson stylesheet (issue #40). lesson-common.css holds rules that five lesson stylesheets
// repeated verbatim. Each page must load it after gaussian-conditioning.css and before its own
// sheet, and no lesson sheet may carry a copy of a shared rule again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dir = new URL('../site/visualizations/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
const rules = css => css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.trim()).filter(Boolean);
const LESSONS = ['change-of-variables', 'conditioning-limits', 'convergence-modes', 'covariance-eigenbasis', 'mmse-orthogonality', 'tail-bounds', 'uncorrelated-dependent', 'characteristic-functions', 'expectation-simple-functions', 'filtering-processes', 'jensen-inequality', 'power-spectral-density', 'markov-chains', 'process-models', 'probability-spaces', 'sigma-fields-event-limits', 'conditional-probability-bayes', 'discrete-continuous-laws', 'distribution-functions', 'joint-distributions', 'independent-random-vectors', 'conditional-independence', 'conditional-expectation-identities', 'tower-smoothing', 'conditional-expectation-operator', 'joint-gaussian', 'real-sequences-cauchy', 'limit-theorems', 'martingales', 'product-spaces'];

test('each lesson page loads the stylesheets in cascade order', () => {
  for (const name of LESSONS) {
    const hrefs = [...read(`${name}.html`).matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
    assert.deepEqual(hrefs, ['../assets/styles.css', './gaussian-conditioning.css', './lesson-common.css', `./${name}.css`], name);
  }
});

test('shared rules live only in lesson-common.css', () => {
  const shared = new Set(rules(read('lesson-common.css')));
  assert.ok(shared.size >= 13, 'shared block present');
  for (const name of LESSONS) {
    const dup = rules(read(`${name}.css`)).filter(r => shared.has(r));
    assert.deepEqual(dup, [], `${name}.css repeats shared rules`);
  }
});
