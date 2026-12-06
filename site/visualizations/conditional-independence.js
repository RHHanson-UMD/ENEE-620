// Controller for the conditional-independence lesson. All mathematics lives in condind-engine.js.
import { V, PRESETS, analyse, status, events, groupGap, GROUPINGS, validWeights, TOL, practiceProblem } from './condind-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const SELECTS = { kpreset: 'collider', ea: '0', eb: '2', ec: '0', kgroup: 'disjoint' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--ck1') || '#8be6d9', b: css('--ck2') || '#f2c18c', fg: css('--ck0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }

// ---------------------------------------------------------------- 01 the table

let W = PRESETS.collider.w();
const cellId = (x, y, z) => `w-${x}-${y}-${z}`, inputs = new Map();
export const display = v => String(Math.round(v * 1e4) / 1e4);
function buildGrid() {
  const host = $('kgrid'); host.replaceChildren();
  for (const y of V) {
    const block = document.createElement('fieldset'); block.className = 'ck-block';
    const leg = document.createElement('legend'); leg.textContent = `Y = ${y}`; block.append(leg);
    const tbl = document.createElement('table'), head = document.createElement('tr'), corner = document.createElement('th'); corner.textContent = 'x \\ z'; head.append(corner);
    for (const z of V) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = String(z); head.append(th); }
    tbl.append(head);
    for (const x of V) {
      const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = String(x); tr.append(th);
      for (const z of V) {
        const td = document.createElement('td'), inp = document.createElement('input');
        inp.id = cellId(x, y, z); inp.type = 'number'; inp.min = '0'; inp.step = 'any'; inp.inputMode = 'decimal'; inp.setAttribute('aria-label', `Weight for x = ${x}, y = ${y}, z = ${z}`);
        inp.addEventListener('change', () => onEdit(x, y, z, inp)); inputs.set(inp.id, inp); td.append(inp); tr.append(td);
      }
      tbl.append(tr);
    }
    block.append(tbl); host.append(block);
  }
}
function fillGrid() { for (const x of V) for (const y of V) for (const z of V) { const e = inputs.get(cellId(x, y, z)); if (e) { e.value = display(W[x][y][z]); e.removeAttribute('aria-invalid'); } } }
function onEdit(x, y, z, inp) {
  const v = Number(String(inp.value).trim().replace(/−/g, '-'));
  if (!(Number.isFinite(v) && v >= 0)) { $('k-error').textContent = 'Weights must be nonnegative numbers.'; inp.setAttribute('aria-invalid', 'true'); return; }
  inp.removeAttribute('aria-invalid'); W[x][y][z] = v; updateTable();
}
export function loadPreset(key) { W = PRESETS[key].w(); return W; }
export function tableState(w) { if (!validWeights(w)) throw new RangeError('Weights must be nonnegative numbers.'); const A = analyse(w); return { A, S: status(A) }; }
function heat(svg, A) {
  clear(svg); const c = K(), g = el('g', { 'aria-hidden': 'true' }), mats = [['X, Z', A.uncond], ...V.map(y => [`given Y = ${y}`, A.slices[y]])];
  const top = Math.max(1e-9, A.indepGap, A.ciGap), pw = 200, cs = 52;
  mats.forEach(([title, M], k) => {
    const x0 = 22 + k * (pw + 15), y0 = 40;
    g.append(el('text', { x: x0 + (3 * cs) / 2, y: 22, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, title));
    for (const x of V) for (const z of V) {
      const v = M ? M[x][z] : 0, small = Math.abs(v) <= TOL;
      g.append(el('rect', { x: x0 + z * cs + 1, y: y0 + x * cs + 1, width: cs - 2, height: cs - 2, rx: 3, fill: small ? 'none' : v > 0 ? c.a : c.b, 'fill-opacity': small ? 0 : 0.15 + 0.85 * Math.min(1, Math.abs(v) / top), stroke: c.line }));
      g.append(el('text', { x: x0 + (z + 0.5) * cs, y: y0 + (x + 0.5) * cs + 4, 'text-anchor': 'middle', 'font-size': 10 * fs(), fill: c.fg }, M ? (small ? '0' : fmt(v, 3)) : '—'));
    }
  });
  svg.append(g);
}
function updateTable() {
  let st; try { st = tableState(W); } catch (e) { $('k-error').textContent = e.message; return; }
  $('k-error').textContent = ''; const { A, S } = st;
  $('k-indep').textContent = `${sci(A.indepGap)}: ${S.indep ? 'yes' : 'no'}`; $('k-ci').textContent = `${sci(A.ciGap)}: ${S.ci ? 'yes' : 'no'}`; $('k-py').textContent = A.py.map(v => fmt(v, 3)).join(', ');
  $('k-verdict').textContent = S.indep && S.ci ? 'Both factorizations hold.' : S.indep ? 'Independent, but not conditionally independent given Y.' : S.ci ? 'Conditionally independent given Y, but not independent.' : 'Neither factorization holds.';
  heat($('kheat'), A); updateEvents();
}

// ---------------------------------------------------------------- 02 events

export function eventCount(w) { let n = 0; for (const a of V) for (const b of V) for (const c of V) { const E = events(w, a, b, c); if (E.defined && Math.abs(E.pabc - E.prodC) <= TOL) n++; } return n; }
function updateEvents() {
  if (!validWeights(W)) return;
  const E = events(W, +$('ea').value, +$('eb').value, +$('ec').value);
  if (!E.defined) { $('e-cond').textContent = 'undefined: P(C) = 0'; } else $('e-cond').textContent = `${fmt(E.pabc, 5)} and ${fmt(E.prodC, 5)}`;
  $('e-uncond').textContent = E.defined ? `${fmt(E.pab, 5)} and ${fmt(E.prod, 5)}` : '—'; $('e-count').textContent = String(eventCount(W));
}

// ---------------------------------------------------------------- 03 grouping

function updateGroup() { const k = $('kgroup').value, gap = groupGap(GROUPINGS[k].groups); $('g-gap').textContent = sci(gap); $('g-verdict').textContent = gap <= TOL ? 'The groups are independent given W₄.' : 'Not independent given W₄: the shared variable links the groups.'; }

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const num = v => fmt(v, Number.isInteger(v) ? 0 : 2);
export const problemText = P => `Y takes the values 0, 1, 2 with probabilities ${P.p.map(num).join(', ')}. Given Y = y, X and Z are drawn separately, with P(X = 1 | Y = y) = ${P.a.map(num).join(', ')} and P(Z = 1 | Y = y) = ${P.b.map(num).join(', ')} for y = 0, 1, 2. Find P(X = 1, Z = 1), P(X = 1)P(Z = 1) and P(X = 1, Z = 1 | Y = 2).`;
export function solutionText(P) {
  const px = P.p.reduce((t, v, y) => t + v * P.a[y], 0), pz = P.p.reduce((t, v, y) => t + v * P.b[y], 0);
  return [`Total probability over Y, using the factorization inside each slice: P(X = 1, Z = 1) = ${P.p.map((v, y) => `${num(v)}·${num(P.a[y])}·${num(P.b[y])}`).join(' + ')} = ${fmt(P.answers.joint, 4)}.`,
    `P(X = 1) = ${fmt(px, 4)} and P(Z = 1) = ${fmt(pz, 4)}, so the product is ${fmt(P.answers.product, 4)}, which differs from the joint probability: X and Z are dependent.`,
    `Given Y = 2 they factor: P(X = 1, Z = 1 | Y = 2) = ${num(P.a[2])}·${num(P.b[2])} = ${fmt(P.answers.given, 4)}.`];
}
export function grade(answers, raw) { return ['joint', 'product', 'given'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-joint', 'ans-product', 'ans-given']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function init() {
  buildGrid();
  const load = () => { loadPreset($('kpreset').value); fillGrid(); updateTable(); };
  $('kpreset').addEventListener('change', load); $('kreset').addEventListener('click', load);
  for (const id of ['ea', 'eb', 'ec']) $(id).addEventListener('change', updateEvents);
  $('kgroup').addEventListener('change', updateGroup);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-joint', 'ans-product', 'ans-given'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(updateTable));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', updateTable);
  load(); updateGroup();
}
if (typeof document !== 'undefined') init();
