// Hypothetical equity value across share-price multipliers. As the company's
// share price grows by a multiplier, each grant is worth its shares times the
// gain per share (scaled price minus strike). Underwater grants are worth zero,
// since you would not exercise an option priced above the share value.

import type { CombinedSchedule } from "./schedule";
import type { ValueMethod } from "./grants";

// "Current value" is 1x; the rest are upside scenarios.
export const HYPOTHETICAL_MULTIPLIERS = [1, 1.5, 2, 5, 10, 20] as const;

// Per-share dollar gain at a given price. Net of strike by default; the full
// price (strike ignored) under the "preferred-only" method. Floored at zero so
// underwater grants never contribute negative value.
function gainPerShare(
  price: number,
  strikePrice: number,
  valueMethod?: ValueMethod
): number {
  const gain =
    valueMethod === "preferred-only" ? price : price - strikePrice;
  return gain > 0 ? gain : 0;
}

export type HypotheticalGrantInput = {
  totalShares: number;
  strikePrice: number;
};

export type HypotheticalPoint = { multiplier: number; value: number };

export function hypotheticalEquityValues(
  grants: HypotheticalGrantInput[],
  preferredPricePerShare: number,
  multipliers: readonly number[] = HYPOTHETICAL_MULTIPLIERS,
  valueMethod?: ValueMethod
): HypotheticalPoint[] {
  return multipliers.map((multiplier) => {
    const price = preferredPricePerShare * multiplier;
    const value = grants.reduce(
      (sum, g) => sum + g.totalShares * gainPerShare(price, g.strikePrice, valueMethod),
      0
    );
    return { multiplier, value };
  });
}

export type HypotheticalYearRow = { year: number; values: number[] };
export type HypotheticalMatrix = {
  multipliers: number[];
  years: HypotheticalYearRow[];
  // Equity value across the full schedule (all years) at each multiplier —
  // the bottom "Total" row, indexed to `multipliers`.
  totals: number[];
};

/**
 * Vested equity value per calendar year at each share-price multiplier. Each
 * cell is the value of shares that vested that year, re-priced against every
 * grant's own strike: sum over grants of rawSharesVestedThisYear x
 * max(multiplier x preferred price - strike, 0). Years are contiguous, matching
 * annualEquityByYear. Reads raw per-grant vested shares off the schedule, so the
 * strike (which does not scale with the multiplier) is applied per grant.
 */
export function hypotheticalMatrixByYear(
  schedule: CombinedSchedule,
  strikeById: Record<string, number>,
  preferredPricePerShare: number,
  multipliers: readonly number[] = HYPOTHETICAL_MULTIPLIERS,
  valueMethod?: ValueMethod
): HypotheticalMatrix {
  const mults = [...multipliers];
  if (schedule.columns.length === 0) {
    return { multipliers: mults, years: [], totals: mults.map(() => 0) };
  }

  // year -> (grantId -> raw shares vested that year)
  const sharesByYear = new Map<number, Map<string, number>>();
  schedule.columns.forEach((col, i) => {
    const year = Math.floor(col.absMonth / 12);
    let perGrant = sharesByYear.get(year);
    if (!perGrant) {
      perGrant = new Map();
      sharesByYear.set(year, perGrant);
    }
    schedule.grants.forEach((g) => {
      const raw = g.monthlyRawShares[i] ?? 0;
      if (raw !== 0) perGrant.set(g.id, (perGrant.get(g.id) ?? 0) + raw);
    });
  });

  const keys = [...sharesByYear.keys()];
  const min = Math.min(...keys);
  const max = Math.max(...keys);

  const totals = mults.map(() => 0);
  const years: HypotheticalYearRow[] = [];
  for (let y = min; y <= max; y++) {
    const perGrant = sharesByYear.get(y);
    const values = mults.map((m, mi) => {
      const price = preferredPricePerShare * m;
      let value = 0;
      perGrant?.forEach((shares, id) => {
        value += shares * gainPerShare(price, strikeById[id] ?? 0, valueMethod);
      });
      totals[mi] += value;
      return value;
    });
    years.push({ year: y, values });
  }

  return { multipliers: mults, years, totals };
}
