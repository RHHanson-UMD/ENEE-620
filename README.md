# ENEE-620: Random Processes in Communication and Control

Interactive learning companion for University of Maryland ENEE-620.

- Expected site: https://rhhanson-umd.github.io/ENEE-620/
- Main learning portal: https://rhhanson-umd.github.io/
- Project Manager status dashboard: https://github.com/RHHanson-UMD/ENEE-620/issues/23

## Local preview

```sh
python -m http.server 8000 -d site
```

Open http://localhost:8000/.

## Deploy

This repo is independently deployed with GitHub Actions. In GitHub, choose
Settings > Pages > Build and deployment > Source: GitHub Actions. The workflow
publishes `site/` on pushes to `main`.

## Checks

Run before opening a pull request:

```sh
npm test                                  # engines, lessons and static site checks (Node 20+)
python3 scripts/check_publication.py     # publication safety gate
```

`test/static-site.test.js` checks `site/` without a browser and with Node
built-ins only. It verifies that:

- every relative `href`/`src` resolves to a file in `site/`, and every `#anchor`
  names an id on its target page;
- ids are unique on each page, and every id a page script looks up exists on that page;
- every `<label for>` names a control, and every input, select and textarea has a label;
- every JavaScript file parses;
- the theme toggle restores, switches and stores the theme, even when storage is blocked.

Each check also runs on the deliberately broken mini-site in
`test/lib/static-fixtures.js`, written to a temporary directory, to show it
reports exactly the planted defects.

These checks cannot establish contrast, layout at small widths, focus order or
real keyboard behaviour; the browser smoke tests below cover part of that. Pattern scanning in
the publication gate is a safeguard, not a guarantee.

### Browser smoke tests

`browser/smoke.spec.mjs` runs every page in `site/` in headless Chromium
(Playwright), served over HTTP under the Pages base path by `browser/serve.mjs`.
New pages are picked up automatically. For each page it checks:

- no console errors, page errors or failed local requests;
- no horizontal overflow at 375 px and 1280 px;
- at 1280 px, the header brand, the study-tools bar, the on-this-page row and the
  page's first heading start at the same left edge (within 1 px);
- every on-this-page row has at least 2 links;
- no serious or critical axe violations (WCAG 2.1 A and AA, colour contrast included).

It also checks once that the theme toggle switches and persists across reloads
and pages, and that Tab reaches the skip link and the primary navigation with a
visible focus outline. On each lesson with controls, it requires that one
slider, number field, select or button changes what the page shows.

Pages that break a rule today are listed by rule in `browser/site.config.mjs`.
A new failure fails the run, and so does a listed failure that has been fixed,
so the list has to stay exact.

Run locally (installs Chromium into Playwright's cache):

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

In CI, the separate **Browser smoke tests** workflow runs these checks on every
pull request and on `main`, apart from the math tests. Its "Summarize results"
step lists every failed test with its first error lines. On failure, the
`playwright-report` artifact holds the HTML report, traces and screenshots.
Automated checks don't replace a human accessibility review.

Green pull-request checks do not mean the site is live. After a merge, three results
are reported separately: the pull-request checks (math, static and browser tests), the
Deploy GitHub Pages run's `deploy` job on `main`, and its `verify-live` job, which
checks https://rhhanson-umd.github.io/ENEE-620/ itself (see below).

### Live site verification

A green deploy does not prove the public site is current, so the `verify-live` job in
`.github/workflows/deploy.yml` checks the site itself once the `deploy` job has finished on `main`. `scripts/verify-live.mjs`
requests every page in `site/` under the course's base path and requires HTTP 200 and a byte-for-byte match with
the deployed commit's copy. It retries for about five minutes while the Pages CDN catches up. If `main` has moved
on, a later run checks the newer deploy, so a mismatch there is reported as a notice rather than a failure. It uses
Node built-ins and curl only. To check from your own machine:

```sh
npm run verify:live
```

`test/live.test.*` exercises it offline against a local stand-in server: a faithful copy passes, while a stale
page, a missing page and a site served at the wrong base path each fail.

### Per-figure checks

`browser/figures.spec.mjs` runs in the same job. For each interactive lesson, `browser/figures/` defines a known input
and the displayed output it must produce. The expected values come from small independent implementations in those
files, never from the page's own code. After the input, the page's reset (or restore/preset) control must restore
exactly the display shown on first load. Each page in `site/visualizations/` must have checks or be listed in
`NO_CONTROLS`. Pages with no reset control are listed in `NO_RESET`, so their reset is visibly untested. A failure
prints the selector and the text actually displayed.

Lesson widgets reset with a `data-reset` button inside their `<section>`, in its own `.actions` row after the
controls and styled as `lesson-button secondary` (a browser check keeps it text-sized at 1280 and 375 px), handled by
`site/assets/reset.js`: it puts the section's controls back to their values when the page finished loading and fires
`input` and `change`, so the lesson redraws through its own listeners.

The `browser` job always reports, so it can be a required check. It installs Chromium and runs the suite only when a
change touches `site/`, `browser/`, the Playwright config, the package files or the workflow itself; see
`browser/relevant.mjs`. A newer push to the same pull request cancels the older run.

### Page layout
Every page uses one column, the header's 1180 px container: lesson and study pages start on the same left edge as the
brand, the study-tools bar and the on-this-page row, and figures, tables and widgets may use the full width.
Paragraph and list lines are capped at 75ch. The rule is at the end of `site/assets/styles.css`; its `main#main`
selector outranks per-page widths, so a new page needs no layout CSS of its own (a page with a new main class goes
into that selector). `browser/layout.spec.mjs` checks the home page, the study guide and every lesson: left edges
within 1 px and a full-width column at 1280 px, prose near 75 characters, and no horizontal overflow at 375 px.

## Figure provenance

This repository follows the Learning Lab figure provenance standard
([FIGURE-PROVENANCE.md](https://github.com/RHHanson-UMD/RHHanson-UMD.github.io/blob/99e3aeb/docs/standards/FIGURE-PROVENANCE.md)).

- `content/figures.json` holds one record for every published figure: each interactive SVG (basis
  `original-computed`, generated by the lesson controller and engine named in `generator`), the favicon, and the
  owner-created cover. `docs/ASSETS.md` keeps the longer cover-art review.
- `scripts/validate_figures.py` and `schemas/figure-record.schema.json` are vendored unchanged from the portal at
  the commit recorded in `schemas/figure-provenance.vendor.json`. To update them, run
  `python3 scripts/vendor_figure_provenance.py PATH-TO-PORTAL-CHECKOUT FULL-COMMIT-SHA`.
- `test/test_figure_inventory.py` (run by `npm test`) checks:
  - the vendored files against their recorded SHA-256;
  - the records with the validator;
  - that every figure on the site has exactly one record, and no record points to a missing figure.

  **Adding a figure (an `<svg>`, `<img>` or `<canvas>`, or an image file) needs a record in the same PR.**

## Content rules

- Publish original explanations and independently drawn visualizations.
- Attribute textbooks and source examples. Never copy, trace, scan or embed textbook figures or reuse their captions or tables. Where a textbook figure is cited, build an original animation of the same idea with different data, unless it is a standard demonstration from a listed open source. Attribute it neutrally, e.g. ‘Original animation of the idea in [textbook key] Fig. N.’
- Do not publish unreleased or restricted homework.
- Even once officially released, confirm permission to republish solutions.
- Keep algorithm math tested independently of the presentation layer.

The course roadmap is illustrative, not an instructor syllabus. The homepage follows the ENEE 641-style expandable chapter/lesson catalog grouped into topic areas and subtopics in the order the material builds. `content/course-plan.json` is the single source of that order: each topic area is a part and each subtopic a topic, either a lesson topic with its lesson pages or an outline topic with a short generated page under `site/topics/` (summary and open sources), labelled “Outline”. `content/course-cards.json` holds only the open-source display labels and the earlier ids kept as anchor aliases. After changing either file run `npm run build:sequence` (`node scripts/build-sequence.mjs`; `--check` verifies without writing): it rewrites the index subject map, review checkboxes, reference grouping, Builds on / Next bars, outline pages, study guide, mastery, Resources, search and `site/visualizations/course-plan.js`. Each subtopic lists its original lesson cards and an open source.

## Review

- [Mixed review: practice across every chapter](site/review.html) draws a problem at random from the practice generator of each published lesson in the chosen chapters, checks answers, shows the worked solution and links back to the lesson. Problem codes (`?seed=`) make a session reproducible; `?chapter=` preselects one chapter. The session tally lives in memory only. Registry: `site/visualizations/review-registry.js`. Each lesson engine exports `problemText`, `solutionText`, `grade`, `PRACTICE_FIELDS` and `answerKey` for it.

## Reference

- [Reference sheet: definitions, conventions and key results](site/reference.html) restates, one line each, the definitions and results the published lessons state, by topic area and subtopic, each with a link to its lesson and an open source. A conventions box sits at the top, and a print stylesheet fits it on a few Letter pages.

## Search

- [Search](site/search.html) finds published lessons and their sections, reference-sheet statements and checklist lines, and the Math Concepts refreshers the lessons link to. Outline topics are found through their outline pages under `site/topics/`.
- It searches `site/search-index.json`, which `npm run build:sequence` (or `node scripts/build-search-index.js` alone) builds, in `content/course-plan.json` order, from the lesson and outline pages, `site/reference.html` and `site/visualizations/review-registry.js`. **Rebuild it after changing any of those files**: `test/search.test.js` fails when the committed index differs from a fresh build.

## Interactive lessons (in course-plan order)

The order follows how the material builds, as set in `content/course-plan.json`.

- [Probability spaces: outcomes, events and the axioms](site/visualizations/probability-spaces.html) — original interactive illustration: a five-sector spinner, a count of tests until the first pass and a point uniform in the unit square as finite, countable and uncountable sample spaces; why at most n outcomes can carry mass 1/n; a Venn calculator checking complements, monotonicity, inclusion–exclusion and the union bound; countable additivity as a limit of partial sums; and a seeded practice generator. Engine: `space-engine.js`.
- [σ-fields, limits of events and sequential continuity](site/visualizations/sigma-fields-event-limits.html) — original interactive illustration: a closure checker and σ-field generator for classes on a five-point space, a field that is not a σ-field, indicator strip charts for lim inf and lim sup of five original interval sequences, continuity of probability with envelopes for a convergent non-monotone sequence, points and closed intervals as limits of half-open intervals, and a seeded practice generator. Engine: `sigma-engine.js`.
- [Conditioning, independence and Bayes' rule](site/visualizations/conditional-probability-bayes.html) — original interactive illustration: P(· | A) on an eight-outcome space with editable weights and an exhaustive additivity check, the count of mutual and pairwise conditions, complements of independent events with a coupling slider, total probability and Bayes' rule drawn as area for two original scenarios with a second-observation update, and a seeded practice generator. Engine: `bayes-engine.js`.
- [Product spaces: repeated experiments, coordinate events and cylinder events](site/visualizations/product-spaces.html) — original interactive illustration: outcomes of repeated trials as sequences ω = (ω₁, ω₂, …) of 0s and 1s, the coordinate events Aᵢ = {ω : ωᵢ = 1} and cylinder events, fixing finitely many coordinates against fixing an outcome, the product σ-field generated by the coordinate events, the same construction for any finite outcome set, and independence as an assumption on P, with seeded outcomes on three values comparing independent and dependent trials that share the same one-coordinate law.
- [Random variables and the left-continuous CDF](site/visualizations/distribution-functions.html) — original interactive illustration: a measurability check of maps on a seven-outcome space against partition-generated σ-fields, F(a) = P(X < a) with open and closed dots and a toggle to the P(X ≤ a) convention, interval and point probabilities from F and its right limits checked against the law, the countable-jumps bound on a law with atoms at 1/k, and a seeded practice generator. Engine: `cdf-engine.js`.
- [pmfs, pdfs and mixtures](site/visualizations/discrete-continuous-laws.html) — original interactive illustration: a pmf with its staircase CDF beside a pdf with its integral CDF, a family of densities with unbounded peaks against f(x)·dx and short-interval probabilities, mixtures of a continuous and a four-atom law with the decomposition recovered from the CDF alone, the Cantor law as a beyond-the-core-material box, and a seeded practice generator. Engine: `laws-engine.js`.
- [Building E[X] from staircases](site/visualizations/expectation-simple-functions.html) — original interactive illustration: the dyadic staircase of simple random variables, E[X_n] from the CDF alone, the monotone limit (including an infinite mean), the split X = X⁺ − X⁻ (including an undefined mean), and the pmf and pdf formulas as the same limit.
- [Joint CDFs, rectangles and marginals](site/visualizations/joint-distributions.html) — original interactive illustration: the joint CDF F(a₁, a₂) = P(X₁ < a₁, X₂ < a₂) as a heat map with an animated marginal limit, the four-corner rectangle formula with draggable corners, staircase brackets for a region under a cubic built from F alone, two same-marginal pairs with different joint laws, a law carried by a sine curve with no joint pdf, and a seeded practice generator. Engine: `joint-engine.js`.
- [Change of variables and Jacobians](site/visualizations/change-of-variables.html) — original interactive illustration: preimages, inverse branches (including maps that are not one-to-one), Jacobian determinants in one and two dimensions, point masses from flat maps, singular linear maps, and probability conservation, with model-based results checked against simulation.
- [How tight are the tail bounds? Markov, Chebyshev, Chernoff](site/visualizations/tail-bounds.html) — original interactive illustration: Markov, second-moment, q-th moment, generalized Markov and Chernoff bounds against exact tails for six laws, the indicator picture, Chebyshev against Chernoff for sample means, and a seeded practice generator.
- [Characteristic functions: affine maps, sums and moments](site/visualizations/characteristic-functions.html) — original interactive illustration: the characteristic function as a curve in the unit disc, moments from derivatives at 0 (with the Cauchy kink), affine maps, two-dimensional slices with numeric inversion, products for independent sums, and where the moment generating function is finite.
- [Independent random vectors: factor the law](site/visualizations/independent-random-vectors.html) — original interactive illustration: CDF, pmf or pdf and support factorization tests on discrete and continuous laws with fixed marginals, an original ternary family that is pairwise but not mutually independent, functions of independent vectors against maps that share a coordinate, E[XY] = E[X]E[Y] with its characteristic-function form, and a seeded practice generator. Engine: `indvec-engine.js`.
- [Uncorrelated versus independent](site/visualizations/uncorrelated-dependent.html) — original interactive illustration: model-based rectangle probabilities that refuse to factor for uncorrelated pairs (angle, square and random-sign models), a witness search, best-line versus conditional-mean predictors, and generated practice.
- [Conditioning on a probability-zero event](site/visualizations/conditioning-limits.html) — original interactive illustration: the conditional law given {Y = y} as a limit over shrinking cells, with exact convergence rates and the cases where it is undefined (f_Y(y) = 0, non-atoms of a discrete Y); the law of total probability in density and CDF form; Bayes' formula; the density of X + Y by conditioning, including a dependent Gaussian pair where the convolution formula fails; and exact rational checks that independence and conditional independence do not imply each other. Engine: `conditioning-engine.js`.
- [Conditional independence: neither implies the other](site/visualizations/conditional-independence.html) — original interactive illustration: an editable 3 × 3 × 3 joint table with exact checks of independence and conditional independence, common-effect, common-cause and chain structures, event-level checks, the grouping property for a mutually independent family, and a seeded practice generator. Engine: `condind-engine.js`.
- [E[X | Y]: from a function of y to a random variable](site/visualizations/conditional-expectation-operator.html) — original interactive illustration: the recipe h(y) = E[X | Y = y], then h(Y), for a joint table and two densities, with exact sums and quadrature against binned simulation; conditional probability as E[1_A | Y]; versions that differ on probability-zero sets; the vector case with two conditional models that share E[X | Y]; and a seeded practice generator. Engine: `condexp-engine.js`.
- [Working rules for conditional expectation](site/visualizations/conditional-expectation-identities.html) — original interactive illustration: linearity, unbiasedness, independence, constants and taking out what is known, each checked directly and by the orthogonality-principle test on a discrete law (exact sums) and a density law (quadrature); the MMSE property with perturbed, constant and random competitor estimators; a proof-template sidebar; the law of total variance as a labelled beyond-the-core-material box; and a seeded practice generator. Engine: `identities-engine.js`.
- [The tower property: projecting in two steps](site/visualizations/tower-smoothing.html) — original interactive illustration: conditional expectation as block averaging on finite spaces, both orders of smoothing (and a non-nested contrast), the plane-then-line projection analogy in three dimensions, equivalent observations under one-to-one maps, conditioning on (Y, Z) before pulling out a function of Z, and a seeded practice generator. Engine: `tower-engine.js`.
- [MMSE estimation and the orthogonality principle](site/visualizations/mmse-orthogonality.html) — original interactive illustration: E[X | Y] as the MMSE estimator, the linear MMSE estimator from orthogonality to 1 and Y, the Pythagorean split MSE = MMSE + price of linearity + excess, orthogonality checks against five test functions, and residual independence (Gaussian, binary-in-noise, quadratic and linear non-Gaussian models). Closed forms are labelled separately from numerical evaluations. Engine: `mmse-engine.js`.
- [Gaussian vectors: every projection is Gaussian](site/visualizations/joint-gaussian.html) — original interactive illustration: the projection definition against a sign-flipped pair with Gaussian marginals, the scalar case with σ² = 0 and its characteristic function, X = μ + P·diag(I_r, 0)·Z for a learner-built PSD covariance with singular cases on a subspace and the density with √det R, independence and diagonal R, affine maps, and a seeded practice generator. Engine: `gaussvec-engine.js`.
- [Gaussian conditional estimation](site/visualizations/gaussian-conditioning.html) — original interactive scalar illustration. Adjustable correlation, observation, conditional MMSE, and residual plots.
- [Covariance eigenbasis and singular Gaussians](site/visualizations/covariance-eigenbasis.html) — original two-dimensional illustration: eigendecomposition, nonsingular representation R = P·diag(I_r, 0)·Pᵀ, independent coordinates Z = P⁻¹(X − μ), positive-definite versus singular covariance, step-through derivation, worked examples and generated practice. Engine: `covariance-engine.js`; shared seeded generator: `prng.js`.
- [Random sequences: sample paths and finite-dimensional laws](site/visualizations/process-models.html) — original interactive illustration: a process as a function of (ω, t), finite-dimensional distributions and their consistency, the random walk X = AZ with covariance AAᵀ, and events about infinitely many coordinates by sequential continuity.
- [Real sequences, lim sup, lim inf and Cauchy criteria](site/visualizations/real-sequences-cauchy.html) — original interactive illustration: ε and N, monotone sequences, lim sup and lim inf as limits of envelopes and for sets through indicators, the Cauchy criterion for real sequences, the quadratic-mean Cauchy criterion for a weighted random sum, and Cauchy-type criteria for each mode.
- [Modes of convergence: the map and its counterexamples](site/visualizations/convergence-modes.html) — original interactive illustration: the implication map between almost-sure, ν-th mean, in-probability and in-distribution convergence with proof ideas, a tunable spike, a Borel–Cantelli playground with an independent/nested toggle, a reflection that keeps the law, the continuity-point condition and a seeded practice generator.
- [Jensen's inequality: the chord, the tangent and the gap](site/visualizations/jensen-inequality.html) — original interactive illustration: the chord definition of convexity (including functions that are +∞ outside an interval), the supporting-line proof with the gap E g(X) − g(EX), equality for affine g or constant X, the concave flip, the role of E|X| < ∞, and three consequences checked live.
- [Laws of large numbers and the central limit theorem](site/visualizations/limit-theorems.html) — original interactive illustration: running sample-mean paths in an ε-band against Chebyshev's bound, the weak law (finite variance and E|X| < ∞) and the strong law path by path, the standardized sum's empirical CDF against Φ with a Kolmogorov distance and exact values, and the Cauchy and infinite-variance cases where the hypotheses fail.
- [Martingales: fair games and the conditional mean of the next value](site/visualizations/martingales.html) — original interactive illustration: filtrations, adapted and integrable processes, the martingale, submartingale and supermartingale conditions, a constant mean by the tower property, a random walk with steps −1, 0 and 2 and the conditional mean of its next value, drift, the compensated square, and a product of mean-1 factors.
- [Power spectral density of wide-sense stationary processes](site/visualizations/power-spectral-density.html) — original interactive illustration: the properties of a WSS autocorrelation, the PSD as its Fourier transform (f in Hz), the Wiener–Khinchin theorem and its hypotheses, units, white and bandlimited white noise, five autocorrelation families with power checked against the area under S_X, an AR(1) spectrum against a seeded averaged periodogram, and band power as an area.
- [Filtering random processes: LTI systems driven by WSS inputs, and spectral estimation](site/visualizations/filtering-processes.html) — original interactive illustration: the output mean, cross-correlation, autocorrelation and spectrum of a stable LTI filter driven by a WSS process, derived in full; nonnegativity of S_X by a narrow band-pass filter; white noise through RC, band-pass and moving-average filters with noise-equivalent bandwidth; an AR(1) as filtered white noise with a seeded simulation; and the periodogram's bias and variance with Bartlett averaging.
- [Markov chains: transitions, n-step laws and long-run behaviour](site/visualizations/markov-chains.html) — original interactive illustration: the Markov property and the row-stochastic transition matrix, Chapman–Kolmogorov and n-step laws π₀Pⁿ, communicating classes, periods and recurrence, stationary laws with a periodic and a reducible counterexample to convergence, and occupation fractions along a seeded path.

## Mathematical tests

Run `npm test` with Node 20+. The test workflow runs on pull requests and pushes to `main`.

## Weekly link check

The Monday 09:00 UTC scheduled workflow (or manual dispatch after merge) checks
outside links with a polite standard-library client and maintains one
`link-check` issue for broken links. It never runs on PRs or pushes and never
blocks deployment. Unverified and redirected URLs are reported separately.
Run `python3 scripts/check_external_links.py --report report.md --json result.json`
for a network report, or add `--offline-fixtures test/fixtures/link_check` for a
fully offline dry run. Normal runs exit zero; `--strict` fails on broken links.
The header-only `scripts/link_check_ignore.txt` accepts explicit URL prefixes.
