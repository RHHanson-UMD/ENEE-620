/** ENEE 620 course map: the single source of order for the course index, the review page, the reference sheet
 *  and search. Two levels: overarching topic areas (numbered 01–05, in the order the course teaches the material), each with
 *  named subtopics. A subtopic lists its published lessons by slug, in order; `coming: true` marks a planned
 *  subtopic with no lesson yet (shown without a link). Regenerate the pages with: node scripts/build-course-map.mjs */
const OCW436 = { title: 'MIT OCW 6.436J, <em>Fundamentals of Probability</em>', url: 'https://ocw.mit.edu/courses/6-436j-fundamentals-of-probability-fall-2018/', license: 'CC BY-NC-SA' };
const OCW041 = { title: 'MIT OCW 6.041SC, <em>Probabilistic Systems Analysis and Applied Probability</em>', url: 'https://ocw.mit.edu/courses/6-041sc-probabilistic-systems-analysis-and-applied-probability-fall-2013/', license: 'CC BY-NC-SA' };
const PISHRO = { title: 'H. Pishro-Nik, <em>Introduction to Probability, Statistics and Random Processes</em>', url: 'https://www.probabilitycourse.com/', license: 'free to read' };
const OCW432 = { title: 'MIT OCW 6.432, <em>Stochastic Processes, Detection, and Estimation</em>', url: 'https://ocw.mit.edu/courses/6-432-stochastic-processes-detection-and-estimation-spring-2004/', license: 'CC BY-NC-SA' };
const OCW262 = { title: 'MIT OCW 6.262, <em>Discrete Stochastic Processes</em>', url: 'https://ocw.mit.edu/courses/6-262-discrete-stochastic-processes-spring-2011/', license: 'CC BY-NC-SA' };

export const AREAS = [
  { id: 'probability-foundations', number: '01', title: 'Probability foundations', subtopics: [
    { id: 'probability-spaces', title: 'Probability spaces', line: 'Outcomes, events and the axioms; σ-fields and limits of events.', source: OCW436, lessons: ['probability-spaces', 'sigma-fields-event-limits'] },
    { id: 'conditioning-events', title: 'Conditioning and independence of events', line: 'Conditional probability, independence of events and Bayes’ rule.', source: OCW436, lessons: ['conditional-probability-bayes'] },
  ] },
  { id: 'random-variables-expectation', number: '02', title: 'Random variables, expectation and joint laws', subtopics: [
    { id: 'distributions', title: 'Distributions', line: 'Random variables, distribution functions, and discrete and continuous laws.', source: OCW041, lessons: ['distribution-functions', 'discrete-continuous-laws'] },
    { id: 'expectation', title: 'Expectation', line: 'Expectation built from simple random variables.', source: OCW041, lessons: ['expectation-simple-functions'] },
    { id: 'joint-laws', title: 'Joint laws', line: 'Joint distribution functions, rectangles and marginals.', source: PISHRO, lessons: ['joint-distributions'] },
    { id: 'transformations', title: 'Transformations', line: 'Functions of random variables and vectors: preimages and Jacobians.', source: OCW041, lessons: ['change-of-variables'] },
    { id: 'moment-bounds', title: 'Moment bounds', line: 'Markov, Chebyshev and Chernoff bounds on tail probabilities.', source: OCW041, lessons: ['tail-bounds'] },
    { id: 'transforms', title: 'Transforms', line: 'Characteristic functions: affine maps, sums and moments.', source: OCW436, lessons: ['characteristic-functions'] },
    { id: 'independence', title: 'Independence and correlation', line: 'Independent random vectors, and uncorrelated variables that are not independent.', source: PISHRO, lessons: ['independent-random-vectors', 'uncorrelated-dependent'] },
  ] },
  { id: 'conditioning-estimation', number: '03', title: 'Conditioning and estimation', subtopics: [
    { id: 'conditioning', title: 'Conditioning', line: 'Conditioning on probability-zero events, and conditional independence.', source: OCW041, lessons: ['conditioning-limits', 'conditional-independence'] },
    { id: 'conditional-expectation', title: 'Conditional expectation', line: 'The conditional expectation operator, its working rules and the tower property.', source: OCW432, lessons: ['conditional-expectation-operator', 'conditional-expectation-identities', 'tower-smoothing'] },
    { id: 'estimation', title: 'Estimation', line: 'MMSE estimation and the orthogonality principle.', source: OCW432, lessons: ['mmse-orthogonality'] },
  ] },
  { id: 'gaussian-random-vectors', number: '04', title: 'Gaussian random vectors', subtopics: [
    { id: 'gaussian-vectors', title: 'Jointly Gaussian vectors', line: 'The projection definition and conditional Gaussian estimation.', source: OCW432, lessons: ['joint-gaussian', 'gaussian-conditioning'] },
    { id: 'covariance-structure', title: 'Covariance structure', line: 'Eigendecomposition of a covariance matrix and singular Gaussians.', source: OCW432, lessons: ['covariance-eigenbasis'] },
  ] },
  { id: 'random-processes', number: '05', title: 'Random processes and limits', subtopics: [
    { id: 'process-models', title: 'Process models and stationarity', line: 'Sample paths, finite-dimensional laws and stationarity.', source: OCW262, lessons: ['process-models'] },
    { id: 'real-sequences', title: 'Real sequences', line: 'lim sup, lim inf and Cauchy criteria.', source: OCW436, lessons: ['real-sequences-cauchy'] },
    { id: 'convergence-modes', title: 'Modes of convergence', line: 'Almost sure, in probability, in mean and in distribution, and how they relate.', source: OCW436, lessons: ['convergence-modes'] },
    { id: 'convexity-jensen', title: 'Convexity and Jensen’s inequality', line: 'Convex functions, the chord and tangent views, and the Jensen gap.', source: OCW436, lessons: ['jensen-inequality'] },
    { id: 'limit-theorems', title: 'Laws of large numbers and the central limit theorem', line: 'Averages of independent variables and their limits.', source: OCW436, lessons: [], coming: true },
    { id: 'power-spectral-density', title: 'Power spectral density', line: 'Spectral representations, units and normalization.', source: OCW262, lessons: [], coming: true },
    { id: 'filtering-spectral-estimation', title: 'Filtering and spectral estimation', line: 'Time- and frequency-domain analysis.', source: OCW262, lessons: [], coming: true },
    { id: 'markov-chains', title: 'Markov chains', line: 'Transition probabilities and long-run behaviour.', source: OCW262, lessons: [], coming: true },
  ] },
];

export const SUBTOPICS = AREAS.flatMap(a => a.subtopics.map(s => ({ ...s, area: a.id, areaTitle: a.title })));

/** Old identifiers (earlier chapter, area and subtopic ids) and the subtopics they now cover. */
export const ALIASES = {
  'lectures-1-4': ['probability-spaces', 'conditioning-events'],
  'lectures-5-8': ['distributions', 'expectation', 'joint-laws'],
  'lectures-9-12': ['joint-laws', 'transformations', 'moment-bounds', 'transforms'],
  'lectures-13-14': ['transforms', 'independence'],
  'lectures-15-16': ['conditioning', 'conditional-expectation'],
  'lectures-17-18': ['conditional-expectation', 'estimation', 'gaussian-vectors'],
  'lectures-19-20': ['gaussian-vectors', 'covariance-structure', 'estimation'],
  'lectures-21-23': ['process-models', 'real-sequences', 'convergence-modes', 'convexity-jensen'],
  'future-roadmap': ['process-models'],
  'random-vectors-estimation': ['joint-laws', 'transformations', 'independence', 'conditioning', 'conditional-expectation', 'estimation', 'gaussian-vectors', 'covariance-structure'],
  'limits-convergence': ['real-sequences', 'convergence-modes', 'limit-theorems'],
  'expectation-inequalities': ['expectation', 'moment-bounds', 'convexity-jensen'],
};

/** A ?chapter= value → the subtopic ids it selects: a subtopic, every subtopic of an area, or an old alias. */
export function resolveTopic(id) {
  if (SUBTOPICS.some(s => s.id === id)) return [id];
  const area = AREAS.find(a => a.id === id); if (area) return area.subtopics.map(s => s.id);
  return ALIASES[id] ? [...ALIASES[id]] : [];
}
export const subtopicOf = slug => SUBTOPICS.find(s => s.lessons.includes(slug))?.id ?? null;


/** Shared navigation, generated on every published page. */
export const courseNavigation = {
  brand: 'ENEE 620 / Learning Lab',
  primary: [{label:'Topics',href:'index.html#topics'}, {label:'Study guide',href:'study-guide.html'}, {label:'Resources',href:'resources.html'}, {label:'Search',href:'search.html'}],
  tools: [{label:'Mixed review',href:'review.html'}, {label:'Reference sheet',href:'reference.html'}, {label:'Mastery checks',href:'mastery.html'}],
};
