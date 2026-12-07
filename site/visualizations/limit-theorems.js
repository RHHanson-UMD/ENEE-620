// Controller for the laws-of-large-numbers and central-limit-theorem lesson. All mathematics lives in
// limit-theorems-engine.js.
import { LAWS, CLT_LAWS, law, hypotheses, chebyshevBound, cauchyTail, simulatePaths, bandStats, standardizedSums, ecdf, kolmogorov, exactLess,
  spreadCurve, fitSlope, referenceIqr, SPREAD_NS, practiceProblem, problemText, solutionText, grade, PRACTICE_FIELDS } from './limit-theorems-engine.js';
import { normalCdf } from './numerics.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { wlaw: 'exponential', weps: 0.15, wn: 100, wseed: 1, claw: 'exponential', cn: '10', cx: 0.5, cseed: 1, flaw: 'cauchy' };
/** Simulation sizes, stated on the page. */
export const SIZES = { paths: 200, steps: 2000, shown: 24, reps: 4000, spreadPaths: 400 };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--lt${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 900px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
/** Drop y tick labels closer than gap pixels. Without a centre, keep greedily from the bottom up. With a centre,
 *  always keep the centre tick, then consider the others in order of pixel distance from it, keeping each group at
 *  the same distance (a symmetric pair) only when all of it clears every kept label, so thinning stays symmetric. */
export function thinTicks(ticks, py, gap, centre) {
  if (centre == null) {
    const kept = []; let lastY = -Infinity;
    for (const t of [...ticks].sort((p, q) => py(q[0]) - py(p[0]))) { const y = py(t[0]); if (Math.abs(lastY - y) < gap) continue; lastY = y; kept.push(t); }
    return kept;
  }
  const yc = py(centre), kept = ticks.filter(([v]) => v === centre);
  const rest = ticks.filter(([v]) => v !== centre).map(t => [t, Math.abs(py(t[0]) - yc)]).sort((p, q) => p[1] - q[1]);
  for (let i = 0; i < rest.length;) {
    let j = i; while (j < rest.length && rest[j][1] - rest[i][1] < 1e-6) j++;
    const group = rest.slice(i, j).map(r => r[0]);
    if (group.every(([v]) => kept.every(([u]) => Math.abs(py(u) - py(v)) >= gap))) kept.push(...group);
    i = j;
  }
  return kept;
}
/** Axes with optional log scales; tick labels given as [value, text] pairs, thinned by thinTicks around ycentre. */
function frame(svg, W, H, { x0, x1, y0, y1, logx = false, logy = false, xlabel = '', ylabel = '', xticks = [], yticks = [], ycentre, l = 56 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 14, t = 14, b = 36 * fs(), tx = v => (logx ? Math.log10(v) : v), ty = v => (logy ? Math.log10(v) : v);
  const px = x => l + (tx(x) - tx(x0)) / (tx(x1) - tx(x0)) * (W - l - r), py = y => t + (ty(y1) - ty(y)) / (ty(y1) - ty(y0)) * (H - t - b);
  const g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  for (const [v, s] of xticks) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, s));
  for (const [v, s] of thinTicks(yticks, py, 15 * fs(), ycentre)) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, s));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  if (ylabel) g.append(el('text', { x: l + 6, y: t + 12 * fs(), 'font-size': 12 * fs(), fill: ink() }, ylabel));
  svg.append(g); return { g, px, py };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LOG_TICKS = [[1, '1'], [10, '10'], [100, '100'], [1000, '1000']];

// ---------------------------------------------------------------- 01 the weak law

const simCache = new Map();
function paths(key, seed) {
  const k = `${key}:${seed}`;
  if (!simCache.has(k)) { if (simCache.size > 8) simCache.clear(); simCache.set(k, simulatePaths(key, { paths: SIZES.paths, steps: SIZES.steps, seed: 1000 + seed })); }
  return simCache.get(k);
}
/** Readouts for the weak-law section. */
export function weakView(key, eps, n, seed) {
  const L = law(key), sim = paths(key, seed), B = bandStats(sim, L.center, eps), cheb = chebyshevBound(L.variance, n, eps);
  let status;
  if (key === 'cauchy') status = `No mean: the band is drawn around the median 0. X̄_n is standard Cauchy for every n, so P(|X̄_n| ≥ ε) = ${fmt(cauchyTail(eps))} at every n and the fraction outside does not shrink.`;
  else if (!Number.isFinite(L.variance)) status = `σ² = ∞, so Chebyshev gives no bound. E|X| < ∞, so the weak law still holds, but slowly: the fluctuations of X̄_n − μ are of order n^(−1/3) here.`;
  else status = B.outsideAt[n] <= cheb ? `Chebyshev holds with room: ${fmt(B.outsideAt[n])} of the paths are outside the band at n = ${n}, against the bound ${fmt(cheb)}.`
    : `At n = ${n}, ${fmt(B.outsideAt[n])} of the simulated paths are outside the band, above the bound ${fmt(cheb)}: sampling noise with ${SIZES.paths} paths.`;
  return { L, sim, B, cheb, status };
}
/** The running-means y axis: centre c (the mean, or the median for Cauchy), half-height h, and the candidate ticks. */
export function weakAxis(key, eps, seed) {
  const sim = paths(key, seed), c = law(key).center, devs = []; for (let p = 0; p < sim.M; p++) devs.push(Math.abs(sim.means[p * sim.N + 9] - c)); devs.sort((a, b) => a - b);
  const h = Math.max(2.5 * eps, 1.3 * devs[Math.floor(0.9 * devs.length)]);
  return { c, h, yt: [c - h, c - eps, c, c + eps, c + h].map(v => [v, fmt(v, 2)]) };
}
function updateWeak() {
  const key = $('wlaw').value, eps = +$('weps').value, n = +$('wn').value, seed = +$('wseed').value;
  $('weps-value').textContent = eps.toFixed(2); $('wn-value').textContent = String(n); $('wseed-value').textContent = String(seed);
  const { L, sim, B, cheb, status } = weakView(key, eps, n, seed);
  $('w-mu').textContent = Number.isNaN(L.mean) ? 'none' : fmt(L.mean); $('w-var').textContent = fmt(L.variance);
  $('w-at').textContent = fmt(B.outsideAt[n]); $('w-cheb').textContent = Number.isNaN(cheb) ? 'none' : fmt(cheb); $('w-after').textContent = fmt(B.outsideAfter[n]);
  $('w-status').textContent = status;
  // paths
  const { c, h, yt } = weakAxis(key, eps, seed), W = 880, H = 340;
  const F = frame($('wpaths'), W, H, { x0: 1, x1: sim.N, y0: c - h, y1: c + h, logx: true, xlabel: 'n (log scale)', xticks: LOG_TICKS, yticks: yt, ycentre: c });
  F.g.append(el('rect', { x: F.px(1), y: F.py(c + eps), width: F.px(sim.N) - F.px(1), height: Math.max(1, F.py(c - eps) - F.py(c + eps)), fill: col(1), opacity: 0.16 }));
  F.g.append(el('line', { x1: F.px(1), x2: F.px(sim.N), y1: F.py(c), y2: F.py(c), stroke: col(1), 'stroke-width': 1.4, 'stroke-dasharray': '6 5' }));
  const idx = []; for (let m = 1; m <= sim.N; m = Math.max(m + 1, Math.round(m * 1.02))) idx.push(m); if (idx.at(-1) !== sim.N) idx.push(sim.N);
  for (let p = 0; p < SIZES.shown; p++) {
    const pts = idx.map(m => [F.px(m), F.py(clamp(sim.means[p * sim.N + m - 1], c - h, c + h))]);
    const out = Math.abs(sim.means[p * sim.N + n - 1] - c) >= eps;
    F.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: out ? col(2) : col(0), 'stroke-width': out ? 1.6 : 1, opacity: out ? 0.95 : 0.55 }));
  }
  F.g.append(el('line', { x1: F.px(n), x2: F.px(n), y1: F.py(c + h), y2: F.py(c - h), stroke: col(3), 'stroke-width': 1.6 }));
  // fractions
  const G = frame($('wfrac'), W, 300, { x0: 1, x1: sim.N, y0: 0, y1: 1, logx: true, xlabel: 'n (log scale)', xticks: LOG_TICKS, yticks: [[0, '0'], [0.5, '0.5'], [1, '1']] });
  const curve = (f, color, dash) => G.g.append(el('path', { d: pathOf(idx.map(m => [G.px(m), G.py(clamp(f(m), 0, 1))])), fill: 'none', stroke: color, 'stroke-width': 2.2, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
  curve(m => B.outsideAfter[m], col(3));
  curve(m => B.outsideAt[m], col(2));
  if (!Number.isNaN(cheb)) curve(m => chebyshevBound(L.variance, m, eps), col(1), '7 5');
  if (key === 'cauchy') curve(() => cauchyTail(eps), col(1), '7 5');
  G.g.append(el('line', { x1: G.px(n), x2: G.px(n), y1: G.py(1), y2: G.py(0), stroke: col(3), 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
}

// ---------------------------------------------------------------- 03 the central limit theorem

const cltCache = new Map();
function sums(key, n, seed) {
  const k = `${key}:${n}:${seed}`;
  if (!cltCache.has(k)) { if (cltCache.size > 12) cltCache.clear(); cltCache.set(k, standardizedSums(key, n, { reps: SIZES.reps, seed: 5000 + 97 * seed + n })); }
  return cltCache.get(k);
}
export function cltView(key, n, x0, seed) {
  const Z = sums(key, n, seed), K = kolmogorov(Z), phi = normalCdf(x0), emp = ecdf(Z, x0), exact = exactLess(key, n, x0);
  const floor = 0.87 / Math.sqrt(SIZES.reps);
  const status = Number.isNaN(exact)
    ? `D = ${fmt(K.D)}. With ${SIZES.reps} draws even exactly normal samples give D near ${fmt(floor, 3)} on average, so smaller values cannot be resolved here.`
    : `Exact P(Z_n < ${fmt(x0, 2)}) − Φ(${fmt(x0, 2)}) = ${fmt(exact - phi)}${key === 'bernoulli' ? '; Z_n is a lattice variable, so its CDF jumps and D shrinks only like 1/√n' : ''}.`;
  return { Z, K, phi, emp, exact, status };
}
function updateClt() {
  const key = $('claw').value, n = +$('cn').value, x0 = +$('cx').value, seed = +$('cseed').value;
  $('cx-value').textContent = fmt(x0, 2); $('cseed-value').textContent = String(seed);
  const { Z, K, phi, emp, exact, status } = cltView(key, n, x0, seed);
  $('c-phi').textContent = fmt(phi); $('c-emp').textContent = fmt(emp); $('c-exact').textContent = Number.isNaN(exact) ? 'not computed' : fmt(exact); $('c-ks').textContent = fmt(K.D);
  $('c-status').textContent = status;
  const F = frame($('cplot'), 880, 340, { x0: -3.5, x1: 3.5, y0: 0, y1: 1, xlabel: 'x', xticks: [-3, -2, -1, 0, 1, 2, 3].map(v => [v, fmt(v, 0)]), yticks: [[0, '0'], [0.5, '0.5'], [1, '1']] });
  // histogram of Z_n, scaled so its tallest bar is 0.35
  const bins = 28, w = 7 / bins, counts = new Array(bins).fill(0);
  for (const z of Z) { const b = Math.floor((z + 3.5) / w); if (b >= 0 && b < bins) counts[b]++; }
  const dens = counts.map(cn => cn / (Z.length * w)), top = Math.max(0.4, ...dens), sc = 0.35 / top;
  dens.forEach((d, b) => { if (d > 0) F.g.append(el('rect', { x: F.px(-3.5 + b * w) + 1, y: F.py(d * sc), width: Math.max(1, F.px(w) - F.px(0) - 2), height: F.py(0) - F.py(d * sc), fill: col(3), opacity: 0.28 })); });
  const grid = Array.from({ length: 351 }, (_, i) => -3.5 + i * 0.02);
  F.g.append(el('path', { d: pathOf(grid.map(x => [F.px(x), F.py(sc * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI))])), fill: 'none', stroke: col(3), 'stroke-width': 1.4, 'stroke-dasharray': '4 4' }));
  F.g.append(el('path', { d: pathOf(grid.map(x => [F.px(x), F.py(normalCdf(x))])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  // empirical CDF as a left-continuous step function
  const pts = [[F.px(-3.5), F.py(ecdf(Z, -3.5))]]; let last = ecdf(Z, -3.5);
  for (let i = 0; i < Z.length; i++) { const z = Z[i]; if (z <= -3.5 || z >= 3.5 || (i && Z[i - 1] === z)) continue; const v = ecdf(Z, z), after = ecdf(Z, z + 1e-12); if (after !== last) { pts.push([F.px(z), F.py(v)], [F.px(z), F.py(after)]); last = after; } }
  pts.push([F.px(3.5), F.py(last)]);
  F.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: col(2), 'stroke-width': 1.8 }));
  if (Number.isFinite(K.at) && Math.abs(K.at) < 3.5) { const a = ecdf(Z, K.at), b = ecdf(Z, K.at + 1e-12), f = normalCdf(K.at), e = Math.abs(a - f) > Math.abs(b - f) ? a : b; F.g.append(el('line', { x1: F.px(K.at), x2: F.px(K.at), y1: F.py(f), y2: F.py(e), stroke: col(0), 'stroke-width': 3 })); }
  F.g.append(el('line', { x1: F.px(x0), x2: F.px(x0), y1: F.py(0), y2: F.py(1), stroke: col(0), 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
}

// ---------------------------------------------------------------- 04 when the hypotheses fail

const spreadCache = new Map();
function spread(key) { if (!spreadCache.has(key)) spreadCache.set(key, spreadCurve(simulatePaths(key, { paths: SIZES.spreadPaths, steps: SIZES.steps, seed: 9000 + Object.keys(LAWS).indexOf(key) }))); return spreadCache.get(key); }
export function failView(key) {
  const H = hypotheses(key), pts = spread(key), slope = fitSlope(pts), yes = 'holds', L = H.L;
  const verdicts = {
    weak: H.weak ? `${yes}: E|X| < ∞` : 'fails: E|X| = ∞', strong: H.strong ? `${yes}: E|X| < ∞` : 'fails: E|X| = ∞',
    clt: H.clt ? `${yes}: σ² < ∞` : H.meanFinite ? 'fails: σ² = ∞' : 'fails: no mean, σ² = ∞',
  };
  let status;
  if (key === 'cauchy') status = 'E|X| = ∞. The characteristic function of X̄_n is φ(u/n)ⁿ = e^{−|u|}: X̄_n has the same standard Cauchy law for every n, so averaging does not concentrate it and neither law of large numbers holds.';
  else if (!H.clt) status = 'E|X| < ∞, so both laws of large numbers hold, but σ² = ∞: (S_n − nμ)/(σ√n) is not even defined, and the fluctuations of X̄_n shrink like n^(−1/3), not n^(−1/2).';
  else status = 'Every hypothesis holds: X̄_n → μ (a.s.) and (P), and the spread of X̄_n follows the CLT scale 2·0.6745·σ/√n.';
  return { H, L, pts, slope, verdicts, status };
}
function updateFail() {
  const key = $('flaw').value, { H, L, pts, slope, verdicts, status } = failView(key);
  $('f-abs').textContent = fmt(L.absMean); $('f-var').textContent = fmt(L.variance);
  $('f-weak').textContent = verdicts.weak; $('f-strong').textContent = verdicts.strong; $('f-clt').textContent = verdicts.clt;
  $('f-slope').textContent = fmt(slope, 2); $('f-beta').textContent = fmt(H.beta, 2); $('f-status').textContent = status;
  const pos = pts.filter(p => p.iqr > 0), ref = SPREAD_NS.map(n => referenceIqr(key, n)).filter(Number.isFinite);
  const vals = [...pos.map(p => p.iqr), ...ref], lo = 10 ** Math.floor(Math.log10(Math.min(...vals))), hi = 10 ** Math.ceil(Math.log10(Math.max(...vals)));
  const yt = []; for (let v = lo; v <= hi * 1.0001; v *= 10) yt.push([v, v >= 1 ? String(Math.round(v)) : String(+v.toPrecision(1))]);
  const F = frame($('fplot'), 880, 340, { x0: 1, x1: SIZES.steps, y0: lo, y1: hi, logx: true, logy: true, xlabel: 'n (log scale)', ylabel: 'IQR of X̄_n (log scale)', xticks: LOG_TICKS, yticks: yt });
  if (ref.length) F.g.append(el('path', { d: pathOf(SPREAD_NS.map(n => [F.px(n), F.py(referenceIqr(key, n))])), fill: 'none', stroke: col(1), 'stroke-width': 2, 'stroke-dasharray': '7 5' }));
  else { const a = pos.find(p => p.n === 10) ?? pos[0]; F.g.append(el('path', { d: pathOf([1, SIZES.steps].map(n => [F.px(n), F.py(clamp(a.iqr * (n / a.n) ** -0.5, lo, hi))])), fill: 'none', stroke: col(1), 'stroke-width': 1.6, 'stroke-dasharray': '2 5' })); }
  F.g.append(el('path', { d: pathOf(pos.map(p => [F.px(p.n), F.py(p.iqr)])), fill: 'none', stroke: col(2), 'stroke-width': 2.2 }));
  for (const p of pos) F.g.append(el('circle', { cx: F.px(p.n), cy: F.py(p.iqr), r: 4.5, fill: col(2) }));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const { id } of PRACTICE_FIELDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateWeak(); updateClt(); updateFail(); }
function init() {
  for (const k of ['wlaw', 'weps', 'wn', 'wseed']) { $(k).addEventListener('input', updateWeak); $(k).addEventListener('change', updateWeak); }
  for (const k of ['claw', 'cn', 'cx', 'cseed']) { $(k).addEventListener('input', updateClt); $(k).addEventListener('change', updateClt); }
  $('flaw').addEventListener('change', updateFail);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = PRACTICE_FIELDS.map(f => f.id), ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
export { CLT_LAWS };
