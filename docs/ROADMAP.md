# ENEE 620 roadmap, acceptance criteria and recovery

Persistent planning record for this repository. GitHub issues remain the authoritative backlog
(standard: AI-DEVELOPMENT.md, portal revision `99e3aeb`); this file summarizes direction and the
course-specific rules a lesson must meet. Update it in the same PR that changes the plan.

This file holds durable direction and requirements only. Transient status (open PRs, CI,
deployment and live-verification state, review queues) belongs in GitHub issues, PRs and the
checkpoint comments on #23, not here.

Last reviewed: 2026-12-03.

## 1. Lesson inventory

Lessons published from `site/` (https://rhhanson-umd.github.io/ENEE-620/); check `main` and the
latest #23 checkpoint for their current state:

| Topic area | Lesson | Engine |
| --- | --- | --- |
| Limits and convergence | Modes of convergence | `convergence-engine.js` |
| Random vectors, conditioning and estimation | Conditional Gaussian estimation | `gaussian-engine.js` |
| Random vectors, conditioning and estimation | Covariance eigenbasis and singular Gaussians | `covariance-engine.js` |
| Random vectors, conditioning and estimation | Uncorrelated versus independent | `dependence-engine.js` |
| Random variables and expectation | Change of variables and Jacobians | `transform-engine.js` |

Suspected source discrepancies are kept in the owner’s private notes and never published; lessons state the correct result without commenting on the source.

## 2. Roadmap (in priority order)

Each item needs its own issue, acceptance criteria and PR, within the limit of three substantial
unmerged PRs. Instructor coverage must be confirmed from the exact source before it is cited.

1. **P2, orthogonality principle and MMSE projection.** Gaussian contour /
   projection explorer: E[X | Y] as an orthogonal projection, residual ⟂ observations, linear
   versus nonlinear estimators. Reuse `gaussian-engine.js`.
2. **P2, conditional distributions and identities.** Discrete and continuous
   conditioning, conditioning on events of probability zero (as limits), conditional
   independence counterexamples.
3. **P2, characteristic functions.** Linear transforms, sums of independent
   variables, moment extraction, uniqueness, and a dependence counterexample with a factoring
   characteristic function only on a subset.
4. **P2, moments and bounds.** Markov, Chebyshev, Cauchy–Schwarz and
   correlation limits, with tightness cases.
5. **P1, consolidation (after review).** Three engines carry their own A&S 7.1.26 erf
   (`covariance-engine.js`, `dependence-engine.js`, `transform-engine.js`) and four lessons
   carry their own stylesheet. Tracked in #40. Consolidate stylesheets only for a demonstrated
   maintenance benefit. Anything that belongs in `learning-core` goes through an issue for
   infrastructure review, not a direct change.
6. **P1, infrastructure:** browser smoke and accessibility tests (#10), searchable lesson and
   concept navigation (#12), original practice (#11), source-verified index (#8).
7. **Future (coverage unverified):** random processes, stationarity, PSD and filtering. These
   appear on the course page as “Coming” subtopics until their lessons are built.

## 3. Mathematical acceptance criteria for ENEE 620 lessons

These add to MATHEMATICAL-VALIDATION.md. A lesson is not implementation-complete until each
applicable item holds and has a test.

**Probability models**
- State the probability space or the law of every random variable, its support and its parameter domain; reject invalid parameters with a `RangeError`.
- Conserve probability: density integral plus point masses equals 1, with the tolerance justified by the quadrature or truncation bound. Report any truncated window and its omitted mass, as `transform-engine.js` does with `omittedProbability`.
- CDF convention: new lessons write F(x) = P(X < x), the course convention, which makes F left-continuous. Where an atom makes this differ from P(X ≤ x), add a short note giving both values. Lessons published before this change use the right-continuous P(X ≤ x) and keep it. Under either convention, state the convention on the page and test both one-sided values at every atom.

**Exact expressions, closed forms and numerical evaluation**

Keep three things apart, in text, labels and tests:
- An *exact mathematical expression* defines the quantity without approximation, in any form: an integral, a series, a limit, or a special function such as P(a < X ≤ b) = Φ(b) − Φ(a). It may be called "exact".
- A *closed-form expression* is an exact expression built from finitely many elementary operations and named functions. Whether a form counts as closed depends on which functions are admitted: Φ and erf are standard special functions but not elementary. Say which you mean when it matters.
- A *numerical evaluation* is a floating-point value computed from an exact expression. It carries error from rounding, and also from any approximation used: an approximate special function (A&S 7.1.26, |erf error| ≤ 1.5×10⁻⁷), quadrature, series truncation, a truncated integration window or iteration such as bisection.

Rules:
- A displayed number is a numerical evaluation even when its formula is exact or closed-form. Do not call it "exact" unless it is computed exactly (integer or rational arithmetic, or a closed form whose only error is floating-point rounding). Otherwise state the approximation and its error bound on the page.
- Tests compare a numerical evaluation against an independent evaluation, with a tolerance derived from both error bounds.
- Decision thresholds (dependence, singularity, rank) must exceed the numerical error they guard against, with the bound written next to the constant. Example: `GAP_TOL = 1e-6` against a 9×10⁻⁷ gap error in `dependence-engine.js`. Rank and singularity tolerances must scale with the matrix (for example, relative to its largest eigenvalue).
- Distinguish mathematical rank or singularity from numerical rank. A small positive computed eigenvalue is not reported as zero without saying that a tolerance was applied.

**Dependence and Gaussian structure**
- Independence must be shown by factorization, and dependence by an explicit witness.
- Zero covariance does not imply independence in general. Joint Gaussianity is a *sufficient* condition for it to do so, not the only one: for example, two random variables that each take only two values are independent when they are uncorrelated. Gaussian marginals alone are not sufficient. A page that relies on the implication must state the condition it uses.
- Covariance matrices must be symmetric positive semidefinite. Whitening, inverses and densities apply only on the range of a singular covariance; say what replaces them otherwise.
- Do not claim that a sample covariance is never singular: it is singular whenever n ≤ d, and in degenerate data.

**Simulation**
- Seed every simulation and keep it reproducible.
- Distinguish true values, expectations, single realizations and sample estimates in labels.
- Any acceptance threshold on simulated data must be statistically justified (for example, a KS distance against the n^(−1/2) scale), never tuned to pass.

**Independent validation**
- Test engines against analytical cases, hand-computed examples, brute force or Monte Carlo, and at least one counterexample or degenerate case. A test must not repeat the implementation's own algorithm.

**Course sources**
- Pages carry no dates and no lecture or lesson numbers; cite the textbook section where a page already names one, plus an open source. Suspected source discrepancies are kept in the owner’s private notes and never published; lessons state the correct result without commenting on the source.

## 4. Checkpoint and recovery

**Where checkpoints live.** Post a publication-safe checkpoint comment on #23 after each substantial step, before switching repositories, and before stopping. Each checkpoint records:
- timestamp;
- branch, issue, PR and latest commit;
- acceptance criteria met and outstanding;
- tests actually run, with counts;
- CI and deployment state;
- blockers;
- the next concrete action.

**To resume after an interruption:**
1. `git status` and `git fetch`. Never discard uncommitted work you did not create; ask first.
2. Read CLAUDE.md, AGENTS.md, this file, and the latest checkpoint on #23.
3. `gh pr list` and `gh issue list`. Check each open PR's head, CI and mergeability.
4. Check out the branch named in the checkpoint, merge `origin/main` if it is behind, and run `npm test`.
5. Continue from the checkpoint's next action. Never treat a historical checkpoint as proof of the current state; GitHub and `main` are canonical.

**States to report separately:** implemented, locally validated, PR open, remote checks passed, merged, deployed, live verified.

**Restrictions while recovering:**
- Merging requires the owner's review or explicit, PR-specific integration authority.
- Never force-push a published branch or rewrite `main`.
- Never weaken the publication gate or Gitleaks to clear a failure.
