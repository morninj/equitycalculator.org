# Design System — equitycalculator.org

## Product Context
- **What this is:** A one-page web tool that values startup stock-option grants across exit scenarios. The company pre-fills the cap-table facts and shares a link; the recipient sees their number with no data hunting.
- **Who it's for:** Startup employees and candidates (the link recipients), shared by an ops/HR team.
- **Space/industry:** Equity/comp tools. Peers: Carta, Pulley, Secfi, Terms.Law, Front. Trustworthy-fintech visual neighbors: Stripe, Mercury, Ramp.
- **Project type:** Single-page web app (APP UI, not a marketing page).
- **Memorable thing:** the tool that tells you the truth about your equity — calm, credible, no hype.

## Aesthetic Direction
- **Direction:** Stripe-dashboard restrained (industrial-utilitarian).
- **Decoration level:** minimal — type, whitespace, and one accent do the work.
- **Mood:** Calm, credible, quiet confidence. Trust through restraint, never sales sizzle.
- **Reference:** the Stripe dashboard (light canvas, white hairline-border cards, big bold tabular numbers, single accent).

## Typography
- **Family:** **Geist** (one family for display, body, UI), self-hosted via `next/font` (the `geist` package). Heavy weight (600-700) for headings — the Stripe move. (Closest max-fidelity alternative if ever wanted: Inter, by request only.)
- **Data/Tables/Numbers:** Geist with **tabular figures** (`font-variant-numeric: tabular-nums`) on every number so digits align. Non-negotiable for a calculator.
- **Code:** n/a (no code surfaces).
- **Loading:** `next/font` self-host (no external CDN request).
- **Scale (px):** xs 12 · sm 14 · base 16 (body minimum) · md 18 · lg 20 · xl 24 · 2xl 32 · 3xl 40. The value figures render at 2xl–3xl, weight 600, tabular.

## Color
- **Approach:** restrained — one accent + neutrals; color is rare and meaningful.
- **Accent (`--accent`):** `#3B5BDB` — confident true blue. Used ONLY for the primary action, the chart line, and active/focus states. Flat, never a gradient. (Stripe-literal option: `#635BFF`, by request.)
- **Positive (`--positive`):** `#1E874B` — "in the money" value, used sparingly.
- **Neutrals:** canvas `#F6F8FA` · surface `#FFFFFF` · border (hairline) `#E3E8EE` · text `#1A1F36` · text-muted `#697386`.
- **Cliff / underwater (`--cliff`):** text `#B42318` on `#FEF3F2` — the $0 / underwater pill ONLY.
- **Semantic:** success `#1E874B` · warning `#B54708` · error `#B42318` · info = `--accent`.
- **Dark mode:** deferred to v2 (light-only v1, matching the Stripe reference). When added: redesign surfaces, reduce accent saturation ~15%.

## Spacing
- **Base unit:** 8px.
- **Density:** comfortable (generous whitespace — calm).
- **Scale (px):** 2xs 2 · xs 4 · sm 8 · md 16 · lg 24 · xl 32 · 2xl 48 · 3xl 64.

## Layout
- **Approach:** grid-disciplined, single centered column.
- **Max content width:** ~880px (a one-pager, often opened from an email).
- **Grid:** single column on mobile; single centered column on desktop (the calculator is one flow, not a dashboard mosaic).
- **Border radius:** inputs 6px · cards 8px · pills 9999px.
- **Information hierarchy:** (0) disclaimer gate → (1) plain-language line → (2) the result, range-first → (3) the chart → (4) inputs (grant on top, company facts below) → (5) quiet footer.

## Motion
- **Approach:** minimal-functional — only motion that aids comprehension.
- **Easing:** enter ease-out · exit ease-in · move ease-in-out.
- **Duration:** micro 80ms · short 160ms · medium 240ms.
- **Notes:** result recompute is instant (no spinner); a subtle 160ms fade on result update. Loading a shared link shows a skeleton of the result, not a spinner.

## Results presentation (product-specific rule)
Range-first, never a single false-precise hero number. Lead with "≈ $X–$Y across these exits", show big bold tabular numbers per scenario, and render the $0 cliff as a `--cliff` pill. This keeps the Stripe big-number look while staying honest with "may be worth nothing."

## Accessibility (baseline, non-negotiable)
Body ≥16px; contrast ≥4.5:1; touch targets ≥44px; full keyboard nav; ARIA landmarks; visible labels (never placeholder-as-label); and a **text/table equivalent for the chart** (a screen reader can't read an SVG curve — the scenario value table is the accessible source of truth).

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-06-29 | Initial design system created | /design-consultation, formalizing the Stripe-restrained direction locked in /plan-design-review. Single Geist family, true-blue accent, range-first honest results. |
