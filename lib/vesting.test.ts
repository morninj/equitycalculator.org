import { expect, test } from "bun:test";
import { absoluteMonth, labelForAbsoluteMonth, vestedSharesAtMonth } from "./vesting";

// Defaults from the form: 50,000 shares, 12-month cliff, 4-year duration, monthly cadence.
const DURATION = 48;
const CLIFF = 12;
const CADENCE = 1;
const TOTAL = 50000;
// Default cliff percent reproduces plain linear vesting (12/48 = 25%).
const CLIFF_PCT = 25;

test("nothing vests before the cliff", () => {
  expect(vestedSharesAtMonth(0, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(0);
  expect(vestedSharesAtMonth(11, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(0);
});

test("the cliff vests the configured percentage at once", () => {
  // 25% of 50,000 → 12,500 shares.
  expect(vestedSharesAtMonth(12, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(
    12500
  );
});

test("shares accrue monthly after the cliff", () => {
  // With a 25% cliff, month 13 matches plain linear: 13 of 48 months.
  expect(vestedSharesAtMonth(13, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(
    Math.round((TOTAL * 13) / DURATION)
  );
});

test("everything is vested at and after the full duration", () => {
  expect(vestedSharesAtMonth(48, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(
    TOTAL
  );
  expect(vestedSharesAtMonth(60, TOTAL, DURATION, CLIFF, CADENCE, CLIFF_PCT)).toBe(
    TOTAL
  );
});

test("a larger cliff percent front-loads the cliff and slows the tail", () => {
  // 50% cliff: half vests at month 12, the rest over the remaining 36 months.
  expect(vestedSharesAtMonth(12, TOTAL, DURATION, CLIFF, CADENCE, 50)).toBe(25000);
  // Month 13: 25,000 + 25,000 × (1/36).
  expect(vestedSharesAtMonth(13, TOTAL, DURATION, CLIFF, CADENCE, 50)).toBe(
    Math.round(25000 + (25000 * 1) / 36)
  );
  // Still fully vested at the end.
  expect(vestedSharesAtMonth(48, TOTAL, DURATION, CLIFF, CADENCE, 50)).toBe(TOTAL);
});

test("a zero-month cliff vests purely linearly, ignoring cliff percent", () => {
  // No cliff: month 0 vests nothing upfront (even with a 25% cliff-percent set).
  expect(vestedSharesAtMonth(0, TOTAL, DURATION, 0, CADENCE, CLIFF_PCT)).toBe(0);
  // Month 12 is a straight 12/48 = 25% by linear accrual (coincidentally 25%).
  expect(vestedSharesAtMonth(12, TOTAL, DURATION, 0, CADENCE, CLIFF_PCT)).toBe(
    Math.round((TOTAL * 12) / DURATION)
  );
  expect(vestedSharesAtMonth(1, TOTAL, DURATION, 0, CADENCE, CLIFF_PCT)).toBe(
    Math.round((TOTAL * 1) / DURATION)
  );
});

test("quarterly cadence only credits on cadence boundaries", () => {
  // Cliff 12 (25%), cadence 3: month 14 still shows the cliff amount.
  expect(vestedSharesAtMonth(14, TOTAL, DURATION, CLIFF, 3, CLIFF_PCT)).toBe(12500);
  // Month 15 crosses the next 3-month boundary → 15 months credited (linear at 25%).
  expect(vestedSharesAtMonth(15, TOTAL, DURATION, CLIFF, 3, CLIFF_PCT)).toBe(
    Math.round((TOTAL * 15) / DURATION)
  );
});

test("absolute month index and label round-trip", () => {
  // 2022-04-xx → 2022*12 + 3.
  const abs = absoluteMonth("2022-04-15");
  expect(abs).toBe(2022 * 12 + 3);
  expect(labelForAbsoluteMonth(abs as number)).toBe("April 2022");
  expect(absoluteMonth("")).toBeNull();
  expect(absoluteMonth("nope")).toBeNull();
});
