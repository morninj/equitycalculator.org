// Pure vesting-schedule math. No React, no dependencies.

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Cumulative shares vested by `monthIndex` months after the vesting start.
 *
 * - Nothing vests before the cliff.
 * - At the cliff, `cliffPercent` of the total vests at once.
 * - After the cliff, the remainder vests linearly in steps of `cadenceMonths`
 *   over the rest of the duration.
 * - Everything is vested once the full duration is reached.
 *
 * A cliffPercent equal to cliffMonths/durationMonths reproduces plain linear
 * vesting (e.g. 25% for a 12-month cliff on a 48-month grant).
 */
export function vestedSharesAtMonth(
  monthIndex: number,
  totalShares: number,
  durationMonths: number,
  cliffMonths: number,
  cadenceMonths: number,
  cliffPercent: number
): number {
  return Math.round(
    vestedSharesRawAtMonth(
      monthIndex,
      totalShares,
      durationMonths,
      cliffMonths,
      cadenceMonths,
      cliffPercent
    )
  );
}

/**
 * Unrounded (fractional) vested shares. Used for dollar values so they read as
 * a smooth fraction of the total instead of wobbling with per-month share
 * rounding. Share counts still use the rounded `vestedSharesAtMonth`.
 */
export function vestedSharesRawAtMonth(
  monthIndex: number,
  totalShares: number,
  durationMonths: number,
  cliffMonths: number,
  cadenceMonths: number,
  cliffPercent: number
): number {
  if (durationMonths <= 0 || totalShares <= 0) return 0;
  if (monthIndex < cliffMonths) return 0;
  if (monthIndex >= durationMonths) return totalShares;

  // No cliff means no upfront chunk — vest purely linearly, ignoring the
  // cliff-percent (which the UI disables when the cliff is 0).
  const pct = cliffMonths <= 0 ? 0 : Math.min(Math.max(cliffPercent, 0), 100);
  const cliffShares = (totalShares * pct) / 100;

  const monthsAfterCliff = durationMonths - cliffMonths;
  if (monthsAfterCliff <= 0) return totalShares; // cliff at/after duration end

  const cadence = cadenceMonths > 0 ? cadenceMonths : 1;
  let creditedAfter = Math.floor((monthIndex - cliffMonths) / cadence) * cadence;
  if (creditedAfter > monthsAfterCliff) creditedAfter = monthsAfterCliff;

  const remaining = totalShares - cliffShares;
  return cliffShares + (remaining * creditedAfter) / monthsAfterCliff;
}

/**
 * Convert a "YYYY-MM-DD" date to an absolute month index (year*12 + month).
 * Lets grants with different start dates share one timeline. Returns null for
 * a missing/invalid date. The day-of-month is intentionally dropped — the
 * combined schedule is month-resolution.
 */
export function absoluteMonth(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

// "April 2022" for an absolute month index.
export function labelForAbsoluteMonth(abs: number): string {
  const year = Math.floor(abs / 12);
  const month = ((abs % 12) + 12) % 12;
  return `${MONTH_NAMES[month]} ${year}`;
}

// "April 15, 2022" — the month label with a specific day of month spliced in.
export function labelForAbsoluteMonthDay(abs: number, day: number): string {
  const year = Math.floor(abs / 12);
  const month = ((abs % 12) + 12) % 12;
  return `${MONTH_NAMES[month]} ${day}, ${year}`;
}

// Day-of-month (1-31) from a "YYYY-MM-DD" date, or 0 if missing/invalid.
export function dayOfMonth(date: string): number {
  const m = /^\d{4}-\d{2}-(\d{2})$/.exec(date);
  return m ? Number(m[1]) : 0;
}
