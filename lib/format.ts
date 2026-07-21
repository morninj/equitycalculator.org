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

export function formatValue(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
