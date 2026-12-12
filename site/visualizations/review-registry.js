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
import * as limits from './limit-theorems-engine.js';
import * as sequences from './sequences-engine.js';
import * as conditioning from './conditioning-engine.js';
import * as processes from './process-engine.js';
import * as markov from './markov-engine.js';
import * as psd from './psd-engine.js';
import * as filtering from './filter-engine.js';
import * as martingales from './martingale-engine.js';
import * as products from './product-space-engine.js';
import { SUBTOPICS } from './course-plan.js';

/** Problem codes are (seed − 1)·CODE_BASE + index, so CODE_BASE bounds the number of entries ever registered. */
export const CODE_BASE = 64;
export const MAX_SEED = 100000;

export const LESSONS = [
  { index: 0, slug: 'probability-spaces', chapter: 'probability-spaces', title: 'Probability spaces: outcomes, events and the axioms', engine: space, note: "Answers within 0.001 count." },
  { index: 1, slug: 'sigma-fields-event-limits', chapter: 'probability-spaces', title: 'σ-fields, limits of events and sequential continuity', engine: sigma, note: "Answers within 0.001 count." },
  { index: 2, slug: 'conditional-probability-bayes', chapter: 'conditioning-events', title: "Conditioning, independence and Bayes' rule", engine: bayes, note: "Answers within 0.001 count." },
  { index: 29, slug: 'product-spaces', chapter: 'product-spaces', title: 'Product spaces: repeated experiments, coordinate events and cylinder events', engine: products, note: "Answers within 0.001 count; fractions such as 2/9 are fine." },
  { index: 3, slug: 'distribution-functions', chapter: 'distributions', title: 'Random variables and the left-continuous CDF', engine: cdf, note: "Answers within 0.001 count." },
  { index: 4, slug: 'discrete-continuous-laws', chapter: 'distributions', title: 'pmfs, pdfs and mixtures', engine: laws, note: "Answers within 0.001 count." },
  { index: 5, slug: 'expectation-simple-functions', chapter: 'expectation', title: 'Building E[X] from staircases', engine: staircase, note: "Give E[X_1], E[X_2] and E[X]. Answers within 0.001 count." },
  { index: 6, slug: 'joint-distributions', chapter: 'joint-laws', title: 'Joint CDFs, rectangles and marginals', engine: joint, note: "Answers within 0.001 count." },
  { index: 7, slug: 'change-of-variables', chapter: 'transformations', title: 'Change of variables and Jacobians', engine: transform, note: "Answers within 0.5% are accepted; fractions are fine." },
  { index: 8, slug: 'tail-bounds', chapter: 'moment-bounds', title: 'How tight are the tail bounds? Markov, Chebyshev, Chernoff', engine: tail, note: "Give Markov's bound E[X]/t, Chebyshev's bound σ²/(t − m)² and the optimized Chernoff bound on P(X ≥ t). Answers within 1% count." },
  { index: 9, slug: 'characteristic-functions', chapter: 'transforms', title: 'Characteristic functions: affine maps, sums and moments', engine: cf, note: "Give E[Y], Var Y and |φ_Y(v₀)|. Answers within 0.5% count." },
  { index: 10, slug: 'independent-random-vectors', chapter: 'independence', title: 'Independent random vectors: factor the law', engine: indvec, note: "Answers within 0.001 count." },
  { index: 11, slug: 'uncorrelated-dependent', chapter: 'independence', title: 'Uncorrelated is not independent', engine: dependence, note: "Answers within 0.005 are accepted; fractions such as 1/4 are fine." },
  { index: 22, slug: 'conditioning-limits', chapter: 'conditioning', title: 'Conditioning on a probability-zero event', engine: conditioning, note: "Answers within 0.001 count." },
  { index: 13, slug: 'conditional-independence', chapter: 'conditioning', title: 'Conditional independence: neither implies the other', engine: condind, note: "Answers within 0.001 count." },
  { index: 14, slug: 'conditional-expectation-operator', chapter: 'conditional-expectation', title: 'E[X | Y]: from a function of y to a random variable', engine: condexp, note: "Answers within 0.001 count." },
  { index: 12, slug: 'conditional-expectation-identities', chapter: 'conditional-expectation', title: 'Working rules for conditional expectation', engine: identities, note: "Answers within 0.001 count." },
  { index: 15, slug: 'tower-smoothing', chapter: 'conditional-expectation', title: 'The tower property: projecting in two steps', engine: tower, note: "Answers within 0.001 count." },
  { index: 16, slug: 'mmse-orthogonality', chapter: 'estimation', title: 'MMSE estimation and the orthogonality principle', engine: mmse, note: "Answers within 0.005 are accepted; fractions such as 1/4 are fine." },
  { index: 17, slug: 'joint-gaussian', chapter: 'gaussian-vectors', title: 'Gaussian vectors: every projection is Gaussian', engine: gaussvec, note: "Answers within 0.001 count." },
  { index: 18, slug: 'covariance-eigenbasis', chapter: 'covariance-structure', title: 'Covariance eigenbasis and singular Gaussians', engine: covariance, note: "Original problems with integer entries. Answers within 0.01 (or 0.5%) are accepted." },
  { index: 23, slug: 'process-models', chapter: 'process-models', title: 'Random sequences: sample paths and finite-dimensional laws', engine: processes, note: "Answers within 0.001 count." },
  { index: 21, slug: 'real-sequences-cauchy', chapter: 'real-sequences', title: 'Real sequences, lim sup, lim inf and Cauchy criteria', engine: sequences, note: "Answers within 0.001 count." },
  { index: 19, slug: 'convergence-modes', chapter: 'convergence-modes', title: 'Modes of convergence: the map and its counterexamples', engine: convergence, note: "Decide whether X_n converges to the stated limit in each mode." },
  { index: 20, slug: 'jensen-inequality', chapter: 'convexity-jensen', title: "Jensen's inequality: the chord, the tangent and the gap", engine: jensen, note: "Give g(EX), E g(X) and the gap. Answers within 0.001 count." },
  { index: 24, slug: 'limit-theorems', chapter: 'limit-theorems', title: 'Laws of large numbers and the central limit theorem', engine: limits, note: "Probabilities within 0.001 count; n must be exact." },
  { index: 25, slug: 'markov-chains', chapter: 'markov-chains', title: 'Markov chains: transitions, n-step laws and long-run behaviour', engine: markov, note: "Answers within 0.001 count." },
  { index: 26, slug: 'power-spectral-density', chapter: 'power-spectral-density', title: 'Power spectral density of wide-sense stationary processes', engine: psd, note: "Answers within 0.001 (or 0.1%) count; fractions such as 3/4 are fine." },
  { index: 27, slug: 'filtering-processes', chapter: 'filtering-spectral-estimation', title: 'Filtering random processes: LTI systems driven by WSS inputs, and spectral estimation', engine: filtering, note: "Answers within 0.001 (or 0.1%) count; fractions such as 3/4 are fine." },
  { index: 28, slug: 'martingales', chapter: 'martingales', title: 'Martingales: fair games and the conditional mean of the next value', engine: martingales, note: "Answers within 0.001 count." },
];

/** Review topics: the subtopics of the course plan that have at least one review lesson, in plan order (the order of
 *  LESSONS is not used for ordering). `chapter` on each lesson is its subtopic id (see content/course-plan.json); the
 *  ids are used by review.html?chapter=. */
export const CHAPTERS = SUBTOPICS.filter(s => LESSONS.some(L => L.chapter === s.id)).map(s => ({ id: s.id, label: `${s.areaTitle}: ${s.title}` }));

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
