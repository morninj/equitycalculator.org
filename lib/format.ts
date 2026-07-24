export function formatShares(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

// Strip everything but digits — the raw value we store and do math on.
export function stripDigits(s: string): string {
  return s.replace(/\D/g, "");
}

// Group a raw digit string with commas for display (empty stays empty).
export function groupDigits(raw: string): string {
  const digits = stripDigits(raw);
  return digits === "" ? "" : Number(digits).toLocaleString("en-US");
}

// All computed currency values display rounded to the nearest dollar — cents are
// noise for equity figures. (Price-per-share inputs keep their own precision.)
export function formatValue(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

// Ownership percentages: up to four decimals so tiny stakes stay meaningful
// (e.g. "0.0417%") without trailing noise on round numbers ("2%").
/** A vested fraction as a percent rounded to one decimal (e.g. "54.2%"). */
export function formatPct1(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

/** A vested fraction as a percent rounded to two decimals (e.g. "54.17%"). */
export function formatPct2(fraction: number): string {
  return `${(fraction * 100).toFixed(2)}%`;
}

export function formatPercent(n: number): string {
  return n.toLocaleString("en-US", {
    style: "percent",
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

// Compact currency for tight spots like chart axis labels: "$250K", "$1.2M".
export function formatCompact(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });
}
