/** Shared numerical special functions for the ENEE 620 lessons (course-local; not learning-core).
 *  Pure and deterministic; no DOM access.
 *
 *  erf: Abramowitz & Stegun 7.1.26 rational approximation, |erf(x) − erfA(x)| ≤ 1.5e-7 for every real x.
 *  This module performs no input validation: erfA(±Infinity) = ±1 and erfA(NaN) = NaN, matching the
 *  copies it replaces. Engines that must reject non-finite input (covariance-engine.js) check first.
 *  The arithmetic is written in exactly the operation order of the original copies, so results are
 *  bit-for-bit identical (test/numerics.test.js compares against frozen copies of all three).
 */

/** Largest |error| of erfA. */
export const ERF_MAX_ERROR = 1.5e-7;
/** Largest |error| of normalCdf: Φ(x) = (1 + erf(x/√2))/2 halves the erf bound. */
export const NORMAL_CDF_MAX_ERROR = 0.75e-7;

/** Abramowitz & Stegun 7.1.26 approximation to the error function. */
export function erfA(x) {
  const s = x < 0 ? -1 : 1, ax = Math.abs(x), t = 1 / (1 + 0.3275911 * ax);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax));
}

/** Standard normal CDF Φ, exact at ±Infinity, otherwise from erfA (|error| ≤ NORMAL_CDF_MAX_ERROR). */
export const normalCdf = x => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * (1 + erfA(x / Math.SQRT2)));
