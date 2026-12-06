// Static site checks for site/ (issue #9): links and anchors, unique ids, ids used by page scripts, form labels,
// JavaScript syntax and the theme toggle. Each check is also run on deliberately broken fixtures to prove it fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { checkLinks, checkUniqueIds, checkScriptIds, checkLabels, checkSyntax, outside } from './lib/static-checks.js';
import { writeFixtures, EXPECTED } from './lib/static-fixtures.js';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const CHECKS = { links: checkLinks, ids: checkUniqueIds, scriptIds: checkScriptIds, labels: checkLabels };

for (const [name, check] of Object.entries(CHECKS)) {
  test(`site: ${name} check finds nothing`, () => assert.deepEqual(check(site), []));
}
test('site: every JavaScript file parses', () => assert.deepEqual(checkSyntax(site), []));
test('site: the anchor links on the index, review page and reference sheet exist and resolve', () => {
  const read = f => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
  const EXPECTED_ANCHORS = {
    'index.html': ['#topics', '#path'],
    'review.html': ['#chapters', '#problem', '#tally'],
    'reference.html': ['#conventions', '#mastery', '#ref-area-probability-foundations', '#ref-probability-spaces', '#ref-distributions', '#ref-joint-laws', '#ref-conditioning', '#ref-conditional-expectation', '#ref-gaussian-vectors', '#ref-convergence-modes'],
  };
  for (const [page, anchors] of Object.entries(EXPECTED_ANCHORS)) for (const a of anchors) assert.ok(read(page).includes(`href="${a}"`), `${page} ${a}`);
  assert.equal(checkLinks(site).filter(p => /#/.test(p)).length, 0);
});

test('fixtures: each check reports exactly the planted defects', () => {
  const root = writeFixtures();
  try {
    for (const [name, check] of Object.entries(CHECKS)) assert.deepEqual(check(root), EXPECTED[name], name);
    const syntax = checkSyntax(root);
    assert.deepEqual(syntax.map(p => p.split(':')[0]).sort(), EXPECTED.syntax);
    for (const p of syntax) assert.match(p, /SyntaxError/);
  } finally { rmSync(dirname(root), { recursive: true, force: true }); }
});

test('theme toggle: restores a stored theme, toggles, persists, and works when storage is blocked', () => {
  const code = readFileSync(new URL('../site/assets/course.js', import.meta.url), 'utf8');
  const run = storage => {
    const listeners = [], toggle = { textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener: (t, f) => listeners.push(f) };
    const root = { dataset: { theme: 'dark' } };
    runInNewContext(code, { document: { documentElement: root, getElementById: id => (id === 'theme-toggle' ? toggle : null) }, localStorage: storage });
    return { root, toggle, click: () => listeners.forEach(f => f()) };
  };
  const mem = new Map([['learning-lab-theme', 'light']]);
  const a = run({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.equal(a.root.dataset.theme, 'light'); assert.equal(a.toggle.attrs['aria-label'], 'Switch to dark theme');
  a.click(); assert.equal(a.root.dataset.theme, 'dark'); assert.equal(mem.get('learning-lab-theme'), 'dark'); assert.equal(a.toggle.attrs['aria-label'], 'Switch to light theme');
  const b = run({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  assert.equal(b.root.dataset.theme, 'dark'); b.click(); assert.equal(b.root.dataset.theme, 'light');
});

test('every page has the theme toggle that course.js expects', () => {
  for (const f of ['index.html', 'review.html', 'reference.html']) assert.match(readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8'), /id="theme-toggle"/, f);
});

test('outside: containment by path, not by string prefix', () => {
  const root = join(parse(process.cwd()).root, 'w', 'site');
  assert.equal(outside(root, join(root, 'a.html')), false);
  assert.equal(outside(root, join(root, '..notes.html')), false);
  assert.equal(outside(root, root), false);
  assert.equal(outside(root, join(root, '..', 'site-sibling', 'x.html')), true);
  assert.equal(outside(root, join(root, '..')), true);
  assert.equal(outside(root, join(parse(root).root, 'x.html')), true);
});
