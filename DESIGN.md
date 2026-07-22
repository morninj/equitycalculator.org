# Design System

A minimal, utilitarian one-page tool. It should feel like a calculator or a
terminal utility, not a marketing site or SaaS product. Restraint over polish.

## Principles

- **Utilitarian first.** Every pixel serves the calculation. No hero sections,
  no illustrations, no marketing copy.
- **Terminal-adjacent, not a costume.** Monospace type and a `$` prompt in the
  title give it a tool feel. We stop there — light background, readable, no
  fake CRT scanlines or neon.
- **Numbers align.** Tabular numerals everywhere numbers appear (inputs and the
  schedule table) so columns read cleanly.

## Tokens (see `app/globals.css`)

- **Type:** system monospace stack (`--mono`), 14px base, 1.55 line-height.
- **Surface:** light paper `--bg #f4f4f1`, white `--panel` for inputs/table.
- **Ink:** `--ink #1c1c1a` text, `--muted #6d6d68` for labels/secondary.
- **Lines:** `--line` hairlines, `--line-strong` for emphasis borders.
- **Accent:** a single restrained green `--accent #2f7d4f` (prompt, focus ring).
  Used sparingly — focus states and the title prompt only.
- **Radius:** 3px. Tight, not rounded-friendly.

## Components

- **Header:** `equity-calc` title prefixed with a green `$` prompt, one muted
  tagline, a solid rule beneath.
- **Section headers (`h2`):** small, uppercase, letter-spaced, muted, dashed
  underline. They label groups (Options / Grant / Vesting schedule).
- **Inputs/selects:** monospace, hairline border, green focus ring. Small
  numeric fields (cliff, duration, cadence, percent) are compact, not full-width.
- **Vesting table:** bordered panel, monospace, right-aligned tabular numbers.
  The row-label column is sticky so it stays visible when the schedule scrolls
  wide. All borders — the outer frame and every internal divider — use the light
  `--line` hairline, matching the chart boxes; grouping reads from bold labels
  and tinted section bands rather than heavier rules.

Do not add color beyond the token set, and do not introduce a second typeface,
without explicit approval.
