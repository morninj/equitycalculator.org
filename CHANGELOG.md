# Changelog

## [0.1.0] — 2026-06-29

The first cut of equitycalculator.org: an honest, pre-tax estimate of what your
startup stock options could be worth across exit scenarios.

- Enter one or more option grants plus your company's cap-table facts, and see your
  grant's value across a range of exit valuations, with dilution and a 1× non-participating
  liquidation preference accounted for.
- Range-first results — never a single false-precise number — with the "$0 cliff" shown
  plainly: the exit valuation below which your options are worth nothing.
- A valuation-vs-value chart, input sanity-checks that warn on inconsistent numbers, and a
  mandatory plain-language disclaimer before use.
- Numbers only: the tool collects no names, emails, or identifying information.

Pre-tax only in v1 (no AMT or income tax). Company-prefilled shareable links are the
documented next milestone.

Built with Next.js (App Router) for Vercel. The valuation engine (`lib/equity-calc.ts`) is
a pure, dependency-free module with full unit-test coverage of the liquidation-preference
math (11 tests: pref floor, the convert-at-high-exit branch, branch continuity, the two
distinct cliff thresholds, and the never-negative $0 floors).
