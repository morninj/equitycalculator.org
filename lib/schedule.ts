// Combine multiple grants onto one shared month-by-month timeline.
// Each grant aligns to an absolute-month axis so grants with different start
// dates and durations sit in the same table.

import {
  absoluteMonth,
  dayOfMonth,
  labelForAbsoluteMonth,
  vestedSharesAtMonth,
  vestedSharesRawAtMonth,
} from "./vesting";
import type { ValueMethod } from "./grants";

export type CombinedGrantInput = {
  id: string;
  name: string;
  grantType: "time-based" | "milestone";
  totalShares: number;
  strikePrice: number;
  // time-based
  startDate: string;
  cliffMonths: number;
  cliffPercent: number;
  durationMonths: number;
  cadenceMonths: number;
  // milestone
  vestingDate: string;
};

export type CombinedInputs = {
  preferredPricePerShare: number;
  grants: CombinedGrantInput[];
  // How to price a vested share into dollars. Defaults to "net-strike" (the
  // preferred price less the grant's strike) when omitted.
  valueMethod?: ValueMethod;
};

export type Series = {
  monthlyShares: number[];
  monthlyValue: number[];
  cumulativeShares: number[];
  cumulativeValue: number[];
};

// Per-grant series also carries unrounded ("raw") monthly vested shares, which
// downstream what-if math needs to re-price each grant against its own strike.
// startIndex/endIndex place the grant's vesting window on the shared column axis
// (inclusive; -1 when the grant has no valid date). The Gantt view uses them to
// position one bar per grant.
export type GrantSeries = Series & {
  id: string;
  name: string;
  monthlyRawShares: number[];
  startIndex: number;
  endIndex: number;
  // Day of month (1-31) each tranche vests on — the schedule is otherwise
  // month-resolution, so this carries the day for display. 0 if no valid date.
  vestingDay: number;
};

export type CombinedColumn = { absMonth: number; label: string };

export type CombinedSchedule = {
  columns: CombinedColumn[];
  grants: GrantSeries[];
  totals: Series;
};

// The active absolute-month span [start, end] for a grant, or null if it has
// no valid date yet.
function grantSpan(
  g: CombinedGrantInput
): { start: number; end: number } | null {
  if (g.grantType === "milestone") {
    const v = absoluteMonth(g.vestingDate);
    return v === null || !plausibleYear(v) ? null : { start: v, end: v };
  }
  const start = absoluteMonth(g.startDate);
  if (start === null || !plausibleYear(start)) return null;
  return { start, end: start + Math.max(g.durationMonths, 0) };
}

// Date inputs emit a full YYYY-MM-DD while the year is being typed, so mid-edit
// the value momentarily has a 1-2 digit year (e.g. 0002). Treat implausible
// years as "no date yet" so a half-typed year can't blow the timeline up to
// thousands of columns and freeze the page.
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;
function plausibleYear(abs: number): boolean {
  const year = Math.floor(abs / 12);
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

// Hard backstop on schedule width (100 years of months) so no combination of
// far-apart dates or huge durations can produce a runaway column count.
const MAX_COLUMNS = 1200;

// Cumulative shares vested for a grant at a given absolute month. `raw` returns
// unrounded (fractional) shares for dollar values; otherwise whole shares.
function cumulativeAt(
  g: CombinedGrantInput,
  span: { start: number; end: number } | null,
  absMonth: number,
  raw = false
): number {
  if (!span) return 0;
  if (g.grantType === "milestone") {
    return absMonth < span.start ? 0 : Math.max(g.totalShares, 0);
  }
  const offset = absMonth - span.start;
  if (offset < 0) return 0;
  const fn = raw ? vestedSharesRawAtMonth : vestedSharesAtMonth;
  return fn(
    offset,
    g.totalShares,
    g.durationMonths,
    g.cliffMonths,
    g.cadenceMonths,
    g.cliffPercent
  );
}

function emptySeries(): Series {
  return {
    monthlyShares: [],
    monthlyValue: [],
    cumulativeShares: [],
    cumulativeValue: [],
  };
}

export type AnnualEquity = { year: number; shares: number; equity: number };

/**
 * Shares and equity value vested per calendar year — the portfolio's monthly
 * shares/value summed over the months of each year. Years are contiguous from
 * the first to the last month of the schedule.
 */
export function annualEquityByYear(schedule: CombinedSchedule): AnnualEquity[] {
  if (schedule.columns.length === 0) return [];

  const byYear = new Map<number, { shares: number; equity: number }>();
  schedule.columns.forEach((col, i) => {
    const year = Math.floor(col.absMonth / 12);
    const cur = byYear.get(year) ?? { shares: 0, equity: 0 };
    cur.shares += schedule.totals.monthlyShares[i];
    cur.equity += schedule.totals.monthlyValue[i];
    byYear.set(year, cur);
  });

  const years = [...byYear.keys()];
  const min = Math.min(...years);
  const max = Math.max(...years);

  const result: AnnualEquity[] = [];
  for (let y = min; y <= max; y++) {
    const cur = byYear.get(y) ?? { shares: 0, equity: 0 };
    result.push({ year: y, shares: cur.shares, equity: cur.equity });
  }
  return result;
}

export type VestedToDate = {
  shares: number;
  total: number;
  // Vested share of the whole portfolio, 0-1. Zero when nothing is granted.
  fraction: number;
};

/**
 * How much of one series has vested as of `today` (an ISO date).
 *
 * `vestingDay` is the day of the month its tranches land on: with a real day,
 * a tranche later this month than today hasn't happened yet. Pass 0 for a
 * dayless series — an aggregate of grants with different vesting days can only
 * be resolved to the month.
 */
export function vestedSeriesToDate(
  columns: CombinedColumn[],
  series: Series,
  vestingDay: number,
  today: string
): VestedToDate {
  const total = series.cumulativeShares.length
    ? Math.max(...series.cumulativeShares)
    : 0;
  const currentAbs = absoluteMonth(today);
  if (total <= 0 || currentAbs === null || columns.length === 0) {
    return { shares: 0, total, fraction: 0 };
  }
  const todayDay = dayOfMonth(today);
  const vestedByToday = (abs: number) =>
    abs < currentAbs ||
    (abs === currentAbs && (vestingDay <= 0 || vestingDay <= todayDay));

  // The most recent month that actually vested shares, on or before today.
  let shares = 0;
  columns.forEach((col, i) => {
    if (vestedByToday(col.absMonth) && series.monthlyShares[i] > 0) {
      shares = series.cumulativeShares[i];
    }
  });
  // Past the end of the schedule everything has vested, even if the loop found
  // no vesting month (a schedule whose tranches are all zero-share).
  if (columns[columns.length - 1].absMonth < currentAbs) shares = total;

  return { shares, total, fraction: shares / total };
}

/**
 * How much of every grant, combined, has vested as of `today`.
 *
 * Resolution is the month, matching the Gantt chart's "All grants" row: that
 * row aggregates grants with different vesting days, so it can't be
 * day-accurate the way a single grant's row is. Both figures appear on the same
 * page, so they use the same rule rather than disagreeing by a tranche for part
 * of each month.
 */
export function vestedToDate(
  schedule: CombinedSchedule,
  today: string
): VestedToDate {
  return vestedSeriesToDate(schedule.columns, schedule.totals, 0, today);
}

/**
 * Portfolio-wide vested-to-date for the grants footer, built from the
 * day-accurate per-grant figures so it never counts a tranche before its
 * vesting day. The fraction is measured against `totalShares` (every grant,
 * dated or not), so it agrees with the footer's total share count instead of
 * reading 100% while an undated grant hasn't started vesting.
 */
export function portfolioVested(
  perGrant: Record<string, VestedToDate>,
  totalShares: number
): VestedToDate {
  const shares = Object.values(perGrant).reduce((sum, v) => sum + v.shares, 0);
  return {
    shares,
    total: totalShares,
    fraction: totalShares > 0 ? shares / totalShares : 0,
  };
}

/** Vested-to-date per grant, keyed by grant id. Day-accurate per grant. */
export function vestedByGrant(
  schedule: CombinedSchedule,
  today: string
): Record<string, VestedToDate> {
  const out: Record<string, VestedToDate> = {};
  schedule.grants.forEach((g) => {
    out[g.id] = vestedSeriesToDate(schedule.columns, g, g.vestingDay, today);
  });
  return out;
}

export function buildCombinedSchedule(
  inputs: CombinedInputs
): CombinedSchedule {
  const spans = inputs.grants.map(grantSpan);
  const active = spans.filter((s): s is { start: number; end: number } => !!s);

  if (active.length === 0) {
    return {
      columns: [],
      grants: inputs.grants.map((g) => ({
        id: g.id,
        name: g.name,
        monthlyRawShares: [],
        startIndex: -1,
        endIndex: -1,
        vestingDay: 0,
        ...emptySeries(),
      })),
      totals: emptySeries(),
    };
  }

  const minAbs = Math.min(...active.map((s) => s.start));
  const rawMaxAbs = Math.max(...active.map((s) => s.end));
  const maxAbs = Math.min(rawMaxAbs, minAbs + MAX_COLUMNS - 1);

  const columns: CombinedColumn[] = [];
  for (let abs = minAbs; abs <= maxAbs; abs++) {
    columns.push({ absMonth: abs, label: labelForAbsoluteMonth(abs) });
  }

  const totals: Series = {
    monthlyShares: columns.map(() => 0),
    monthlyValue: columns.map(() => 0),
    cumulativeShares: columns.map(() => 0),
    cumulativeValue: columns.map(() => 0),
  };

  const grants: GrantSeries[] = inputs.grants.map((g, gi) => {
    const span = spans[gi];
    // Per-share dollar gain: net of strike by default, or the full preferred
    // price when the "preferred-only" method is selected.
    const gain =
      inputs.valueMethod === "preferred-only"
        ? inputs.preferredPricePerShare
        : inputs.preferredPricePerShare - g.strikePrice;

    const cumulativeShares: number[] = [];
    const cumulativeValue: number[] = [];
    const monthlyShares: number[] = [];
    const monthlyValue: number[] = [];
    const monthlyRawShares: number[] = [];

    let prev = 0; // rounded cumulative shares (for share counts)
    let prevRaw = 0; // unrounded cumulative shares (for dollar values)
    columns.forEach((col, i) => {
      const cum = cumulativeAt(g, span, col.absMonth);
      const cumRaw = cumulativeAt(g, span, col.absMonth, true);
      const monthly = cum - prev;
      const monthlyRaw = cumRaw - prevRaw;
      const value = cumRaw * gain;
      const monthlyVal = monthlyRaw * gain;

      cumulativeShares.push(cum);
      cumulativeValue.push(value);
      monthlyShares.push(monthly);
      monthlyValue.push(monthlyVal);
      monthlyRawShares.push(monthlyRaw);
      prev = cum;
      prevRaw = cumRaw;

      totals.cumulativeShares[i] += cum;
      totals.cumulativeValue[i] += value;
      totals.monthlyShares[i] += monthly;
      totals.monthlyValue[i] += monthlyVal;
    });

    // Place the grant's vesting window on the shared column axis. span.start is
    // always >= minAbs; span.end can run past the (clamped) last column.
    const startIndex = span ? span.start - minAbs : -1;
    const endIndex = span
      ? Math.min(span.end - minAbs, columns.length - 1)
      : -1;

    return {
      id: g.id,
      name: g.name,
      monthlyShares,
      monthlyValue,
      cumulativeShares,
      cumulativeValue,
      monthlyRawShares,
      startIndex,
      endIndex,
      vestingDay: dayOfMonth(
        g.grantType === "milestone" ? g.vestingDate : g.startDate
      ),
    };
  });

  return { columns, grants, totals };
}
