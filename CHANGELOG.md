# Changelog

## [0.7.0]

- New "Tools" section (just above the Disclaimer) with three ways to export your data:
  - **Export all data as JSON** — the raw inputs (the same shape mirrored into the shareable URL) plus every calculated table: grant totals, annual compensation, the future-value matrix, and the full vesting schedule.
  - **Export all data as Excel** — a real `.xlsx` workbook whose tabs mirror the page (Settings, Grants, Annual compensation, Future value, Vesting schedule). Currency and percentage cells are formatted as such, header rows are bold, and numbers stay numeric. Built with no third-party dependencies, so it opens cleanly without Excel's "file format and extension don't match" warning.
  - **Export report as PDF** — a print-formatted, paginated report sized for US Letter (via the browser's print-to-PDF): a summary block, grants, annual compensation, equity value at future company valuations, and the disclaimer.
- Dilution is now reflected everywhere: the future-value figures in all three exports (JSON, Excel, PDF) apply the same per-column dilution haircut shown in the on-page table, and the PDF report includes a Dilution row. Company valuations are shown undiluted (dilution is a haircut on your stake, not the company's value).
- The PDF report leaves the cliff percentage off when a grant has no cliff (shows "0mo" instead of "0mo / 25%"), and includes a Grantee name field (blank when unset).
- Disclaimer wording: "Their eventual value, if any, depends on factors outside your company's control" is now "…depends on many factors".

## [0.6.0]

- New Settings option, "Value calculation method": choose how each grant's dollar value is computed — "Preferred PPS − strike price" (the default, unchanged behavior) or "Preferred PPS only", which uses the full preferred price and ignores the strike. Applies across the annual, hypothetical, and totals figures. A "?" help icon next to the label explains the two methods.
- Settings now sits directly below Stock option grants (it feeds the calculations below it).
- Grant totals: added "Total value (at current valuation)", and the totals now show even with a single grant. They render as a full-width footer bar flush with the bottom of the grants panel, split into three equal centered columns.
- Vesting schedule: section bands (grant names and the group total) are now neutral gray instead of green, and the group-total band reads "All grants" instead of "Portfolio total".
- Visual polish: all tables use the same light hairline borders as the charts (outer frame and internal dividers), with no doubled edge on the right/bottom; the annual table and its charts bottom-align; page and inter-section spacing is squared up with the viewport margins.

## [0.5.0]

- Vesting Gantt: fixed the "today" line and the vested tranches. Each tranche now spans its full month, and the today marker sits proportionally inside the most recent tranche (day-accurate) instead of every bar snapping flush to a month-centered today line. The most recent tranche is always a visible block.
- Annual compensation charts: click any chart to open an enlarged version in a modal (close with the ×, Escape, or a backdrop click). Hover any data point to see a tooltip with the exact value. Axis labels are larger.
- Chart y-axis scaling is tighter: the axis is sized to the data instead of overshooting (a ~$10M series now tops out at $12M rather than $20M).
- Layout: on wide viewports the annual table and its two charts sit on one row (a 1×3 grid), with the charts matched to the table's height. The future-valuation matrix now spans the full container width.

## [0.4.0]

- Each grant card now shows its current share value and fully diluted % (the grant's shares as a share of the company's fully diluted count), side by side in the grant. Both are editable: type a dollar value or an ownership percentage and the grant's share count updates to match.
- Underwater grants (strike above the preferred price) show a correctly signed negative value.
- Added a totals summary below the grants list, shown when you have more than one grant: total share count and total fully diluted % across every grant.

## [0.3.0]

- Hypothetical equity table: a "Dilution" row under each scenario lets you discount your equity by the ownership you expect to give up to future funding rounds. Defaults to 20% on the upside columns and 0% on Current, editable per column, applied as a flat (non-compounding) haircut.
- Added a custom scenario column to the right of 20×: both its multiplier and its implied company valuation are editable and stay in sync, so you can model any exit price or valuation you like (defaults to 50×).
- The disclaimer modal now closes when you press Enter, not just by clicking the button.
- Cleaned up the top-left corner of the valuation table (the redundant "Year" label is gone) and removed the stray focus outline on the disclaimer button.

## [0.2.0]

- Settings: added a fully diluted share count (default 10,000,000) and an editable "Company post-money valuation" that back-solves the preferred price per share when you type a valuation.
- Shareable URLs stay clean on load: the calculator no longer writes query-string params until you change an input.
- Hypothetical equity value: a year-by-multiplier matrix (Current, 1.5×, 2×, 5×, 10×, 20×) showing the equity that vests each year re-priced at each valuation, plus the implied company valuation per scenario.
- Annual compensation now includes two line charts, annual and cumulative, plotting equity, cash, and total value across years.
- Added a Disclaimer section at the bottom of the page mirroring the language from the load-time modal.
- Grant editor: "percent vested at cliff" reads N/A when there is no cliff, and an empty cliff-months field normalizes to 0 on blur.

## [0.1.0]

- Initial project scaffold.
