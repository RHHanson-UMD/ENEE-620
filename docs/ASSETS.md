# Published image assets: provenance and review

Every image published from `site/` has an entry here. These rules follow the Learning Lab figure provenance standard (`docs/standards/FIGURE-PROVENANCE.md` in the portal repository) and the cover-art rule in `AGENTS.md`: provenance, publication rights and the accuracy of any displayed mathematics must be reviewed before an image is published.

Interactive figures computed by this site's own code are covered by the lesson tests and do not need an entry here. Every published figure, this cover included, also has a machine-checked provenance record in `content/figures.json`.

## `site/assets/enee-620-cover.png`

| Field | Record |
| --- | --- |
| Used on | `site/index.html` (course cover, with descriptive alt text) |
| Basis | Owner-created artwork. The site owner made it with ChatGPT image generation, and the image was added on 2026-11-20. It is not derived from course materials, textbook figures or other third-party images. |
| Rights | The owner confirmed on 2026-12-05 that they created it and may publish it. OpenAI's terms assign rights in generated output to the user. |
| Displayed mathematics | Reviewed 2026-12-05. See below. |

Mathematics shown on the cover, reviewed on 2026-12-05:
- **R_xx(τ) = E[x(t)x(t+τ)]**: the autocorrelation of a real wide-sense-stationary process. A complex-valued process would need a conjugate on one factor. Correct as a cover-level statement.
- **S_xx(ω) = F{R_xx(τ)}**: the power spectral density as the Fourier transform of the autocorrelation (Wiener–Khinchin, WSS processes). Correct.
- **x(t) = μ(t) + w(t)**: a mean-plus-noise signal model. Correct.
- **p(x) = (1/√(2πσ²)) exp(−(x−μ)²/(2σ²))**: the Gaussian density. Correct.
- **Block diagram**: s(t) passes through a random channel to give r(t). Additive noise n(t) is then added, and a receiver/estimator/controller outputs ŝ(t). The labelling puts r(t) before the noise is added; that is a notational choice, and no lesson relies on it.
- The waveforms, surface and spectrum sketch are decorative, not plotted data. The spectrum sketch is drawn nonnegative, as a power spectrum must be.

No changes are needed.
