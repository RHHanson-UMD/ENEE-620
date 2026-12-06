/** ENEE 620 course map: the single source of order for the course index, the review page, the reference sheet
 *  and search. Two levels: overarching topic areas (numbered 01–05, in the order the material builds), each with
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
  { id: 'random-variables-expectation', number: '02', title: 'Random variables and expectation', subtopics: [
    { id: 'distributions', title: 'Distributions', line: 'Random variables, distribution functions, discrete and continuous laws, and transformed variables.', source: OCW041, lessons: ['distribution-functions', 'discrete-continuous-laws', 'change-of-variables'] },
    { id: 'expectation-inequalities', title: 'Expectation and inequalities', line: 'Expectation as an integral, Jensen’s inequality and tail bounds.', source: OCW041, lessons: ['expectation-simple-functions', 'jensen-inequality', 'tail-bounds'] },
    { id: 'transforms', title: 'Transforms', line: 'Characteristic functions: affine maps, sums and moments.', source: OCW436, lessons: ['characteristic-functions'] },
  ] },
  { id: 'random-vectors-estimation', number: '03', title: 'Random vectors, conditioning and estimation', subtopics: [
    { id: 'joint-laws', title: 'Joint laws and independence', line: 'Joint distributions and marginals, independent random vectors, correlation and covariance.', source: PISHRO, lessons: ['joint-distributions', 'independent-random-vectors', 'uncorrelated-dependent', 'covariance-eigenbasis'] },
    { id: 'conditioning', title: 'Conditioning', line: 'Conditioning on probability-zero events, conditional independence and conditional expectation identities.', source: OCW041, lessons: ['conditioning-limits', 'conditional-independence', 'conditional-expectation-identities'] },
    { id: 'conditional-expectation', title: 'Conditional expectation and estimation', line: 'The conditional expectation operator, the tower property and the orthogonality principle.', source: OCW432, lessons: ['conditional-expectation-operator', 'tower-smoothing', 'mmse-orthogonality'] },
    { id: 'gaussian-vectors', title: 'Gaussian random vectors', line: 'Jointly Gaussian models and conditional Gaussian estimation.', source: OCW432, lessons: ['joint-gaussian', 'gaussian-conditioning'] },
  ] },
  { id: 'limits-convergence', number: '04', title: 'Limits and convergence', subtopics: [
    { id: 'real-sequences', title: 'Real sequences', line: 'lim sup, lim inf and Cauchy criteria.', source: OCW436, lessons: ['real-sequences-cauchy'] },
    { id: 'convergence-modes', title: 'Modes of convergence', line: 'Almost sure, in probability, in mean and in distribution, and how they relate.', source: OCW436, lessons: ['convergence-modes'] },
    { id: 'limit-theorems', title: 'Laws of large numbers and the central limit theorem', line: 'Averages of independent variables and their limits.', source: OCW436, lessons: [], coming: true },
  ] },
  { id: 'random-processes', number: '05', title: 'Random processes', subtopics: [
    { id: 'process-models', title: 'Process models and stationarity', line: 'Sample paths, finite-dimensional laws and stationarity.', source: OCW262, lessons: ['process-models'] },
    { id: 'power-spectral-density', title: 'Power spectral density', line: 'Spectral representations, units and normalization.', source: OCW262, lessons: [], coming: true },
    { id: 'filtering-spectral-estimation', title: 'Filtering and spectral estimation', line: 'Time- and frequency-domain analysis.', source: OCW262, lessons: [], coming: true },
    { id: 'markov-chains', title: 'Markov chains', line: 'Transition probabilities and long-run behaviour.', source: OCW262, lessons: [], coming: true },
  ] },
];

export const SUBTOPICS = AREAS.flatMap(a => a.subtopics.map(s => ({ ...s, area: a.id, areaTitle: a.title })));

/** Old identifiers (lecture-range chapters and the former roadmap group) and the subtopics they now cover. */
export const ALIASES = {
  'lectures-1-4': ['probability-spaces', 'conditioning-events'],
  'lectures-5-8': ['distributions', 'expectation-inequalities'],
  'lectures-9-12': ['joint-laws', 'distributions', 'expectation-inequalities'],
  'lectures-13-14': ['transforms', 'joint-laws'],
  'lectures-15-16': ['conditioning'],
  'lectures-17-18': ['conditional-expectation'],
  'lectures-19-20': ['gaussian-vectors', 'joint-laws'],
  'lectures-21-23': ['real-sequences', 'convergence-modes', 'expectation-inequalities'],
  'future-roadmap': ['process-models'],
};

/** A ?chapter= value → the subtopic ids it selects: a subtopic, every subtopic of an area, or an old alias. */
export function resolveTopic(id) {
  if (SUBTOPICS.some(s => s.id === id)) return [id];
  const area = AREAS.find(a => a.id === id); if (area) return area.subtopics.map(s => s.id);
  return ALIASES[id] ? [...ALIASES[id]] : [];
}
export const subtopicOf = slug => SUBTOPICS.find(s => s.lessons.includes(slug))?.id ?? null;
