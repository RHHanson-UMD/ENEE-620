import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, DIAGRAM_WIDE, diagramNarrow, diagramLayout, chainReadout, classReadout, pathState, problemText, solutionText, grade, fmt, vec } from '../site/visualizations/markov-chains.js';
import { PRESETS, INITIAL, preset, matPow, practiceProblem } from '../site/visualizations/markov-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/markov-chains.html');
const js = read('visualizations/markov-chains.js');

test('every element id used by the controller exists exactly once, including the 4 × 4 matrix cells', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['cn-value', 'sN-value']) ids.add(id);
  for (let i = 1; i <= 4; i++) { ids.add(`rs${i}`); for (let j = 1; j <= 4; j++) ids.add(`p${i}${j}`); }
  assert.ok(ids.size > 50, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and defaults, options and the default matrix match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="(?:range|number)"[^>]*value="${v}"`), k);
  }
  for (const [sel, table] of [['preset', PRESETS], ['init', INITIAL]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(table), sel);
    for (const [, v, label] of opts) assert.equal(label, table[v].label, `${sel} ${v}`);
  }
  const P = preset(DEFAULTS.preset);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const want = i < P.length && j < P.length ? P[i][j] : (i === j ? 1 : 0);
    assert.match(html, new RegExp(`id="p${i + 1}${j + 1}" type="number"[^>]*value="${want}"`), `p${i + 1}${j + 1}`);
  }
  assert.match(html, /<tr data-row="4" hidden>/);
  for (const chip of html.matchAll(/data-load="([^"]+)"/g)) assert.ok(chip[1] in PRESETS, chip[1]);
});

test('readouts: n-step law, stationary laws, long-run law, classes and a path', () => {
  const R = chainReadout(preset('mixing3'), 'one', 1);
  assert.equal(R.pin, '(0.5000, 0.3000, 0.2000)'); assert.equal(R.pi, '(0.2381, 0.4286, 0.3333)'); assert.equal(R.lim, R.pi); assert.match(R.status, /^Irreducible and aperiodic/);
  const S = chainReadout(preset('split4'), 'one', 0);
  assert.equal(S.pi, '(0.0000, 0.5556, 0.4444, 0.0000) or (0.0000, 0.0000, 0.0000, 1.0000), and their mixtures');
  assert.equal(S.lim, '(0.0000, 0.2778, 0.2222, 0.5000)'); assert.match(S.status, /^Reducible with 2 closed classes/);
  assert.match(chainReadout(preset('periodic4'), 'one', 3).status, /^Irreducible with period 2/);
  assert.match(chainReadout([[0.5, 0.6], [0.5, 0.5]], 'one', 1).status, /Row 1 sums to 1\.1, not 1\./);
  const K = classReadout(preset('split4'));
  assert.equal(K.count, '3'); assert.equal(K.summary, 'reducible, 2 closed classes');
  assert.deepEqual(K.rows, [['{1}', 'no', 'transient', '1'], ['{2, 3}', 'yes', 'recurrent', '1'], ['{4}', 'yes', 'recurrent', '1']]);
  assert.equal(classReadout(preset('periodic4')).summary, 'irreducible, period 2');
  const W = pathState(preset('mixing3'), 0, 2000, 1); assert.equal(W.path.length, 2000); assert.ok(W.err < 0.05, W.err); assert.match(W.status, /^Irreducible/);
  assert.equal(vec([0.25, 0.75]), '(0.2500, 0.7500)'); assert.equal(fmt(-Infinity), '−∞');
});

test('conventions, statements, sources and scope are stated neutrally', () => {
  assert.match(html, /P\(X_\{n\+1\} = j \| X_n = i, X_\{n−1\} = i_\{n−1\}, …, X₀ = i₀\) = P\(X_\{n\+1\} = j \| X_n = i\)/);
  assert.match(html, /A comma in a conditioning event means intersection/);
  assert.match(html, /X_\{n\+1\} ⫫ \(X₀, …, X_\{n−1\}\) \| X_n/);
  assert.match(html, /1_A is the indicator of the event A/); assert.match(html, /a\.s\. \(almost surely\) means with probability 1/);
  const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];
  assert.equal(notes.length, 1); assert.match(notes[0], /Some references write column-stochastic[\s\S]*this page uses row-stochastic matrices, with laws as row vectors and π_\{n\+1\} = π_n P/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
  assert.match(html, /Convergence theorem<\/strong> \(stated, not proved here\)\. Let the chain be finite, irreducible and aperiodic/);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-262-discrete-stochastic-processes-spring-2011\/" rel="noopener noreferrer"/);
  assert.match(html, /<a class="inline-link" href="https:\/\/stats\.libretexts\.org\/Bookshelves\/Probability_Theory\/Book%3A_Introductory_Probability_\(Grinstead_and_Snell\)" rel="noopener noreferrer">C\. M\. Grinstead and J\. L\. Snell, <em>Introduction to Probability<\/em><\/a>, the chapter on Markov chains/);
  for (const slug of ['conditional-probability', 'eigenvalues-eigenvectors', 'markov-chains']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${slug}/"`));
  for (const page of ['process-models', 'conditional-independence']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('the numbers quoted in the text match the engine', () => {
  const P2 = matPow(preset('mixing3'), 2);
  assert.match(html, new RegExp(`P\\(X₂ = 1 \\| X₀ = 1\\) = ${+P2[0][0].toFixed(2)} but P\\(X₂ = 1 \\| X₀ = 3\\) = ${+P2[2][0].toFixed(2)}`));
  assert.match(html, /\(0, 5\/9, 4\/9, 0\) and \(0, 0, 0, 1\)/);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).includes(`X₀ = ${P.i + 1}`)); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.step)) && sol[1].includes(fmt(P.answers.law)) && sol[2].includes(fmt(P.answers.stat)), `seed ${s}`);
    assert.deepEqual(grade(P.answers, [P.answers.step, P.answers.law, P.answers.stat].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.stat + 0.01)]), [false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/markov-chains\.html">/);
});

test('state diagram: no two labels overlap and every label stays inside the figure, wide and narrow, for every preset', () => {
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const G of [DIAGRAM_WIDE, ...[250, 265, 279, 300, 340].map(diagramNarrow)]) {
    assert.ok(G.font >= 10 && G.node >= 10);
    for (const key of Object.keys(PRESETS)) {
      const D = diagramLayout(preset(key), G), boxes = [...D.labels, ...D.nodes].map(l => [l.text, l.box]);
      for (const [t, b] of boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= G.w && b.y + b.h <= G.h, `${key} w=${G.w}: "${t}" outside`);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlap(boxes[i][1], boxes[j][1]), `${key} w=${G.w}: "${boxes[i][0]}" × "${boxes[j][0]}"`);
    }
  }
});

test('figures are redrawn at their on-screen width on narrow screens, with 11-unit labels', () => {
  assert.match(js, /function fit\(svg, W, H, minH = 200\)/);
  assert.doesNotMatch(js, /fs\(\)/);
  for (const [, size] of js.matchAll(/'font-size': (\d+(?:\.\d+)?)/g)) assert.ok(+size >= 11, size);
});
