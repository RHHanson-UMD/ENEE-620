// Registry for browser/figures.spec.mjs. Every page in site/visualizations/ must appear in FIGURES or in
// NO_CONTROLS; the spec fails on a page that is in neither, so a new figure cannot be skipped silently.
import {FIGURES_A} from './part-a.mjs';
import {FIGURES_B} from './part-b.mjs';

/** All checks by page; a page's checks from several parts are concatenated. */
export const FIGURES={};
for(const part of [FIGURES_A,FIGURES_B])for(const [page,checks] of Object.entries(part))(FIGURES[page]??=[]).push(...checks);

/** Pages whose checks cannot test a reset, because the page has no reset, restore or preset control. Adding one
 *  to a page means removing it here and giving its checks a reset. */
export const NO_RESET=[
 'visualizations/characteristic-functions.html',
 'visualizations/conditional-expectation-identities.html',
 'visualizations/conditional-expectation-operator.html',
 'visualizations/conditional-probability-bayes.html',
 'visualizations/discrete-continuous-laws.html',
 'visualizations/distribution-functions.html',
 'visualizations/expectation-simple-functions.html',
 'visualizations/independent-random-vectors.html',
 'visualizations/jensen-inequality.html',
 'visualizations/joint-distributions.html',
 'visualizations/probability-spaces.html',
 'visualizations/process-models.html',
 'visualizations/real-sequences-cauchy.html',
 'visualizations/tower-smoothing.html',
];

/** Pages with nothing to operate, and why. */
export const NO_CONTROLS={};
