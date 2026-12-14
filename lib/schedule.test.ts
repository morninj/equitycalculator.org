import { expect, test } from "bun:test";
import {
  annualEquityByYear,
  buildCombinedSchedule,
  type CombinedGrantInput,
  portfolioVested,
  vestedByGrant,
  vestedToDate,
} from "./schedule";

const timeBased = (
  over: Partial<CombinedGrantInput> = {}
): CombinedGrantInput => ({
  id: "g1",
  name: "es-1",
  grantType: "time-based",
  totalShares: 50000,
  strikePrice: 1,
  startDate: "2022-04-01",
  cliffMonths: 12,
  cliffPercent: 25,
  durationMonths: 48,
  cadenceMonths: 1,
  vestingDate: "",
  ...over,
});

const milestone = (
  over: Partial<CombinedGrantInput> = {}
): CombinedGrantInput => ({
  id: "m1",
  name: "ms-1",
  grantType: "milestone",
  totalShares: 10000,
  strikePrice: 1,
  startDate: "",
  cliffMonths: 0,
  cliffPercent: 0,
  durationMonths: 0,
  cadenceMonths: 1,
  vestingDate: "2023-01-01",
  ...over,
});

test("a single time-based grant spans start through duration", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased()],
  });

  expect(s.columns.length).toBe(49); // 0..48 inclusive
  expect(s.columns[0].label).toBe("April 2022");
  expect(s.grants[0].cumulativeShares[0]).toBe(0);
  expect(s.grants[0].cumulativeShares[12]).toBe(12500); // 25% cliff
  expect(s.grants[0].cumulativeValue[12]).toBe(50000); // × ($5 − $1)
  expect(s.grants[0].cumulativeShares[48]).toBe(50000);
});

test("grants with different starts share one timeline, each zero before its start", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [
      timeBased({ id: "a", name: "a", startDate: "2022-04-01" }),
      timeBased({ id: "b", name: "b", startDate: "2022-07-01" }),
    ],
  });

  // Timeline starts at the earliest grant.
  expect(s.columns[0].label).toBe("April 2022");
  // Grant b (starts July) is zero for the first three columns (Apr, May, Jun).
  expect(s.grants[1].cumulativeShares[0]).toBe(0);
  expect(s.grants[1].cumulativeShares[2]).toBe(0);
  // Grant b's cliff lands 12 months after July 2022 = July 2023 = column index 15.
  const julyIdx = s.columns.findIndex((c) => c.label === "July 2023");
  expect(julyIdx).toBe(15);
  expect(s.grants[1].cumulativeShares[julyIdx]).toBe(12500);
});

test("totals sum every grant per column", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [
      timeBased({ id: "a", name: "a" }),
      timeBased({ id: "b", name: "b" }),
    ],
  });

  s.columns.forEach((_, i) => {
    expect(s.totals.cumulativeShares[i]).toBe(
      s.grants[0].cumulativeShares[i] + s.grants[1].cumulativeShares[i]
    );
    expect(s.totals.cumulativeValue[i]).toBe(
      s.grants[0].cumulativeValue[i] + s.grants[1].cumulativeValue[i]
    );
  });
  // Fully vested total at the end: two 50k grants.
  expect(s.totals.cumulativeShares[s.columns.length - 1]).toBe(100000);
});

test("milestone grant vests all-or-nothing on its month", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [milestone()],
  });

  expect(s.columns.length).toBe(1);
  expect(s.columns[0].label).toBe("January 2023");
  expect(s.grants[0].monthlyShares[0]).toBe(10000);
  expect(s.grants[0].cumulativeShares[0]).toBe(10000);
  expect(s.grants[0].cumulativeValue[0]).toBe(40000); // 10000 × ($5 − $1)
});

test("monthly rows are the per-column delta of the cumulative rows", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased()],
  });

  let running = 0;
  s.grants[0].monthlyShares.forEach((m, i) => {
    running += m;
    expect(running).toBe(s.grants[0].cumulativeShares[i]);
  });
});

test("no valid dates yields no columns", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "" })],
  });
  expect(s.columns).toEqual([]);
  expect(s.grants[0].cumulativeShares).toEqual([]);
});

test("annual equity sums monthly value per calendar year", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "2022-04-01" })],
  });
  const annual = annualEquityByYear(s);

  // Contiguous years from 2022 (start) through 2026 (end of 48-month vest).
  expect(annual.map((a) => a.year)).toEqual([2022, 2023, 2024, 2025, 2026]);
  // Nothing vests in 2022 (pre-cliff), so shares and equity are 0 that year.
  expect(annual[0].shares).toBe(0);
  expect(annual[0].equity).toBe(0);
  // The annual equity sums to the final cumulative value ($200,000).
  const totalEquity = annual.reduce((sum, a) => sum + a.equity, 0);
  expect(totalEquity).toBeCloseTo(s.totals.cumulativeValue.at(-1) as number, 6);
  expect(totalEquity).toBe(200000);
  // The annual shares sum to the full grant (50,000 shares).
  const totalShares = annual.reduce((sum, a) => sum + a.shares, 0);
  expect(totalShares).toBe(50000);
});

test("a half-typed year does not blow up the timeline (freeze bug)", () => {
  // Grant B's date is mid-edit with a 2-digit year (0002) — must be ignored,
  // so the timeline stays bounded to grant A instead of ~24,000 columns.
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [
      timeBased({ id: "a", name: "a", startDate: "2022-04-01" }),
      timeBased({ id: "b", name: "b", startDate: "0002-04-02" }),
    ],
  });
  expect(s.columns.length).toBe(49); // only grant A spans the timeline
  expect(s.grants[1].cumulativeShares.every((n) => n === 0)).toBe(true);
});

test("column count is capped even with an absurd duration", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ durationMonths: 999999 })],
  });
  expect(s.columns.length).toBeLessThanOrEqual(1200);
});

test("monthly value is smooth (from unrounded shares), not wobbling", () => {
  // ES-75-like: 20,000 shares over 48 months, $8.16 spread → a clean $3,400/mo.
  // Value comes from fractional shares, so every active month is identical even
  // though the rounded monthly share counts alternate 417/416.
  const s = buildCombinedSchedule({
    preferredPricePerShare: 8.36,
    grants: [
      timeBased({
        totalShares: 20000,
        strikePrice: 0.2,
        cliffMonths: 0,
        cliffPercent: 0,
        durationMonths: 48,
        startDate: "2023-04-01",
      }),
    ],
  });

  const active = s.grants[0].monthlyValue.filter((v) => v > 0);
  expect(active.length).toBe(48);
  for (const v of active) {
    expect(v).toBeCloseTo(3400, 6);
  }
  // Share counts still round to whole shares and wobble.
  const activeShares = s.grants[0].monthlyShares.filter((n) => n > 0);
  expect(activeShares).toContain(417);
  expect(activeShares).toContain(416);
});

test("annual equity is empty when there is no schedule", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "" })],
  });
  expect(annualEquityByYear(s)).toEqual([]);
});

// --- vestedToDate -----------------------------------------------------------

// A 4-year monthly grant with a 1-year/25% cliff starting 2022-04-01: the cliff
// lands 2023-04, and the schedule runs out 2026-03.
const vestingSchedule = () =>
  buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased()],
  });

test("nothing has vested before the cliff", () => {
  const v = vestedToDate(vestingSchedule(), "2023-03-15");
  expect(v.shares).toBe(0);
  expect(v.fraction).toBe(0);
  expect(v.total).toBe(50000);
});

test("the cliff counts once its month arrives", () => {
  const v = vestedToDate(vestingSchedule(), "2023-04-20");
  expect(v.shares).toBe(12500);
  expect(v.fraction).toBeCloseTo(0.25, 6);
});

test("vesting accumulates month by month after the cliff", () => {
  const v = vestedToDate(vestingSchedule(), "2024-04-01");
  // A year past the cliff: half of a four-year schedule.
  expect(v.fraction).toBeCloseTo(0.5, 2);
  expect(v.shares).toBeGreaterThan(24000);
  expect(v.shares).toBeLessThan(26000);
});

test("everything has vested once the schedule is over", () => {
  const v = vestedToDate(vestingSchedule(), "2030-01-01");
  expect(v.shares).toBe(50000);
  expect(v.fraction).toBe(1);
});

test("vestedToDate combines several grants", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    // The milestone vests in full on 2023-01-01; the time-based grant's cliff
    // hasn't landed yet, so only the milestone counts.
    grants: [timeBased(), milestone()],
  });
  const v = vestedToDate(s, "2023-02-01");
  expect(v.total).toBe(60000);
  expect(v.shares).toBe(10000);
  expect(v.fraction).toBeCloseTo(1 / 6, 6);
});

test("vestedToDate is zero for an empty or dateless schedule", () => {
  const empty = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "" })],
  });
  expect(vestedToDate(empty, "2024-01-01")).toEqual({
    shares: 0,
    total: 0,
    fraction: 0,
  });
  // An unparseable "today" can't place the schedule, so nothing is claimed.
  expect(vestedToDate(vestingSchedule(), "").fraction).toBe(0);
});

test("vestedByGrant reports each grant separately", () => {
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased(), milestone()],
  });
  const v = vestedByGrant(s, "2023-05-01");
  // The milestone vested in full on 2023-01-01.
  expect(v.m1.fraction).toBe(1);
  expect(v.m1.shares).toBe(10000);
  // The time-based grant is one month past its 25% cliff.
  expect(v.g1.total).toBe(50000);
  expect(v.g1.fraction).toBeGreaterThan(0.25);
  expect(v.g1.fraction).toBeLessThan(0.28);
});

test("a tranche later this month than today hasn't vested yet", () => {
  // Tranches land on the 16th of each month.
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "2022-04-16" })],
  });
  const before = vestedByGrant(s, "2023-04-15").g1;
  const onTheDay = vestedByGrant(s, "2023-04-16").g1;
  expect(before.shares).toBe(0);
  expect(onTheDay.shares).toBe(12500);
});

// --- portfolioVested --------------------------------------------------------

test("portfolioVested is day-accurate: a tranche later this month hasn't vested", () => {
  // Cliff lands 2023-04-15; on 2023-04-03 the month-resolution total would
  // already count it, but the footer must not.
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased({ startDate: "2022-04-15" })],
  });
  expect(vestedToDate(s, "2023-04-03").shares).toBe(12500);
  const before = portfolioVested(vestedByGrant(s, "2023-04-03"), 50000);
  expect(before.shares).toBe(0);
  const after = portfolioVested(vestedByGrant(s, "2023-04-15"), 50000);
  expect(after.shares).toBe(12500);
  expect(after.fraction).toBeCloseTo(0.25, 6);
});

test("portfolioVested measures against every grant, dated or not", () => {
  // One grant fully vested, one with no start date yet: half, not 100%.
  const s = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [timeBased(), timeBased({ id: "undated", startDate: "" })],
  });
  const v = portfolioVested(vestedByGrant(s, "2030-01-01"), 100000);
  expect(v.shares).toBe(50000);
  expect(v.total).toBe(100000);
  expect(v.fraction).toBeCloseTo(0.5, 6);
});

test("portfolioVested is zero when nothing is granted", () => {
  expect(portfolioVested({}, 0)).toEqual({ shares: 0, total: 0, fraction: 0 });
});
