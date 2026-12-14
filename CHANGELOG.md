# Changelog

## [0.10.3]

- The grants panel footer's **"Amount vested"** figure now shows the vested share count alongside the percentage — e.g. **"368,017 (20.8%)"**.
- "Amount vested" is now day-accurate: a tranche due later this month no longer counts as vested until its day arrives, so the footer agrees with each grant's own vested figure and the report. (The vesting chart's "All grants" row still resolves to the month, so the two can differ by a tranche for part of a month.)
- "Amount vested" is now measured against the **total share count for all grants** shown beside it, so a grant without a start date yet no longer makes the rest read as 100% vested.

## [0.10.2]

- The intro panel reorders and rewrites its last line. It now reads "This tool helps you model stock option grants. You can **import** grant data from platforms like Carta. All data stays in your browser; nothing is transmitted. It's **open source**." — with "open source" linking to the project's GitHub repository.

## [0.10.1]

- The help text under **"Value calculation method"** now reads "the cost of exercising the option" instead of "the cost of exercise the option".

## [0.10.0]

- New Tools action, **"Import data"**. It opens a dialog with a prompt you copy into ChatGPT, Claude, or any other assistant along with your equity export — a Carta stakeholder ownership report (Stakeholder detail page > Download > Export stakeholder ownership report), a Pulley or Shareworks export, or a grant notice PDF. Paste the JSON it gives you back into the dialog, or load a `.json` file exported from here, and the whole calculator fills in. Pasting the assistant's entire reply works; the JSON is picked out of the code fence.
- The import prompt never invents figures. Anything your export doesn't contain is left out rather than filled with a plausible-looking default, and the assistant lists what it omitted.
- Settings an import couldn't supply — preferred price per share, fully diluted share count — are highlighted in yellow and labelled **"(please verify)"** until you enter the real number, so a placeholder never quietly drives every valuation on the page. The company post-money valuation isn't flagged: it's calculated from the other two.
- An import can supply a **company valuation** instead of a preferred price per share. The three figures are linked (valuation = price × fully diluted shares), so any two determine the third.
- New Tools action, **"Share a link"**, and your data no longer rides in the address bar as you type. The URL stays clean until you ask for a link; the dialog shows the full link, a copy button, and the same confidentiality notice the PDF report carries. Opening someone's shared link still restores it, and the link is dropped from your address bar on your first edit so you can't accidentally re-share their figures instead of yours.
- A short **intro panel** at the top of the page says what the tool does, that nothing is transmitted, and offers a direct link into the import dialog.
- The grants panel footer has a fourth figure, **"Amount vested"** — the percentage of all grants vested as of today, matching the "All grants" row of the vesting chart.
- Report: the grants table has a **"Vested"** column showing each grant's vested percentage to two decimals.
- **Grantee name** moved out of Settings and into the "Stock option grants" panel header, beside "+ Add grant" — it labels the whole set of grants, not the company-wide terms.
- The export buttons read **"Export data as JSON/Excel"** (was "Export all data as"), and the value calculation method reads **"Preferred PPS minus strike price"** (was "−"), on the page and in the Excel export.
- The confidentiality notice on the report and the share link now ends "Do not share it without company permission."
- Spacing and alignment polish: collapsed panel headings, the intro and import-confirmation boxes, the "Remember settings" row, and the vesting cadence input and dropdown are all optically centred rather than mathematically centred.

## [0.9.1]

- Report: the grants table's Duration column spells out the unit — **"4 years"** instead of "4y" (and "1 year" for a single year). The column header is wider than the value, so nothing reflows.
- Report: the Summary row **"Total value (current)"** is now **"Total grant value (current)"**, matching the "Total grant shares" row above it and making clear the figure covers your grants, not the company.

## [0.9.0]

- New Tools option, **"Remember settings in this browser"** (off by default). Tick it and your preferred price per share, fully diluted share count, company post-money valuation, and value calculation method are saved to this browser's local storage and restored on your next visit. Later edits save as you make them; unticking the box erases what's stored. Nothing leaves your device, and opening someone else's shared link never overwrites what you saved.
- The future-valuation section is now titled **"Potential equity value at future company valuations"**, on the page and in the PDF report.
- Report: the confidentiality banner reads "This report contains highly sensitive and confidential information. Do not share it without permission from the company." on a single line.
- Report: a blank grantee name now prints a light gray **"Not provided"** instead of an empty cell.
- Report: the grants table's "Cadence" column is now **"Vesting"** and reads in plain language — "Monthly", "Quarterly", "Yearly", or "Every 3 months". The Excel export uses the same wording (it previously read "1 months").

## [0.8.0]

- The PDF report now carries a **"Highly confidential"** banner at the top of every page, with a short notice: "This report contains sensitive and confidential information. Do not share it without permission."
- Every page of the report is numbered (**"x of y"**) at the bottom.
- The report header now reads **"Generated by equitycalculator.org on [date]"**, with equitycalculator.org as a link.
- The Summary drops the "Value calculation method" row in favor of a plain-language note under the table ("Share value is calculated as the preferred share price minus the strike price." or "…based on the preferred share price."), matching your Settings choice.
- Summary totals are reordered to read grant shares → total fully diluted % → total value (current) → company post-money valuation.
- Grants table: the "Start / date" column is now "Vesting start"; the cliff reads "25% at 12mo" (or "None" when a grant has no cliff); the cadence is singular when it's 1 (e.g. "1 month" instead of "1 months").
- The disclaimer now notes that figures rely on user-inputted data, which may be inaccurate.
- Table polish: consistent hairline border weight across every cell (no more doubled first-column edge), vertically-centered cell text, and a bit more breathing room above the report title.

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
