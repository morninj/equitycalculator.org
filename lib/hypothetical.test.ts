import { expect, test } from "bun:test";
import {
  HYPOTHETICAL_MULTIPLIERS,
  hypotheticalEquityValues,
  hypotheticalMatrixByYear,
} from "./hypothetical";
import { buildCombinedSchedule, type CombinedGrantInput } from "./schedule";

const milestoneGrant = (
  over: Partial<CombinedGrantInput> = {}
): CombinedGrantInput => ({
  id: "g1",
  name: "es-1",
  grantType: "milestone",
  totalShares: 10000,
  strikePrice: 1,
  startDate: "",
  cliffMonths: 0,
  cliffPercent: 0,
  durationMonths: 0,
  cadenceMonths: 0,
  vestingDate: "2027-06-01",
  ...over,
});

test("scales gain per share by the multiplier, holding strike fixed", () => {
  const points = hypotheticalEquityValues(
    [{ totalShares: 50000, strikePrice: 1 }],
    5
  );
  expect(points.map((p) => p.multiplier)).toEqual([...HYPOTHETICAL_MULTIPLIERS]);
  // current: 50000 * (5 - 1) = 200,000
  expect(points[0]).toEqual({ multiplier: 1, value: 200000 });
  // 2x: 50000 * (10 - 1) = 450,000
  expect(points[2]).toEqual({ multiplier: 2, value: 450000 });
  // 20x: 50000 * (100 - 1) = 4,950,000
  expect(points[5]).toEqual({ multiplier: 20, value: 4950000 });
});

test("sums across grants", () => {
  const points = hypotheticalEquityValues(
    [
      { totalShares: 10000, strikePrice: 2 },
      { totalShares: 5000, strikePrice: 1 },
    ],
    4,
    [1]
  );
  // 10000 * (4 - 2) + 5000 * (4 - 1) = 20,000 + 15,000 = 35,000
  expect(points[0].value).toBe(35000);
});

test("underwater grants contribute zero, not a negative", () => {
  const points = hypotheticalEquityValues(
    [{ totalShares: 10000, strikePrice: 10 }],
    5,
    [1, 2, 5]
  );
  expect(points[0].value).toBe(0); // 5 < 10 strike, underwater
  expect(points[1].value).toBe(0); // 10 == 10 strike, no gain
  expect(points[2].value).toBe(10000 * (25 - 10)); // 5x: in the money
});

test("matrix: single milestone grant, one year, scales gain per share", () => {
  const schedule = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [milestoneGrant({ totalShares: 10000, strikePrice: 1 })],
  });
  const m = hypotheticalMatrixByYear(schedule, { g1: 1 }, 5);

  expect(m.multipliers).toEqual([...HYPOTHETICAL_MULTIPLIERS]);
  expect(m.years).toHaveLength(1);
  expect(m.years[0].year).toBe(2027);
  // 10000 * (m*5 - 1): [4,6.5,9,24,49,99] * 10000
  expect(m.years[0].values).toEqual([
    40000, 65000, 90000, 240000, 490000, 990000,
  ]);
  // Single year, so totals equal the only row.
  expect(m.totals).toEqual([40000, 65000, 90000, 240000, 490000, 990000]);
});

test("matrix: two grants vest in different years, each priced on its own strike", () => {
  const schedule = buildCombinedSchedule({
    preferredPricePerShare: 4,
    grants: [
      milestoneGrant({ id: "a", totalShares: 10000, strikePrice: 1, vestingDate: "2027-06-01" }),
      milestoneGrant({ id: "b", totalShares: 5000, strikePrice: 3, vestingDate: "2028-06-01" }),
    ],
  });
  const m = hypotheticalMatrixByYear(schedule, { a: 1, b: 3 }, 4);

  const y2027 = m.years.find((r) => r.year === 2027)!;
  const y2028 = m.years.find((r) => r.year === 2028)!;
  // 2027: only grant a (10000, strike 1). current: 10000*(4-1)=30,000
  expect(y2027.values[0]).toBe(30000);
  // 2028: only grant b (5000, strike 3). current: 5000*(4-3)=5,000; 1.5x: 5000*(6-3)=15,000
  expect(y2028.values[0]).toBe(5000);
  expect(y2028.values[1]).toBe(15000);
  // Total current = 30,000 + 5,000
  expect(m.totals[0]).toBe(35000);
});

test("matrix: no schedule columns yields no years but zeroed totals", () => {
  const schedule = buildCombinedSchedule({
    preferredPricePerShare: 5,
    grants: [milestoneGrant({ vestingDate: "" })],
  });
  const m = hypotheticalMatrixByYear(schedule, { g1: 1 }, 5);
  expect(m.years).toEqual([]);
  expect(m.totals).toEqual([0, 0, 0, 0, 0, 0]);
});
