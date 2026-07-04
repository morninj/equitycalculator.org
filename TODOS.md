# TODOS — equitycalculator.org

Deferred work captured during planning. See the CEO plan at
`~/.gstack/projects/morninj-equitycalculator-org/ceo-plans/2026-06-29-equity-calculator.md`
and the design doc for full context.

## Deferred (post-v1)

- [ ] **E6 — One-click share** (P2, human ~half day / CC ~15 min)
  - What: "Copy link" and "Email to candidate" (prefilled `mailto:`) buttons.
  - Why: HR's core action is sharing; reduce friction once the core tool is proven.
  - Depends on: short-link backend shipped.

- [ ] **Embeddable widget for ATS / offer-letter tools** (P3, human ~weeks / CC ~days)
  - What: an embeddable version of the calculator other tools drop into an offer flow.
  - Why: the 12-month "honest-number standard" vision; turns the tool into infrastructure.
  - Depends on: calc isolated as a standalone module (already the v1 plan).

- [ ] **E3 — Per-field "where do I find this?" helper text** (P3, human ~1 day / CC ~30 min)
  - What: one-line guidance per cap-table input (e.g. "preferred PPS → last term sheet / 409A").
  - Why: lowers the bar for HR to fill it in. Skipped for v1; revisit only if adoption proves hard.

## Open questions to resolve at eng/design review

- [ ] **O5 — Record consent or client-side only?** v1 default is client-side click-through
  with nothing stored (preserves no-PII). Recorded consent (timestamp/IP) gives defensible
  legal proof but stores PII. Flip only if defensible consent is required.
- [ ] **Liquidation-preference depth** — v1 ships single 1× non-participating; full
  per-round/participating waterfall is a fast-follow.
- [ ] **Optional salary input** — only if the "total comp" framing is wanted later (kept
  deferred to avoid turning the equity calc into a comp calc).
