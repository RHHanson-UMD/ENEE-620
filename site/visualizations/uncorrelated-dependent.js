import {
  angleFromSlider, makeModel, rectangleProbabilities, moments, supportBox, conditionalMean, predictorComparison,
  squaresCovariance, findWitness, sample, sampleCorrelation, derivationSteps, practiceProblem, problemText, solutionText, grade, GAP_TOL,
} from './dependence-engine.js';
import { fitSize, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const DEFAULTS = { model: 'angle', c: Math.PI / 2, m: 0, w: 1, a1: 0.5, a2: 0.75, b1: 0, b2: 0.5, count: 800, seed: 14 };
// Interval sliders hold fractions of the plotted range of each variable.
const PRESETS = {
  standard: { model: 'angle', c: Math.PI / 2, a1: 0.5, a2: 0.75, b1: 0, b2: 0.5 },
  phase: { model: 'angle', c: Math.PI, a1: 0.75, a2: 1, b1: 0.75, b2: 1 },
  square: { model: 'square', m: 0, w: 1, a1: 0.25, a2: 0.75, b1: 0.5, b2: 1 },
  shifted: { model: 'square', m: 0.5, w: 1, a1: 0, a2: 0.5, b1: 0.5, b2: 1 },
  sign: { model: 'random-sign', a1: 0.5, a2: 0.625, b1: 0.5, b2: 0.625 },
  indep: { model: 'independent', a1: 0.5, a2: 0.75, b1: 0.5, b2: 0.75 },
  ex1: { model: 'square', m: 0, w: 1, a1: 0.25, a2: 0.75, b1: 0.5, b2: 1 },
  ex2: { model: 'random-sign', a1: 0.375, a2: 0.625, b1: 0.375, b2: 0.625 },
};
const sliders = { c: $('c'), m: $('m'), w: $('w'), a1: $('a1'), a2: $('a2'), b1: $('b1'), b2: $('b2') };
let step = 0;
let current = null;
let lastSeed = DEFAULTS.seed;

const fmt = (n, d = 4) => (n == null ? '—' : (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d));
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clearSvg(svg) { svg.replaceChildren(...svg.querySelectorAll('title,desc')); }
/** The on-screen width when a figure is drawn narrower than its 440-unit design (narrow screens only), else null. The
 *  figures are square on screen (aspect-ratio 1/1), so a narrow figure is drawn as a w × w square in screen pixels. */
const narrowWidth = svg => { const [w] = fitSize(svg, 440, 1); return w < 440 ? w : null; };
function niceStep(range) { const raw = range / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }

function readSeed() {
  const raw = $('seed').value.trim();
  if (raw === '') return null; // Number('') would silently become seed 0
  const v = Number(raw);
  return Number.isInteger(v) && v >= 0 && v <= 4294967295 ? v : null;
}

function buildModel() {
  const kind = $('model').value;
  return makeModel({ kind, c: angleFromSlider(sliders.c.value), m: +sliders.m.value, w: +sliders.w.value });
}
const at = ([lo, hi], f) => lo + (hi - lo) * f;
function intervals(box) {
  const ord = (p, q) => (p <= q ? [p, q] : [q, p]);
  return { A: ord(at(box.x, +sliders.a1.value), at(box.x, +sliders.a2.value)), B: ord(at(box.y, +sliders.b1.value), at(box.y, +sliders.b2.value)) };
}

function drawScatter(svg, { box, points, A, B, line, cond }) {
  clearSvg(svg);
  const nw = narrowWidth(svg), W = nw ?? 440, H = nw ?? 400, ml = 48, mr = 14, mt = 14, mb = 44;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const padX = 0.06 * (box.x[1] - box.x[0] || 1), padY = 0.06 * (box.y[1] - box.y[0] || 1);
  const x0 = box.x[0] - padX, x1 = box.x[1] + padX, y0 = box.y[0] - padY, y1 = box.y[1] + padY;
  const px = x => ml + (x - x0) / (x1 - x0) * (W - ml - mr), py = y => mt + (y1 - y) / (y1 - y0) * (H - mt - mb);
  const ink = css('--muted') || '#aab', grid = css('--line') || '#444', mint = css('--mint') || '#8be6d9', warm = css('--warm') || '#f2c18c', violet = css('--violet') || '#b6a5fa', bg = css('--bg') || '#0d141f';
  const g = el('g', { 'aria-hidden': 'true' });
  const tx = niceStep(x1 - x0), ty = niceStep(y1 - y0);
  for (let v = Math.ceil(x0 / tx) * tx; v <= x1 + 1e-9; v += tx) {
    g.append(el('line', { x1: px(v), y1: mt, x2: px(v), y2: H - mb, stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: px(v), y: H - mb + 16, 'text-anchor': 'middle', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  for (let v = Math.ceil(y0 / ty) * ty; v <= y1 + 1e-9; v += ty) {
    g.append(el('line', { x1: ml, y1: py(v), x2: W - mr, y2: py(v), stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: ml - 6, y: py(v) + 4, 'text-anchor': 'end', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  g.append(el('text', { x: (ml + W - mr) / 2, y: H - 8, 'text-anchor': 'middle', fill: ink, 'font-size': 13 }, 'x'));
  // On narrow screens the one-letter y title is set upright: turned on its side, its box is too short to read.
  if (nw) g.append(el('text', { x: 4, y: (mt + H - mb) / 2 + 4, 'text-anchor': 'start', fill: ink, 'font-size': 13 }, 'y'));
  else g.append(el('text', { x: 14, y: (mt + H - mb) / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13, transform: `rotate(-90 14 ${(mt + H - mb) / 2})` }, 'y'));
  const clip = `clip-${svg.id}`, defs = el('defs'), cp = el('clipPath', { id: clip });
  cp.append(el('rect', { x: ml, y: mt, width: W - ml - mr, height: H - mt - mb })); defs.append(cp); g.append(defs);
  const body = el('g', { 'clip-path': `url(#${clip})` });
  body.append(el('rect', { x: px(A[0]), y: mt, width: Math.max(1, px(A[1]) - px(A[0])), height: H - mt - mb, fill: violet, opacity: 0.13 }));
  body.append(el('rect', { x: ml, y: py(B[1]), width: W - ml - mr, height: Math.max(1, py(B[0]) - py(B[1])), fill: warm, opacity: 0.13 }));
  const inRect = ([x, y]) => x >= A[0] && x <= A[1] && y >= B[0] && y <= B[1];
  for (const p of points) body.append(el('circle', { cx: px(p[0]), cy: py(p[1]), r: inRect(p) ? 2.8 : 2.1, fill: inRect(p) ? warm : mint, opacity: inRect(p) ? 0.95 : 0.5 }));
  body.append(el('rect', { x: px(A[0]), y: py(B[1]), width: Math.max(1, px(A[1]) - px(A[0])), height: Math.max(1, py(B[0]) - py(B[1])), fill: 'none', stroke: warm, 'stroke-width': 2.2 }));
  body.append(el('line', { x1: px(x0), y1: py(line.intercept + line.slope * x0), x2: px(x1), y2: py(line.intercept + line.slope * x1), stroke: violet, 'stroke-width': 2.4, 'stroke-dasharray': '7 5' }));
  // E[Y|X] may jump (the angle model with c > π/2), so split the curve at large jumps.
  let seg = [];
  const flush = () => { if (seg.length > 1) body.append(el('polyline', { points: seg.join(' '), fill: 'none', stroke: ink, 'stroke-width': 2.6, 'paint-order': 'stroke' })); seg = []; };
  let prev = null;
  for (const [x, y] of cond) {
    if (y == null) { flush(); prev = null; continue; }
    if (prev != null && Math.abs(y - prev) > 0.15 * (y1 - y0)) flush();
    seg.push(`${px(x).toFixed(2)},${py(y).toFixed(2)}`); prev = y;
  }
  flush();
  g.append(body);
  g.append(el('text', { x: W - mr - 4, y: mt + 14, 'text-anchor': 'end', fill: violet, 'font-size': 12, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, '- - best line'));
  g.append(el('text', { x: W - mr - 4, y: mt + 30, 'text-anchor': 'end', fill: ink, 'font-size': 12, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, '— E[Y | X]'));
  svg.append(g);
}

function drawBars(svg, r) {
  clearSvg(svg);
  // Narrow screens: on-screen size, 11–12 px labels and shorter rows so the four bars fit the square.
  const nw = narrowWidth(svg), W = nw ?? 440, ml = nw ? 118 : 150, mr = nw ? 50 : 64, top = nw ? 24 : 40, bh = nw ? 30 : 42, gap = nw ? 22 : 30, split = nw ? 16 : 22, f = nw ? 11 : 13;
  svg.setAttribute('viewBox', nw ? `0 0 ${W} ${W}` : '0 0 440 400');
  const ink = css('--muted') || '#aab', grid = css('--line') || '#444', mint = css('--mint') || '#8be6d9', warm = css('--warm') || '#f2c18c', violet = css('--violet') || '#b6a5fa';
  const max = Math.max(r.pA, r.pB, r.pAB, r.product, 0.05);
  const scale = v => v / max * (W - ml - mr);
  const rows = [['P(X ∈ A)', r.pA, violet], ['P(Y ∈ B)', r.pB, violet], ['P(X ∈ A, Y ∈ B)', r.pAB, warm], ['P(A)·P(B)', r.product, mint]];
  const g = el('g', { 'aria-hidden': 'true' });
  rows.forEach(([label, v, color], i) => {
    const y = top + i * (bh + gap) + (i >= 2 ? split : 0);
    g.append(el('text', { x: ml - 10, y: y + bh / 2 + 5, 'text-anchor': 'end', fill: ink, 'font-size': f, 'font-weight': 700 }, label));
    g.append(el('rect', { x: ml, y, width: W - ml - mr, height: bh, fill: 'none', stroke: grid }));
    g.append(el('rect', { x: ml, y, width: Math.max(0, scale(v)), height: bh, fill: color, opacity: 0.85 }));
    g.append(el('text', { x: ml + scale(v) + 6, y: y + bh / 2 + 5, fill: ink, 'font-size': f }, v.toFixed(4)));
  });
  const yDiv = top + 2 * (bh + gap) - gap / 2 + 4;
  g.append(el('line', { x1: 16, y1: yDiv, x2: W - 16, y2: yDiv, stroke: grid, 'stroke-dasharray': '4 4' }));
  const yGap = top + 4 * (bh + gap) + split + 6;
  const dep = Math.abs(r.gap) > GAP_TOL;
  g.append(el('text', { x: W / 2, y: yGap, 'text-anchor': 'middle', fill: dep ? warm : mint, 'font-size': nw ? 12 : 15, 'font-weight': 700 },
    dep ? `gap = ${r.gap >= 0 ? '+' : '−'}${Math.abs(r.gap).toFixed(4)}: does not factor` : 'gap = 0: this rectangle factors'));
  svg.append(g);
}

function syncVisibility() {
  const kind = $('model').value;
  document.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== kind; });
}

function update() {
  syncVisibility();
  $('c-value').textContent = (+sliders.c.value).toFixed(3);
  $('m-value').textContent = (+sliders.m.value).toFixed(2);
  $('w-value').textContent = (+sliders.w.value).toFixed(2);
  const typed = readSeed();
  $('seed').setAttribute('aria-invalid', typed == null ? 'true' : 'false');
  if (typed != null) lastSeed = typed;
  const model = buildModel(), box = supportBox(model), { A, B } = intervals(box);
  $('a1-value').textContent = fmt(at(box.x, +sliders.a1.value), 3); $('a2-value').textContent = fmt(at(box.x, +sliders.a2.value), 3);
  $('b1-value').textContent = fmt(at(box.y, +sliders.b1.value), 3); $('b2-value').textContent = fmt(at(box.y, +sliders.b2.value), 3);
  const mo = moments(model), r = rectangleProbabilities(model, A, B), pred = predictorComparison(model);
  const points = sample(model, +$('count').value, lastSeed);
  current = { model, A, B };
  $('cov').textContent = fmt(mo.cov); $('corr').textContent = fmt(mo.corr);
  $('scorr').textContent = fmt(sampleCorrelation(points), 3);
  $('sqcov').textContent = fmt(squaresCovariance(model));
  $('pa').textContent = fmt(r.pA); $('pb').textContent = fmt(r.pB); $('pab').textContent = fmt(r.pAB); $('prod').textContent = fmt(r.product);
  const dep = Math.abs(r.gap) > GAP_TOL, v = $('verdict');
  v.className = `verdict ${dep ? 'dep' : 'ind'}`;
  v.textContent = dep ? `Witness found: P(A∩B) − P(A)P(B) = ${fmt(r.gap)} ≠ 0, so X and Y are dependent.`
    : model.kind === 'independent' ? 'This rectangle factors, as every rectangle must for this independent control.'
      : 'This rectangle happens to factor. That proves nothing; the pair is still dependent. Try “Find a witness”.';
  const notes = [];
  if (typed == null) notes.push(`Seed must be a whole number from 0 to 4294967295; still using seed ${lastSeed}.`);
  if (mo.cov !== 0) notes.push(`This model is correlated (Cov = ${fmt(mo.cov)}), so it is dependent for a simpler reason; it is here as a contrast.`);
  else if (model.kind !== 'independent') notes.push(`Cov[X,Y] = 0 exactly, yet the best-line error is ${fmt(pred.linearMse, 3)} while E[Y | X] leaves ${fmt(pred.conditionalMse, 3)}.`);
  if (model.kind === 'gauss-square' || model.kind === 'random-sign') notes.push('Plot range is ±4 for X; intervals at the ends are truncated there.');
  $('notes').textContent = notes.join(' ');
  const xs = Array.from({ length: 241 }, (_, i) => at(box.x, i / 240));
  drawScatter($('scatter'), { box, points, A, B, line: pred, cond: xs.map(x => [x, conditionalMean(model, x)]) });
  drawBars($('bars'), r);
  $('scatter-d').textContent = `${points.length} samples; rectangle A = [${A[0].toFixed(2)}, ${A[1].toFixed(2)}], B = [${B[0].toFixed(2)}, ${B[1].toFixed(2)}]; ${points.filter(([x, y]) => x >= A[0] && x <= A[1] && y >= B[0] && y <= B[1]).length} samples inside.`;
  $('bars-d').textContent = `P(A) ${fmt(r.pA)}, P(B) ${fmt(r.pB)}, joint ${fmt(r.pAB)}, product ${fmt(r.product)}.`;
  renderStep();
}

function renderStep() {
  if (!current) return;
  const steps = derivationSteps(current.model, current.A, current.B);
  step = Math.min(Math.max(step, 0), steps.length - 1);
  const s = steps[step];
  $('step-count').textContent = `STEP ${step + 1} OF ${steps.length}`;
  $('step-title').textContent = s.title; $('step-formula').textContent = s.formula; $('step-detail').textContent = s.detail;
  $('step-prev').disabled = step === 0; $('step-next').disabled = step === steps.length - 1;
  const dots = $('step-dots');
  if (dots.children.length !== steps.length) {
    dots.replaceChildren(...steps.map((st, i) => { const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.textContent = String(i + 1); b.setAttribute('aria-label', `Go to step ${i + 1}: ${st.title}`); b.addEventListener('click', () => { step = i; renderStep(); }); li.append(b); return li; }));
  }
  [...dots.querySelectorAll('button')].forEach((b, i) => { if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}

function applyPreset(values) {
  if (values.model) $('model').value = values.model;
  for (const [key, v] of Object.entries(values)) if (sliders[key]) sliders[key].value = v;
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  update();
}

function witness() {
  const model = buildModel(), box = supportBox(model), w = findWitness(model, 9);
  const frac = ([lo, hi], v) => (hi > lo ? (v - lo) / (hi - lo) : 0);
  sliders.a1.value = frac(box.x, w.A[0]); sliders.a2.value = frac(box.x, w.A[1]);
  sliders.b1.value = frac(box.y, w.B[0]); sliders.b2.value = frac(box.y, w.B[1]);
  update();
  if (Math.abs(w.gap) <= GAP_TOL) $('notes').textContent = 'Searched 1296 grid rectangles: every one factors, as it must for independent X and Y.';
}

// ---- Practice ----
let problemSeed = 1, hintsShown = 0, problem = null;
const num = v => +v.toFixed(4);
function showProblem() {
  const p = practiceProblem(problemSeed);
  $('practice-id').textContent = `#${problemSeed}`;
  $('practice-text').textContent = problemText(p);
  for (const id of ['ans-pa', 'ans-pb', 'ans-pab', 'ans-ind']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-hints').replaceChildren(); $('practice-solution').hidden = true; hintsShown = 0;
  return p;
}
function hintsFor(p) {
  return [
    `X is uniform on an interval of length ${2 * p.w}, so P(X ∈ I) is the length of I ∩ [−${p.w}, ${p.w}] divided by ${2 * p.w}.`,
    `Y ∈ B means X² ≥ ${num(p.b)}, that is |X| ≥ √${num(p.b)} = ${num(Math.sqrt(p.b))}.`,
    `Both events together need √${num(p.b)} ≤ |X| ≤ ${num(p.a)}, which may be empty.`,
  ];
}
function init() {
  for (const s of Object.values(sliders)) s.addEventListener('input', update);
  $('model').addEventListener('change', update);
  $('count').addEventListener('change', update);
  $('seed').addEventListener('input', update);
  $('resample').addEventListener('click', () => { const s = readSeed() ?? DEFAULTS.seed; $('seed').value = (s + 1) % 4294967296; update(); });
  $('reset').addEventListener('click', () => { $('seed').value = DEFAULTS.seed; $('count').value = DEFAULTS.count; step = 0; applyPreset(DEFAULTS); });
  $('witness').addEventListener('click', witness);
  document.querySelectorAll('[data-preset]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.preset]); b.setAttribute('aria-pressed', 'true'); }); });
  document.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.load]); $('experiment').scrollIntoView({ block: 'start' }); $('model').focus({ preventScroll: true }); }));
  $('step-prev').addEventListener('click', () => { step--; renderStep(); });
  $('step-next').addEventListener('click', () => { step++; renderStep(); });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(update));

  problem = showProblem();
  $('practice-new').addEventListener('click', () => { problemSeed = (problemSeed + 1) % 4294967296; problem = showProblem(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-pa', 'ans-pb', 'ans-pab', 'ans-ind'], checks = grade(problem.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', checks[i] ? 'false' : 'true'));
    const right = checks.filter(Boolean).length, wrong = ['P(A)', 'P(B)', 'P(A∩B)', 'factorization'].filter((_, i) => !checks[i]);
    $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct. Check: ${wrong.join(', ')}${hintsShown < 3 ? '. Try a hint' : ''}.`;
  });
  $('practice-hint').addEventListener('click', () => {
    const hints = hintsFor(problem);
    if (hintsShown < hints.length) { const li = document.createElement('li'); li.textContent = hints[hintsShown++]; $('practice-hints').append(li); }
    if (hintsShown >= hints.length) $('practice-feedback').textContent = 'All hints shown.';
  });
  $('practice-show').addEventListener('click', () => {
    const sol = $('practice-solution');
    sol.replaceChildren(...solutionText(problem).map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    sol.hidden = false;
  });
  onWidthChange([$('scatter'), $('bars')], update);
  update();
}
init();
