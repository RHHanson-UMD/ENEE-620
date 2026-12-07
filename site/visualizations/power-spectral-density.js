// Controller for the power-spectral-density lesson. All mathematics lives in psd-engine.js.
import { FAMILIES, model, numericPower, BAND_PRESETS, bandPower, bandPowerNumeric, ar1, averagedPeriodogram, practiceProblem, problemText, solutionText, grade } from './psd-engine.js';
import { axisTicks } from './axis-ticks.js';

const $ = id => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
/** Notation used in readouts and status lines, kept in one place. */
export const SYMBOLS = { R: 'R_X', S: 'S_X', power: 'R_X(0)', N0half: 'N₀/2', lineWord: 'line' };
export const DEFAULTS = { fam: 'exp', pP: 2, pa: 3, pf0: 2, pT: 1, pB: 2, ara: 0.8, ars: 0.6, arn: '64', ark: 16, arseed: 9, bfam: 'exp', bf1: 1, bf2: 3 };
const PARAM_IDS = { P: 'pP', a: 'pa', f0: 'pf0', T: 'pT', B: 'pB' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--sd${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.1 : 1);
/** Draw in on-screen pixels: when a figure renders narrower than its design width, the viewBox takes the rendered
 *  width (and a proportionate height), so 11–12 unit labels stay 11–12 px on small screens instead of shrinking. */
function fit(svg, W, H) {
  const w = Math.round(typeof svg.getBoundingClientRect === 'function' ? svg.getBoundingClientRect().width : 0);
  return w > 0 && w < W ? [w, Math.round(Math.max(240, Math.min(H, w * 0.85)))] : [W, H];
}
/** Keep every k-th tick (always keeping 0 when present) so neighbouring labels are at least `gap` px apart. */
function thin(list, px, gap) {
  if (list.length < 3) return list;
  const pos = list.map(t => px(Array.isArray(t) ? t[0] : t)), step = Math.min(...pos.slice(1).map((p, i) => p - pos[i]));
  const k = Math.max(1, Math.ceil(gap / step)); if (k === 1) return list;
  const z = Math.max(0, list.findIndex(t => (Array.isArray(t) ? t[0] : t) === 0));
  return list.filter((_, i) => (i - z) % k === 0);
}
function el(name, attrs = {}, text) { const e = document.createElementNS(SVGNS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 1 : 0);
/** Axes; ticks are numbers or [value, label] pairs. */
function frame(svg, W0, H0, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 52 }) {
  clear(svg);
  const [W, H] = fit(svg, W0, H0); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 14, t = 14, b = 48, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0))), xz = px(Math.min(x1, Math.max(x0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: xz, x2: xz, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const tk = v => (Array.isArray(v) ? v : [v, lab(v)]);
  for (const [v, s] of thin(xticks ?? [x0, x1], px, 44).map(tk)) g.append(el('text', { x: px(v), y: H - b + 21 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, s));
  for (const [v, s] of thin((yticks ?? [y0, y1]).slice().reverse(), py, 22).reverse().map(tk)) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, s));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, x0, x1, y0, y1 };
}
/** The y-axis ticks of each figure as [value, label] pairs, from the same data the figures draw; exported for the
 *  axis tests. Labels take their decimals from the tick step (axis-ticks.js). */
const topOf = (M, X) => Math.max(1e-9, ...(M.density ? sample(M.S, -X, X, 1600).map(p => p[1]) : []), ...M.lines.map(l => l.w));
export const spectrumAxes = (key, params) => { const M = model(key, params); return { r: axisTicks(-M.power, M.power), s: axisTicks(0, topOf(M, 8)) }; };
export const arAxes = (a, s2, N, K, seed) => { const A = ar1(a, s2), E = averagedPeriodogram(a, s2, N, K, seed); return { y: axisTicks(0, Math.max(...sample(A.S, -Math.PI, Math.PI, 800).map(p => p[1]), ...E.bins.map(b => b.S))) }; };
export const bandAxes = key => { const pre = BAND_PRESETS[key]; return { y: axisTicks(0, topOf(model(pre.family, pre.params), 10)) }; };
const sample = (f, a, b, n = 600) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; });
/** Spectral lines as arrows from 0 to their weight, labelled with the weight. */
function arrows(F, lines, color) {
  for (const L of lines) {
    if (L.f < F.x0 || L.f > F.x1) continue;
    const x = F.px(L.f), y0 = F.py(0), y1 = F.py(L.w);
    F.g.append(el('line', { x1: x, x2: x, y1: y0, y2: y1 + 6, stroke: color, 'stroke-width': 2.5 }));
    F.g.append(el('path', { d: `M${x - 6},${y1 + 8}L${x},${y1}L${x + 6},${y1 + 8}Z`, fill: color }));
    F.g.append(el('text', { x: L.f < 0 ? x - 8 : x + 8, y: y1 + 12, 'text-anchor': L.f < 0 ? 'end' : 'start', 'font-size': 11 * fs(), fill: color }, fmt(L.w, 2)));
  }
}

// ---------------------------------------------------------------- 02 spectrum

const paramsFromControls = () => Object.fromEntries(Object.entries(PARAM_IDS).map(([k, id]) => [k, +$(id).value]));
export function spectrumView(key, params) {
  const M = model(key, params), num = numericPower(M), F = FAMILIES[key];
  const s0 = M.density ? fmt(M.S(0)) : M.lines.some(l => l.f === 0) ? `${SYMBOLS.lineWord} of weight ${fmt(M.lines[0].w)}` : `0 (no density; ${SYMBOLS.lineWord}s only)`;
  const status = {
    exp: `${SYMBOLS.R} is integrable, so Wiener–Khinchin applies: ${SYMBOLS.S}(f) = 2aP/(a² + (2πf)²) is a continuous, nonnegative density whose area is ${SYMBOLS.power}.`,
    dcos: `${SYMBOLS.R} is integrable; the cosine moves the peak of the density to ±f₀, and the area is still ${SYMBOLS.power}.`,
    tri: `${SYMBOLS.R} is integrable; ${SYMBOLS.S}(f) = PT sinc²(fT) touches 0 at f = ±1/T, ±2/T, … but never goes below it.`,
    band: `${SYMBOLS.R}(τ) = P sinc(2Bτ) is not absolutely integrable, yet the spectral measure has the density ${SYMBOLS.N0half} = ${fmt(M.N0half)} per Hz on |f| ≤ B: integrability is sufficient, not necessary.`,
    sine: M.p.f0 === 0 ? `With f₀ = 0, X(t) = A cos Θ does not change with t: ${SYMBOLS.R} is the constant P and the spectral measure is one line of weight P at f = 0.`
      : `${SYMBOLS.R}(τ) = P cos(2πf₀τ) does not decay, so there is no PSD function: the spectral measure is two lines of weight P/2 at ±f₀. A = ${fmt(M.A, 3)}, and ${SYMBOLS.R}(1/f₀) = ${SYMBOLS.power}, so X(t + 1/f₀) = X(t) a.s.`,
  }[key];
  return { M, num, s0, status, intLabel: M.density ? '∫ S_X(f) df (numerical)' : 'Sum of line weights', l1: M.integrable ? 'yes' : 'no', uses: F.uses };
}
function updateSpectrum() {
  const key = $('fam').value, V = spectrumView(key, paramsFromControls());
  for (const [k, id] of Object.entries(PARAM_IDS)) { $(`${id}-value`).textContent = $(id).value; $(id).disabled = !V.uses.includes(k); }
  $('s-power').textContent = fmt(V.M.power); $('s-int').textContent = fmt(V.num); $('s-int-label').textContent = V.intLabel; $('s-zero').textContent = V.s0; $('s-l1').textContent = V.l1; $('s-status').textContent = V.status;
  const M = V.M, P = M.power;
  // R_X(τ)
  const FR = frame($('rplot'), 520, 320, { x0: -3, x1: 3, y0: -1.1 * P, y1: 1.15 * P, xlabel: 'τ (s)', xticks: [-3, -2, -1, 0, 1, 2, 3], yticks: axisTicks(-P, P), l: 52 });
  FR.g.append(el('path', { d: pathOf(sample(M.R, -3, 3, 1200).map(([x, y]) => [FR.px(x), FR.py(y)])), fill: 'none', stroke: col(1), 'stroke-width': 2.2 }));
  if (key === 'band') for (let k = -Math.floor(6 * M.p.B); k <= 6 * M.p.B; k++) { const t = k / (2 * M.p.B); if (k && Math.abs(t) <= 3) FR.g.append(el('circle', { cx: FR.px(t), cy: FR.py(0), r: 3.5, fill: col(2) })); }
  FR.g.append(el('circle', { cx: FR.px(0), cy: FR.py(P), r: 6, fill: 'none', stroke: col(2), 'stroke-width': 2.5 }));
  // S_X(f)
  const f1 = 8, dens = M.density ? sample(M.S, -f1, f1, 1600) : [], top = Math.max(1e-9, ...dens.map(p => p[1]), ...M.lines.map(l => l.w));
  const FS = frame($('splot'), 520, 320, { x0: -f1, x1: f1, y0: 0, y1: 1.15 * top, xlabel: 'f (Hz)', xticks: [-8, -4, 0, 4, 8], yticks: axisTicks(0, top), l: 52 });
  if (dens.length) {
    const pts = dens.map(([x, y]) => [FS.px(x), FS.py(y)]);
    FS.g.append(el('path', { d: pathOf([[FS.px(-f1), FS.py(0)], ...pts, [FS.px(f1), FS.py(0)]]) + 'Z', fill: col(3), opacity: 0.3 }));
    FS.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: col(3), 'stroke-width': 2.2 }));
  }
  arrows(FS, M.lines, col(2));
}

// ---------------------------------------------------------------- 04 AR(1)

const PI_TICKS = [[-Math.PI, '−π'], [-Math.PI / 2, '−π/2'], [0, '0'], [Math.PI / 2, 'π/2'], [Math.PI, 'π']];
export function arView(a, s2, N, K, seed) {
  const A = ar1(a, s2), E = averagedPeriodogram(a, s2, N, K, seed), S0 = A.S(0);
  const rel = Math.abs(E.at0 - S0) / S0;
  const status = K === 1 ? `One periodogram (K = 1): its value at each frequency scatters about as widely as S_X itself. Raise K to average.`
    : `Averaging K = ${K} periodograms: away from ω = 0 and ±π the spread at each frequency is roughly S_X/√${K}, about ${Math.round(100 / Math.sqrt(K))}% of S_X. At ω = 0 the estimate is ${Math.round(100 * rel)}% from S_X(e^{j0}).`;
  return { A, E, S0, status };
}
function updateAR() {
  const a = +$('ara').value, s2 = +$('ars').value, N = +$('arn').value, K = +$('ark').value, seed = +$('arseed').value;
  for (const k of ['ara', 'ars', 'ark', 'arseed']) $(`${k}-value`).textContent = minus($(k).value);
  const { A, E, S0, status } = arView(a, s2, N, K, seed);
  $('a-r0').textContent = fmt(A.R0); $('a-ms').textContent = fmt(E.meanSquare); $('a-s0').textContent = fmt(S0); $('a-p0').textContent = fmt(E.at0); $('a-status').textContent = status;
  const curve = sample(A.S, -Math.PI, Math.PI, 800), top = Math.max(...curve.map(p => p[1]), ...E.bins.map(b => b.S));
  const F = frame($('arplot'), 880, 340, { x0: -Math.PI, x1: Math.PI, y0: 0, y1: 1.08 * top, xlabel: 'ω (rad/sample)', xticks: PI_TICKS, yticks: axisTicks(0, top) });
  F.g.append(el('line', { x1: F.px(-Math.PI), x2: F.px(Math.PI), y1: F.py(A.R0), y2: F.py(A.R0), stroke: col(0), 'stroke-dasharray': '6 5', 'stroke-width': 1.4 }));
  F.g.append(el('path', { d: pathOf(curve.map(([x, y]) => [F.px(x), F.py(y)])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  for (const b of E.bins) F.g.append(el('circle', { cx: F.px(b.w), cy: F.py(b.S), r: N > 64 ? 2.6 : 3.6, fill: col(2) }));
}

// ---------------------------------------------------------------- 05 band power

export function bandView(key, a, b) {
  const pre = BAND_PRESETS[key], M = model(pre.family, pre.params), f1 = Math.min(a, b), f2 = Math.max(a, b);
  const exact = bandPower(M, f1, f2), num = bandPowerNumeric(M, f1, f2), share = exact / M.power;
  let status = a > b ? `f₁ > f₂, so the band is read as ${fmt(f1, 1)} ≤ |f| ≤ ${fmt(f2, 1)} Hz. ` : '';
  if (f1 === f2 && !exact) status += 'An empty band: a single frequency carries no power unless a spectral line sits there.';
  else if (M.lines.length) status += exact > 0 ? 'Both lines ±f₀ fall in the band, so it holds all of the power.' : 'No spectral line falls in the band, so it holds no power at all.';
  else status += `The band holds ${fmt(100 * share, 1)}% of the power: twice the area under ${SYMBOLS.S} from f₁ to f₂.`;
  return { M, f1, f2, exact, num, share, status };
}
function updateBand() {
  for (const k of ['bf1', 'bf2']) $(`${k}-value`).textContent = $(k).value;
  const V = bandView($('bfam').value, +$('bf1').value, +$('bf2').value), M = V.M;
  $('b-exact').textContent = fmt(V.exact); $('b-num').textContent = fmt(V.num); $('b-total').textContent = fmt(M.power); $('b-share').textContent = `${fmt(100 * V.share, 1)}%`; $('b-status').textContent = V.status;
  const X = 10, dens = M.density ? sample(M.S, -X, X, 2000) : [], top = Math.max(1e-9, ...dens.map(p => p[1]), ...M.lines.map(l => l.w));
  const F = frame($('bandplot'), 880, 320, { x0: -X, x1: X, y0: 0, y1: 1.15 * top, xlabel: 'f (Hz)', xticks: [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10], yticks: axisTicks(0, top) });
  for (const [lo, hi] of [[V.f1, V.f2], [-V.f2, -V.f1]]) {
    if (hi <= lo) continue;
    if (M.density) { const pts = sample(M.S, lo, hi, 400).map(([x, y]) => [F.px(x), F.py(y)]); F.g.append(el('path', { d: pathOf([[F.px(lo), F.py(0)], ...pts, [F.px(hi), F.py(0)]]) + 'Z', fill: col(1), opacity: 0.45 })); }
    else F.g.append(el('rect', { x: F.px(lo), y: F.py(top * 1.15), width: F.px(hi) - F.px(lo), height: F.py(0) - F.py(top * 1.15), fill: col(1), opacity: 0.18 }));
  }
  if (dens.length) F.g.append(el('path', { d: pathOf(dens.map(([x, y]) => [F.px(x), F.py(y)])), fill: 'none', stroke: col(3), 'stroke-width': 2.2 }));
  arrows(F, M.lines, col(2));
  for (const v of [V.f1, V.f2, -V.f1, -V.f2]) F.g.append(el('line', { x1: F.px(v), x2: F.px(v), y1: F.py(0), y2: F.py(top * 1.15), stroke: line(), 'stroke-dasharray': '3 4' }));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
const ANSWER_IDS = ['ans-power', 'ans-s', 'ans-band'];
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ANSWER_IDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateSpectrum(); updateAR(); updateBand(); }
function init() {
  $('fam').addEventListener('change', updateSpectrum); for (const id of Object.values(PARAM_IDS)) $(id).addEventListener('input', updateSpectrum);
  for (const id of ['ara', 'ars', 'ark', 'arseed']) $(id).addEventListener('input', updateAR); $('arn').addEventListener('change', updateAR);
  $('bfam').addEventListener('change', updateBand); for (const id of ['bf1', 'bf2']) $(id).addEventListener('input', updateBand);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, ANSWER_IDS.map(id => $(id).value));
    ANSWER_IDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  let pending = false, lastW = window.innerWidth;
  window.addEventListener('resize', () => { if (pending || window.innerWidth === lastW) return; pending = true; requestAnimationFrame(() => { pending = false; lastW = window.innerWidth; redrawAll(); }); });
  redrawAll();
}
if (typeof document !== 'undefined') init();
