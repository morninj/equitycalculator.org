import { expect, test } from "bun:test";
import { buildExportSheets, type Cell, type ExportInput } from "./export";
import { defaultOptions } from "./grants";
import type { CombinedSchedule } from "./schedule";

// The display format tag on a cell, or undefined for plain text/number cells.
function fmtOf(cell: Cell): string | undefined {
  return typeof cell === "object" && cell !== null ? cell.fmt : undefined;
}

// Value carried by a cell, unwrapping the {value, fmt} form.
function valOf(cell: Cell): unknown {
  return typeof cell === "object" && cell !== null ? cell.value : cell;
}

const schedule: CombinedSchedule = {
  columns: [{ absMonth: 24312, label: "Jan 2026" }],
  grants: [
    {
      id: "g1",
      name: "ES-1",
      monthlyShares: [100],
      monthlyValue: [300],
      cumulativeShares: [100],
      cumulativeValue: [300],
      monthlyRawShares: [100],
      startIndex: 0,
      endIndex: 0,
      vestingDay: 1,
    },
  ],
  totals: {
    monthlyShares: [100],
    monthlyValue: [300],
    cumulativeShares: [100],
    cumulativeValue: [300],
  },
};

const input: ExportInput = {
  options: { ...defaultOptions, name: "Jane", preferredPricePerShare: "5" },
  grants: [
    {
      id: "g1",
      name: "ES-1",
      totalShares: "50000",
      strikePrice: "1",
      grantType: "time-based",
      vestingStartDate: "2026-01-01",
      vestingCliffMonths: "12",
      vestingCliffPercent: "25",
      vestingDurationYears: "4",
      vestingCadenceValue: "1",
      vestingCadenceUnit: "months",
      milestoneDate: "2026-01-01",
    },
  ],
  companyValuation: 50_000_000,
  grantTotals: { totalShares: 50000, fdFraction: 0.005, currentValue: 200000 },
  annual: [{ year: 2026, shares: 100, equity: 300 }],
  cashByYear: { 2026: 100000 },
  hypothetical: {
    multipliers: [1, 2],
    years: [{ year: 2026, values: [300, 600] }],
    totals: [300, 600],
  },
  dilutionByMultiplier: {},
  schedule,
};

test("buildExportSheets: one sheet per section, in page order", () => {
  const sheets = buildExportSheets(input);
  expect(sheets.map((s) => s.name)).toEqual([
    "Settings",
    "Grants",
    "Annual compensation",
    "Future value",
    "Vesting schedule",
  ]);
});

test("buildExportSheets: settings tags prices and valuations as currency", () => {
  const [settings] = buildExportSheets(input);
  // rows: header, grantee, preferred price, FD shares, valuation, method
  expect(settings.rows[1]).toEqual(["Grantee name", "Jane"]);
  expect(fmtOf(settings.rows[2][1])).toBe("price");
  expect(valOf(settings.rows[2][1])).toBe(5);
  expect(fmtOf(settings.rows[4][1])).toBe("currency");
  expect(valOf(settings.rows[4][1])).toBe(50_000_000);
});

test("buildExportSheets: grant totals tag percent and currency", () => {
  const grants = buildExportSheets(input)[1];
  const fdRow = grants.rows.find((r) => r[0] === "Total fully diluted %")!;
  const valueRow = grants.rows.find(
    (r) => r[0] === "Total value (at current valuation)"
  )!;
  expect(fmtOf(fdRow[1])).toBe("percent");
  expect(valOf(fdRow[1])).toBe(0.005);
  expect(fmtOf(valueRow[1])).toBe("currency");
});

test("buildExportSheets: annual equity/cash/total are currency, shares are plain", () => {
  const annual = buildExportSheets(input)[2];
  const row2026 = annual.rows.find((r) => r[0] === 2026)!;
  // [year, shares, equity, cash, total]
  expect(fmtOf(row2026[1])).toBeUndefined(); // shares: plain number
  expect(valOf(row2026[1])).toBe(100);
  expect(fmtOf(row2026[2])).toBe("currency"); // equity
  expect(fmtOf(row2026[4])).toBe("currency"); // total
  expect(valOf(row2026[4])).toBe(300 + 100000);
});

test("buildExportSheets: future value shows valuation, dilution, and diluted equity", () => {
  const future = buildExportSheets(input)[3];

  // Company valuation is NOT diluted — it's the company's value, not the stake.
  const valuationRow = future.rows.find((r) => r[0] === "Company valuation")!;
  expect(fmtOf(valuationRow[1])).toBe("currency");
  expect(valOf(valuationRow[1])).toBe(50_000_000); // 1x
  expect(valOf(valuationRow[2])).toBe(100_000_000); // 2x

  // Dilution row: 1x defaults to 0%, upside columns to 20% (stored as fractions).
  const dilutionRow = future.rows.find((r) => r[0] === "Dilution")!;
  expect(fmtOf(dilutionRow[1])).toBe("percent");
  expect(valOf(dilutionRow[1])).toBe(0); // 1x -> 0%
  expect(valOf(dilutionRow[2])).toBeCloseTo(0.2); // 2x -> 20%

  // Equity cells carry the haircut: 1x unchanged, 2x * (1 - 0.2).
  const yearRow = future.rows.find((r) => r[0] === 2026)!;
  expect(fmtOf(yearRow[1])).toBe("currency");
  expect(valOf(yearRow[1])).toBe(300); // 1x, 0% dilution
  expect(valOf(yearRow[2])).toBeCloseTo(600 * 0.8); // 2x, 20% dilution
  const totalRow = future.rows.find((r) => r[0] === "Total")!;
  expect(valOf(totalRow[2])).toBeCloseTo(600 * 0.8);
});

test("buildExportSheets: vesting value rows are currency, share rows are plain", () => {
  const vesting = buildExportSheets(input)[4];
  expect(vesting.rows[0]).toEqual(["", "Jan 2026"]);
  const monthlyShares = vesting.rows.find((r) => r[0] === "Monthly shares")!;
  const monthlyValue = vesting.rows.find((r) => r[0] === "Monthly value")!;
  expect(fmtOf(monthlyShares[1])).toBeUndefined();
  expect(fmtOf(monthlyValue[1])).toBe("currency");
  expect(valOf(monthlyValue[1])).toBe(300);
});
