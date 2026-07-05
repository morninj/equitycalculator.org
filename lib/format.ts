// Number formatting helpers. All figures render with tabular figures (see CSS).

const usd0 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const num0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Money rounded to whole dollars: $40,000 */
export const money = (n: number): string => usd0.format(n);

/** Money with cents: $1.20 */
export const moneyCents = (n: number): string => usd2.format(n);

/** Plain integer with thousands separators: 10,000 */
export const count = (n: number): string => num0.format(Math.round(n));

/** Compact money for axis labels / large valuations: $1.2M, $500M, $1.5B */
export function moneyCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${trim(n / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `$${trim(n / 1_000_000)}M`;
  if (abs >= 1_000) return `$${trim(n / 1_000)}K`;
  return usd0.format(n);
}

function trim(n: number): string {
  // up to 1 decimal, no trailing .0
  return (Math.round(n * 10) / 10).toString();
}
