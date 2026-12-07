/** Narrow-screen layout shared by the lesson figures. On screens up to 650 px wide a figure is redrawn with a viewBox
 *  as wide as its on-screen box, so one SVG unit is one pixel and an 11-unit label is an 11 px label; wider screens
 *  keep each figure's design size. Layout only: nothing here changes what a figure computes or shows. */
export const NARROW = '(max-width: 650px)';
export const isNarrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;

/** The [W, H] to draw: the design size, or on narrow screens the on-screen width w and a height of
 *  max(minH, min(H, stretch·w·H/W)), so a wide, short figure grows a little taller than its proportion. */
export function fitSize(svg, W, H, { minH = 220, stretch = 1.6 } = {}) {
  if (!isNarrow() || typeof svg?.getBoundingClientRect !== 'function') return [W, H];
  const w = Math.round(svg.getBoundingClientRect().width);
  if (!(w > 0 && w < W)) return [W, H];
  return [w, Math.round(Math.max(Math.min(minH, H), Math.min(H, stretch * w * H / W)))];
}

/** A font scale for figures that keep their design viewBox: the factor that brings a `base`-unit label to at least
 *  `px` pixels at the SVG's on-screen width (1 on wide screens or when the figure is already large enough). */
export function fontScale(svg, W, base = 11, px = 10.5) {
  if (!isNarrow() || typeof svg?.getBoundingClientRect !== 'function') return 1;
  const w = svg.getBoundingClientRect().width;
  return w > 0 && w < W ? Math.max(1, (px * W) / (base * w)) : 1;
}

/** Keep every k-th item of an evenly spaced tick list, with k the smallest step that puts neighbouring labels at least
 *  `gap` pixels apart; the counting starts at the centre tick (0 by default) when the list has one, so it is kept.
 *  Ticks are numbers or [value, label] pairs; pos maps a value to its pixel position. */
export function thinTicks(list, pos, gap, centre = 0) {
  if (list.length < 3) return list;
  const val = t => (Array.isArray(t) ? t[0] : t), p = list.map(t => pos(val(t)));
  const step = Math.min(...p.slice(1).map((q, i) => Math.abs(q - p[i])));
  const k = Math.max(1, Math.ceil(gap / step)); if (k === 1) return list;
  const z = Math.max(0, list.findIndex(t => Math.abs(val(t) - centre) < 1e-9));
  return list.filter((_, i) => (i - z) % k === 0);
}

/** Call redraw when any of the figures changes on-screen width (a resize, a rotation, a panel opening) or the page
 *  crosses the narrow breakpoint. Redrawing changes only the height, so it does not retrigger itself. */
export function onWidthChange(svgs, redraw) {
  let pending = false;
  const run = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; redraw(); }); };
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', run);
  if (typeof ResizeObserver !== 'function') return;
  const widths = new Map();
  const ro = new ResizeObserver(entries => {
    let changed = false;
    for (const e of entries) { const w = Math.round(e.contentRect.width), old = widths.get(e.target); widths.set(e.target, w); if (old !== undefined && old !== w) changed = true; }
    if (changed) run();
  });
  for (const s of svgs) if (s) ro.observe(s);
}
