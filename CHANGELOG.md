# Changelog

## [0.2.0]

- Settings: added a fully diluted share count (default 10,000,000) and an editable "Company post-money valuation" that back-solves the preferred price per share when you type a valuation.
- Shareable URLs stay clean on load: the calculator no longer writes query-string params until you change an input.
- Hypothetical equity value: a year-by-multiplier matrix (Current, 1.5×, 2×, 5×, 10×, 20×) showing the equity that vests each year re-priced at each valuation, plus the implied company valuation per scenario.
- Annual compensation now includes two line charts, annual and cumulative, plotting equity, cash, and total value across years.
- Added a Disclaimer section at the bottom of the page mirroring the language from the load-time modal.
- Grant editor: "percent vested at cliff" reads N/A when there is no cliff, and an empty cliff-months field normalizes to 0 on blur.

## [0.1.0]

- Initial project scaffold.
