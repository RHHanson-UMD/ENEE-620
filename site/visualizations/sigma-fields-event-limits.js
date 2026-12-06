// Controller for the sigma-fields-event-limits lesson. All mathematics lives in sigma-engine.js.
import { maskName, parseClass, CLASSES, closure, generated, squaresCount, SEQS, inA, tailMembership, envelopes, pointApprox, closedApprox, practiceProblem } from './sigma-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { fN: 2, lrows: 40, cn: 5, ea: 0.2, eb: 0.6, en: 4 };
export const SELECTS = { fclass: 'blocks', lseq: 'march', cseq: 'wobble' };
/** Pointwise descriptions of lim inf, lim sup and the limit, for the strip chart readouts. */
export const LIMITS = {
  shrink: { inf: '{0.3}', sup: '{0.3}', lim: '{0.3}' },
  grow: { inf: '[0, 0.7)', sup: '[0, 0.7)', lim: '[0, 0.7)' },
  march: { inf: '(0.1, 0.6]', sup: '(0.1, 0.6]', lim: '(0.1, 0.6]' },
  wobble: { inf: '(0.25, 0.75]', sup: '(0.25, 0.75]', lim: '(0.25, 0.75]' },
  rotate: { inf: '∅', sup: '[0, 1)', lim: 'none: lim inf ≠ lim sup' },
};

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--sf1') || '#8be6d9', b: css('--sf2') || '#f2c18c', fg: css('--sf0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }

// ---------------------------------------------------------------- 01 fields

export function fieldState(text) { const m = parseClass(text); if (!m) return null; return { masks: m, ...closure(m), gen: generated(m) }; }
function updateField() {
  const S = fieldState($('ftext').value);
  $('ftext').setAttribute('aria-invalid', String(!S));
  if (!S || !S.nonempty) { for (const id of ['f-comp', 'f-union', 'f-size']) $(id).textContent = '—'; $('f-verdict').textContent = 'Type sets of outcome numbers 1 to 5, separated by semicolons (∅ for the empty set).'; $('f-missing').textContent = ''; return; }
  $('f-comp').textContent = S.complement ? 'yes' : 'no'; $('f-union').textContent = S.union ? 'yes' : 'no'; $('f-size').textContent = String(S.gen.sets.length);
  $('f-verdict').textContent = S.complement && S.union ? `A σ-field with ${S.masks.length} sets (on a finite Ω, a field is a σ-field).` : 'Not a field: some complement or union is missing.';
  const miss = S.missing.slice(0, 4).map(x => `${maskName(x.mask)} (${x.why})`);
  $('f-missing').textContent = miss.length ? `Missing, for example: ${miss.join('; ')}${S.missing.length > 4 ? `; and ${S.missing.length - 4} more` : ''}.` : `Atoms of the generated σ-field: ${S.gen.atoms.map(maskName).join(', ')}.`;
}
function loadClass() { $('ftext').value = CLASSES[$('fclass').value].text; updateField(); }
function generate() { const S = fieldState($('ftext').value); if (!S) return; $('ftext').value = S.gen.sets.map(m => (m === 0 ? '∅' : [...Array(5).keys()].filter(i => m & (1 << i)).map(i => i + 1).join(','))).join('; '); updateField(); }
function updateSquares() { const N = 10 ** +$('fN').value, S = squaresCount(N); $('fN-value').textContent = N.toLocaleString('en-US'); $('f-sq').textContent = S.members.toLocaleString('en-US'); $('f-nsq').textContent = S.nonMembers.toLocaleString('en-US'); }

// ---------------------------------------------------------------- 02 strip chart

const COLS = 200;
const tailCache = new Map();
export function tailBars(seq) {
  if (!tailCache.has(seq)) tailCache.set(seq, Array.from({ length: COLS }, (_, j) => tailMembership(seq, (j + 0.5) / COLS, 200, 1200)));
  return tailCache.get(seq);
}
function updateLimits() {
  const seq = $('lseq').value, rows = +$('lrows').value, L = LIMITS[seq], c = K();
  $('lrows-value').textContent = String(rows); $('l-inf').textContent = L.inf; $('l-sup').textContent = L.sup; $('l-lim').textContent = L.lim;
  const svg = $('lplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), l = 56, t = 10, W = 680, H = 360, rh = H / rows, cw = W / COLS;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  for (let n = 1; n <= rows; n++) {
    for (const [a, b] of SEQS[seq].A(n)) g.append(el('rect', { x: l + a * W, y: t + (n - 1) * rh, width: Math.max(1.5, (b - a) * W), height: Math.max(1, rh - 0.6), fill: c.a, 'fill-opacity': 0.7 }));
    if (n === 1 || n % 10 === 0) g.append(el('text', { x: l - 6, y: t + (n - 0.5) * rh + 4, 'text-anchor': 'end', 'font-size': 10 * fs(), fill: c.ink }, `n = ${n}`));
  }
  const T = tailBars(seq), yb = t + H + 14;
  for (const [key, col, y] of [['liminf', c.a, yb], ['limsup', c.b, yb + 16]]) {
    g.append(el('text', { x: l - 6, y: y + 9, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, key === 'liminf' ? 'lim inf' : 'lim sup'));
    T.forEach((m, j) => { if (m[key]) g.append(el('rect', { x: l + j * cw, y, width: cw + 0.3, height: 11, fill: col })); });
  }
  for (const x of [0, 0.25, 0.5, 0.75, 1]) g.append(el('text', { x: l + x * W, y: yb + 46, 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(x)));
  svg.append(g);
}

// ---------------------------------------------------------------- 03 continuity

const envCache = new Map();
const env = n => { if (!envCache.has(n)) envCache.set(n, envelopes(n)); return envCache.get(n); };
/** Envelope probabilities: for a decreasing sequence Bₙ = Aₙ and Cₙ = lim; for an increasing one Cₙ = Aₙ and Bₙ = lim. */
export function contState(seq, n) {
  const S = SEQS[seq], P = S.P(n), E = seq === 'wobble' ? env(n) : S.kind === 'decreasing' ? { PC: S.Plim, PB: P } : { PC: P, PB: S.Plim };
  return { P, Plim: S.Plim, env: E };
}
function updateCont() {
  const seq = $('cseq').value, n = +$('cn').value, S = contState(seq, n), c = K();
  $('cn-value').textContent = String(n); $('k-P').textContent = fmt(S.P); $('k-lim').textContent = fmt(S.Plim);
  $('k-env').textContent = `${fmt(S.env.PC)} ≤ ${fmt(S.P)} ≤ ${fmt(S.env.PB)}`;
  const svg = $('kplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), l = 56, t = 14, W = 680, H = 270, X = k => l + ((k - 1) / 59) * W, Y = v => t + H - v * H;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  for (const v of [0, 0.25, 0.5, 0.75, 1]) g.append(el('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, String(v)));
  for (const k of [1, 10, 20, 30, 40, 50, 60]) g.append(el('text', { x: X(k), y: t + H + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(k)));
  g.append(el('line', { x1: l, x2: l + W, y1: Y(S.Plim), y2: Y(S.Plim), stroke: c.fg, 'stroke-dasharray': '6 4' }));
  if (seq === 'wobble') for (const key of ['PC', 'PB']) g.append(el('path', { d: Array.from({ length: 60 }, (_, i) => `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)},${Y(env(i + 1)[key]).toFixed(1)}`).join(''), fill: 'none', stroke: c.b, 'stroke-width': 2 }));
  for (let k = 1; k <= 60; k++) g.append(el('circle', { cx: X(k), cy: Y(SEQS[seq].P(k)), r: (k === n ? 6 : 3) * fs(), fill: c.a, stroke: k === n ? c.fg : 'none' }));
  svg.append(g);
}

// ---------------------------------------------------------------- 04 extension

function updateExt() {
  const a = +$('ea').value, b = +$('eb').value, n = +$('en').value, c = K();
  $('ea-value').textContent = fmt(a, 2); $('eb-value').textContent = fmt(b, 2); $('en-value').textContent = String(n);
  $('e-point').textContent = fmt(pointApprox(b, n), 4); $('e-closed').textContent = b > a ? fmt(closedApprox(a, b, n), 4) : '—'; $('e-len').textContent = b > a ? fmt(b - a, 4) : '—';
  $('e-status').textContent = b > a ? `As n grows, P([b, b + 1/n)) = ${fmt(pointApprox(b, n), 4)} → 0 = P({b}), and P([a, b + 1/n)) → b − a = P([a, b]).` : 'Choose a < b for the closed interval; the point {b} still works.';
  const svg = $('eplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), l = 56, W = 680, X = x => l + x * W;
  g.append(el('line', { x1: X(0), x2: X(1), y1: 190, y2: 190, stroke: c.line }));
  for (const x of [0, 0.25, 0.5, 0.75, 1]) g.append(el('text', { x: X(x), y: 208, 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(x)));
  for (const k of [1, 2, 4, 8, 16, n]) {
    const op = k === n ? 0.9 : 0.15;
    if (b > a) g.append(el('rect', { x: X(a), y: 30, width: X(Math.min(b + 1 / k, 1)) - X(a), height: 40, fill: c.a, 'fill-opacity': op }));
    g.append(el('rect', { x: X(b), y: 110, width: Math.max(1.5, X(Math.min(b + 1 / k, 1)) - X(b)), height: 40, fill: c.b, 'fill-opacity': op }));
  }
  if (b > a) g.append(el('line', { x1: X(b), x2: X(b), y1: 24, y2: 76, stroke: c.fg, 'stroke-width': 2 }));
  g.append(el('circle', { cx: X(b), cy: 130, r: 4, fill: c.fg }));
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const num = v => String(v);
export const problemText = P => `Under the uniform law on [0, 1), let A_n = [${num(P.p)}/n, ${num(P.q)} + ${num(P.r)}/n) for n = 1, 2, …. Find P(A₄), P(lim A_n) and P(∪_{k≥2} A_k).`;
export function solutionText(P) {
  return [`A₄ = [${fmt(P.p / 4, 3)}, ${fmt(P.q + P.r / 4, 3)}), so P(A₄) = ${fmt(P.answers.P4, 4)}.`,
    `Each ω in (0, ${num(P.q)}] is eventually in every A_n, each ω > ${num(P.q)} is eventually out, and 0 is never in. So lim A_n = (0, ${num(P.q)}] and P(lim A_n) = ${fmt(P.answers.Plim, 4)}.`,
    `The union over k ≥ 2 has left ends p/k decreasing to 0 (never reached) and largest right end at k = 2: it is (0, ${fmt(P.q + P.r / 2, 3)}), with probability ${fmt(P.answers.Punion, 4)}.`];
}
export function grade(answers, raw) { return ['P4', 'Plim', 'Punion'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-p4', 'ans-lim', 'ans-union']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateField(); updateSquares(); updateLimits(); updateCont(); updateExt(); }
function init() {
  $('fclass').addEventListener('change', loadClass); $('ftext').addEventListener('input', updateField); $('fgen').addEventListener('click', generate); $('fN').addEventListener('input', updateSquares);
  $('lseq').addEventListener('change', updateLimits); $('lrows').addEventListener('input', updateLimits);
  $('cseq').addEventListener('change', updateCont); $('cn').addEventListener('input', updateCont);
  for (const id of ['ea', 'eb', 'en']) $(id).addEventListener('input', updateExt);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-p4', 'ans-lim', 'ans-union'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
