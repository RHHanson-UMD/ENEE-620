# ENEE 620 roadmap, acceptance criteria and recovery

Persistent planning record for this repository. GitHub issues remain the authoritative backlog
(standard: AI-DEVELOPMENT.md, portal revision `49cff11`); this file summarizes direction and the
course-specific rules a lesson must meet. Update it in the same PR that changes the plan.

Last reviewed: 2026-12-02.

## 1. Current state

Live lessons on https://rhhanson-umd.github.io/ENEE-620/ (all merged to `main` and verified live):

| Lectures | Lesson | Engine |
| --- | --- | --- |
| 19–20 | Conditional Gaussian estimation | `gaussian-engine.js` |
| 19–20 | Covariance eigenbasis and singular Gaussians | `covariance-engine.js` |
| 13–14 | Uncorrelated versus independent | `dependence-engine.js` |
| 9–10 | Change of variables and Jacobians | `transform-engine.js` |

Open follow-up: PR #38 qualifies numerical rank, erf accuracy and singular-covariance wording
in the covariance lesson (awaiting owner review). Instructor discrepancies: register #37
(none confirmed by course staff).

## 2. Roadmap (in priority order)

Each item needs its own issue, acceptance criteria and PR, within the limit of three substantial
unmerged PRs. Instructor coverage must be confirmed from the exact source before it is cited.

1. **P2, Lectures 17–18: orthogonality principle and MMSE projection.** Gaussian contour /
   projection explorer: E[X | Y] as an orthogonal projection, residual ⟂ observations, linear
   versus nonlinear estimators. Reuse `gaussian-engine.js`.
2. **P2, Lectures 15–16: conditional distributions and identities.** Discrete and continuous
   conditioning, conditioning on events of probability zero (as limits), conditional
   independence counterexamples.
3. **P2, Lectures 13–14: characteristic functions.** Linear transforms, sums of independent
   variables, moment extraction, uniqueness, and a dependence counterexample with a factoring
   characteristic function only on a subset.
4. **P2, Lectures 9–12: moments and bounds.** Markov, Chebyshev, Cauchy–Schwarz and
   correlation limits, with tightness cases.
5. **P1, consolidation (after review).** Three engines carry their own A&S 7.1.26 erf
   (`covariance-engine.js`, `dependence-engine.js`, `transform-engine.js`) and four lessons
   carry their own stylesheet. Propose a shared module through an issue first; anything that
   belongs in `learning-core` goes through an issue in that repository, not a direct change.
6. **P1, infrastructure:** browser smoke and accessibility tests (#10), searchable lesson and
   concept navigation (#12), original practice (#11), source-verified index (#8).
7. **Future (coverage unverified):** random processes, stationarity, PSD and filtering. These
   stay under "Future roadmap" on the course page until a dated lecture source is verified.

## 3. Mathematical acceptance criteria for ENEE 620 lessons

These add to MATHEMATICAL-VALIDATION.md. A lesson is not implementation-complete until each
applicable item holds and has a test.

**Probability models**
- State the probability space or the law of every random variable, its support and its parameter domain; reject invalid parameters with a `RangeError`.
- Conserve probability: density integral plus point masses equals 1, with the tolerance justified by the quadrature or truncation bound. Report any truncated window and its omitted mass, as `transform-engine.js` does with `omittedProbability`.
- Treat CDFs as right-continuous and evaluate F(y−) separately at atoms.

**Exact versus numerical**
- Call a value "exact" only when it is computed in closed form. If it uses a numerical normal CDF (A&S 7.1.26, |erf error| ≤ 1.5×10⁻⁷), quadrature, truncation or bisection, say so on the page.
- Decision thresholds (dependence, singularity, rank) must exceed the numerical error they guard against, with the bound written next to the constant. Examples: `GAP_TOL = 1e-6` against a 9×10⁻⁷ gap error; the scale-aware rank tolerance proposed for `covariance-engine.js` in PR #38.
- Distinguish mathematical rank or singularity from numerical rank. A small positive computed eigenvalue is not reported as zero without saying that a tolerance was applied.

**Dependence and Gaussian structure**
- Independence must be shown by factorization, and dependence by an explicit witness. Zero covariance never implies independence, except for jointly Gaussian vectors, and the page must say so.
- Covariance matrices must be symmetric positive semidefinite. Whitening, inverses and densities apply only on the range of a singular covariance; say what replaces them otherwise.
- Do not claim that a sample covariance is never singular: it is singular whenever n ≤ d, and in degenerate data.

**Simulation**
- Seed every simulation and keep it reproducible.
- Distinguish true values, expectations, single realizations and sample estimates in labels.
- Any acceptance threshold on simulated data must be statistically justified (for example, a KS distance against the n^(−1/2) scale), never tuned to pass.

**Independent validation**
- Test engines against analytical cases, hand-computed examples, brute force or Monte Carlo, and at least one counterexample or degenerate case. A test must not repeat the implementation's own algorithm.

**Course sources**
- Cite instructor coverage by neutral lecture and page identifiers. Record suspected source errors in the register (#37) as unconfirmed; never as corrections.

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
