import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { model1, densityY, atoms, densityIntegral, makeLaw2, makeTransform2, densityY2 } from '../site/visualizations/transform-engine.js';

const html = readFileSync(new URL('../site/visualizations/change-of-variables.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../site/visualizations/change-of-variables.js', import.meta.url), 'utf8');

test('every element the controller looks up exists in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 40);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  for (const id of ['mu', 'sigma', 'rate', 'alpha', 'beta', 'probe', 'cellx', 'celly', 'cellw']) assert.match(html, new RegExp(`id="${id}-value"`));
});

test('preset chips match the controller presets, and worked-example buttons are wired', () => {
  const chips = [...html.matchAll(/data-preset="([a-z0-9]+)"/g)].map(m => m[1]);
  const chips2 = [...html.matchAll(/data-preset2="([a-z0-9]+)"/g)].map(m => m[1]);
  const loads = [...html.matchAll(/data-load="([a-z0-9]+)"/g)].map(m => m[1]);
  assert.deepEqual(chips, ['standard', 'decreasing', 'lognormal', 'cube', 'phase', 'many', 'relu', 'floor']);
  assert.deepEqual(chips2, ['standard2', 'singular', 'polar', 'fold']);
  for (const c of [...chips, ...chips2]) assert.match(js, new RegExp(`\\b${c}: \\{`), `preset ${c} defined`);
  for (const l of loads) assert.match(js, new RegExp(`\\b${l}: \\[`), `load ${l} defined`);
  // the uniform phase preset needs ±π, which the number inputs allow exactly
  assert.match(js, /phase: \{law: 'uniform', ua: -Math\.PI, ub: Math\.PI/);
});

test('form controls are labelled and plots are described', () => {
  for (const m of html.matchAll(/<input id="([a-z0-9-]+)"/g)) assert.match(html, new RegExp(`for="${m[1]}"`), `label for ${m[1]}`);
  for (const m of html.matchAll(/<select id="([a-z0-9-]+)"/g)) assert.match(html, new RegExp(`for="${m[1]}"`));
  for (const svg of ['map-plot', 'dens-plot', 'cdf-plot', 'x-plane', 'y-plane']) assert.match(html, new RegExp(`id="${svg}"[^>]*role="img"[^>]*aria-labelledby="[^"]+ [^"]+"`));
  assert.match(js, /function clear\(svg\)/, 'redraws keep <title>/<desc>');
  assert.doesNotMatch(js, /svg\.replaceChildren\(\)/);
});

test('worked-example numbers printed on the page agree with the engine', () => {
  const lecture = model1({kind: 'normal', mu: 0, sigma: 1}, {kind: 'square'});
  assert.match(html, /φ\(1\) ≈ 0\.2420/);
  assert.equal(densityY(lecture, 1).toFixed(4), '0.2420');
  const lin = makeTransform2({kind: 'linear', A: [[2, 1], [0.5, 1]]});
  assert.match(html, /≈ 0\.1061/);
  assert.equal(densityY2(makeLaw2('normal2'), lin, [0, 0]).toFixed(4), '0.1061');
  assert.equal(makeTransform2({kind: 'linear', A: [[1, 2], [0.5, 1]]}).singular, true);
  const relu = model1({kind: 'normal', mu: 0.5, sigma: 0.7}, {kind: 'relu'});
  assert.match(html, /P\(Y = 0\) ≈ 0\.2375,   ∫₀\^∞ f_Y = 0\.7625/);
  assert.equal(atoms(relu)[0].p.toFixed(4), '0.2375');
  assert.equal(densityIntegral(relu).toFixed(4), '0.7625');
});

test('page is labelled as original work with neutral sources and no private links', () => {
  assert.doesNotMatch(html, /\bthe course\b|instructor|\bin class\b|lecture|\bslides\b|syllabus|course convention/i);
  { const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? []; assert.equal(notes.length, 1, 'one CDF convention note');
    assert.match(notes[0], /this page uses/i); assert.match(notes[0], /F_Y\(y\) = P\(Y &lt; y\)/); assert.match(notes[0], /left-continuous/); }
  assert.match(html, /original illustration/);
  assert.match(html, /Supplemental:/);
  assert.match(html, /P\(Y &lt; y\)/, 'CDF convention difference is disclosed');
  for (const text of [html, js]) {
    assert.doesNotMatch(text, /drive\.google|docs\.google|elms\.umd|umd\.instructure|canvas/i);
    assert.doesNotMatch(text, /\b(gh[opsu]_|github_pat_)[A-Za-z0-9]/);
  }
  assert.match(html, /<html lang="en" data-theme="dark">/);
});
