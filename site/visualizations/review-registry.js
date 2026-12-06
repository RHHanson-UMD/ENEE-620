/** Registry for the mixed review page. Each entry points at a published lesson whose engine exports
 *  practiceProblem(seed), problemText, solutionText, grade, PRACTICE_FIELDS and answerKey. Entries are
 *  append-only: `index` is part of every problem code, so it must never change or be reused. `note` is the lesson's
 *  own instruction and tolerance line from its practice section, copied verbatim. `frame`, where present, wraps the
 *  engine's prompt in the lesson's surrounding sentence. */
import * as space from './space-engine.js';
import * as sigma from './sigma-engine.js';
import * as bayes from './bayes-engine.js';
import * as cdf from './cdf-engine.js';
import * as laws from './laws-engine.js';
import * as staircase from './staircase-engine.js';
import * as joint from './joint-engine.js';
import * as transform from './transform-engine.js';
import * as tail from './tail-engine.js';
import * as cf from './cf-engine.js';
import * as indvec from './indvec-engine.js';
import * as dependence from './dependence-engine.js';
import * as identities from './identities-engine.js';
import * as condind from './condind-engine.js';
import * as condexp from './condexp-engine.js';
import * as tower from './tower-engine.js';
import * as mmse from './mmse-engine.js';
import * as gaussvec from './gaussvec-engine.js';
import * as covariance from './covariance-engine.js';
import * as convergence from './convergence-engine.js';
import * as jensen from './jensen-engine.js';
import * as sequences from './sequences-engine.js';
import * as conditioning from './conditioning-engine.js';

/** Chapters in index order (oldest lectures first), with the ids used on the course index. */
export const CHAPTERS = [
  { id: 'lectures-1-4', label: 'Lectures 1–4: Probability foundations' },
  { id: 'lectures-5-8', label: 'Lectures 5–8: Random variables and expectation' },
  { id: 'lectures-9-12', label: 'Lectures 9–12: Random vectors, moments and transformations' },
  { id: 'lectures-13-14', label: 'Lectures 13–14: Independence and distribution transforms' },
  { id: 'lectures-15-16', label: 'Lectures 15–16: Conditional laws and independence' },
  { id: 'lectures-17-18', label: 'Lectures 17–18: Conditional expectation and estimation' },
  { id: 'lectures-19-20', label: 'Lectures 19–20: Gaussian random vectors and estimation' },
  { id: 'lectures-21-23', label: 'Lectures 21–23: Convergence of random sequences' },
];

/** Problem codes are (seed − 1)·CODE_BASE + index, so CODE_BASE bounds the number of entries ever registered. */
export const CODE_BASE = 64;
export const MAX_SEED = 100000;

export const LESSONS = [
  { index: 0, slug: 'probability-spaces', chapter: 'lectures-1-4', title: 'Probability spaces: outcomes, events and the axioms', engine: space, note: "Answers within 0.001 count." },
  { index: 1, slug: 'sigma-fields-event-limits', chapter: 'lectures-1-4', title: 'σ-fields, limits of events and sequential continuity', engine: sigma, note: "Answers within 0.001 count." },
  { index: 2, slug: 'conditional-probability-bayes', chapter: 'lectures-1-4', title: "Conditioning, independence and Bayes' rule", engine: bayes, note: "Answers within 0.001 count." },
  { index: 3, slug: 'distribution-functions', chapter: 'lectures-5-8', title: 'Random variables and the left-continuous CDF', engine: cdf, note: "Answers within 0.001 count." },
  { index: 4, slug: 'discrete-continuous-laws', chapter: 'lectures-5-8', title: 'pmfs, pdfs and mixtures', engine: laws, note: "Answers within 0.001 count." },
  { index: 5, slug: 'expectation-simple-functions', chapter: 'lectures-5-8', title: 'Building E[X] from staircases', engine: staircase, note: "Give E[X_1], E[X_2] and E[X]. Answers within 0.001 count." },
  { index: 6, slug: 'joint-distributions', chapter: 'lectures-9-12', title: 'Joint CDFs, rectangles and marginals', engine: joint, note: "Answers within 0.001 count." },
  { index: 7, slug: 'change-of-variables', chapter: 'lectures-9-12', title: 'Change of variables and Jacobians', engine: transform, note: "Answers within 0.5% are accepted; fractions are fine." },
  { index: 8, slug: 'tail-bounds', chapter: 'lectures-9-12', title: 'How tight are the tail bounds? Markov, Chebyshev, Chernoff', engine: tail, note: "Give Markov's bound E[X]/t, Chebyshev's bound σ²/(t − m)² and the optimized Chernoff bound on P(X ≥ t). Answers within 1% count." },
  { index: 9, slug: 'characteristic-functions', chapter: 'lectures-13-14', title: 'Characteristic functions: affine maps, sums and moments', engine: cf, note: "Give E[Y], Var Y and |φ_Y(v₀)|. Answers within 0.5% count." },
  { index: 10, slug: 'independent-random-vectors', chapter: 'lectures-13-14', title: 'Independent random vectors: factor the law', engine: indvec, note: "Answers within 0.001 count." },
  { index: 11, slug: 'uncorrelated-dependent', chapter: 'lectures-13-14', title: 'Uncorrelated is not independent', engine: dependence, note: "Answers within 0.005 are accepted; fractions such as 1/4 are fine." },
  { index: 22, slug: 'conditioning-limits', chapter: 'lectures-15-16', title: 'Conditioning on a probability-zero event', engine: conditioning, note: "Decide both questions exactly.", frame: t => `A pmf on {0, 1}³ is proportional to the weights below, written n(x₁, x₂, y). ${t}` },
  { index: 13, slug: 'conditional-independence', chapter: 'lectures-15-16', title: 'Conditional independence: neither implies the other', engine: condind, note: "Answers within 0.001 count." },
  { index: 12, slug: 'conditional-expectation-identities', chapter: 'lectures-15-16', title: 'Working rules for conditional expectation', engine: identities, note: "Answers within 0.001 count." },
  { index: 14, slug: 'conditional-expectation-operator', chapter: 'lectures-17-18', title: 'E[X | Y]: from a function of y to a random variable', engine: condexp, note: "Answers within 0.001 count." },
  { index: 15, slug: 'tower-smoothing', chapter: 'lectures-17-18', title: 'The tower property: projecting in two steps', engine: tower, note: "Answers within 0.001 count." },
  { index: 16, slug: 'mmse-orthogonality', chapter: 'lectures-17-18', title: 'MMSE estimation and the orthogonality principle', engine: mmse, note: "Answers within 0.005 are accepted; fractions such as 1/4 are fine." },
  { index: 17, slug: 'joint-gaussian', chapter: 'lectures-19-20', title: 'Gaussian vectors: every projection is Gaussian', engine: gaussvec, note: "Answers within 0.001 count." },
  { index: 18, slug: 'covariance-eigenbasis', chapter: 'lectures-19-20', title: 'Covariance eigenbasis and singular Gaussians', engine: covariance, note: "Original problems with integer entries. Answers within 0.01 (or 0.5%) are accepted." },
  { index: 21, slug: 'real-sequences-cauchy', chapter: 'lectures-21-23', title: 'Real sequences, lim sup, lim inf and Cauchy criteria', engine: sequences, note: "Answers within 0.001 count." },
  { index: 19, slug: 'convergence-modes', chapter: 'lectures-21-23', title: 'Modes of convergence: the map and its counterexamples', engine: convergence, note: "Decide whether X_n converges to the stated limit in each mode." },
  { index: 20, slug: 'jensen-inequality', chapter: 'lectures-21-23', title: "Jensen's inequality: the chord, the tangent and the gap", engine: jensen, note: "Give g(EX), E g(X) and the gap. Answers within 0.001 count." },
];

export const lessonHref = L => `./visualizations/${L.slug}.html`;
export const encodeCode = (L, seed) => (seed - 1) * CODE_BASE + L.index;
/** Problem code → { lesson, seed }, or null for a code that names no registered lesson. */
export function decodeCode(code) {
  const c = Number(code); if (!Number.isInteger(c) || c < 0) return null;
  const lesson = LESSONS.find(L => L.index === c % CODE_BASE), seed = Math.floor(c / CODE_BASE) + 1;
  return lesson && seed <= MAX_SEED ? { lesson, seed } : null;
}

/** A rendered problem: everything the page shows for one code, built only from the lesson engine. */
export function buildProblem(lesson, seed) {
  const E = lesson.engine, P = E.practiceProblem(seed);
  return { lesson, seed, code: encodeCode(lesson, seed), P, prompt: lesson.frame ? lesson.frame(E.problemText(P)) : E.problemText(P), note: lesson.note, steps: E.solutionText(P), fields: E.PRACTICE_FIELDS, grade: raw => E.grade(P.answers, raw), key: () => E.answerKey(P) };
}

/** Deterministic session generator: pick a lesson uniformly among the checked chapters, then a seed. */
export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function drawProblem(rng, chapterIds) {
  const pool = LESSONS.filter(L => chapterIds.includes(L.chapter)); if (!pool.length) return null;
  const lesson = pool[Math.floor(rng() * pool.length)], seed = 1 + Math.floor(rng() * MAX_SEED);
  return buildProblem(lesson, seed);
}
