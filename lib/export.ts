// Build a spreadsheet-shaped export of the whole calculator — the same sections
// you see on the page (Settings, Grants, Annual compensation, Future value,
// Vesting schedule), each as its own sheet. Pure/DOM-free so it stays testable;
// the caller wraps the output in a Blob and triggers the download.

import {
  formatCadence,
  type Grant,
  type Options,
  type ValueMethod,
} from "./grants";
import type { AnnualEquity, CombinedSchedule, Series } from "./schedule";
import {
  dilutionPercents,
  type HypotheticalMatrix,
  retainedFraction,
} from "./hypothetical";

// Number formats a cell can carry so Excel renders it appropriately:
//  - "currency": whole-dollar amounts (valuations, equity, cash) -> $#,##0
//  - "price":    per-share prices that keep cents -> $#,##0.00
//  - "percent":  a fraction shown as a percentage -> 0.##%
export type NumFmt = "currency" | "price" | "percent";

// A cell is text, a plain number, or a number tagged with a display format. The
// value always stays numeric (sortable / formula-friendly); the format is only a
// display hint applied by the Excel serializer.
export type Cell = string | number | { value: number; fmt: NumFmt };

// One worksheet: a name and a grid of rows. The first row is treated as a header
// (bolded in Excel).
export type Sheet = { name: string; rows: Cell[][] };

// Tag a numeric value with a display format, passing non-numbers (e.g. a blank
// "" from `num`) straight through as plain cells.
function fmt(value: Cell, f: NumFmt): Cell {
  return typeof value === "number" && Number.isFinite(value)
    ? { value, fmt: f }
    : value;
}
const money = (v: Cell): Cell => fmt(v, "currency");
const price = (v: Cell): Cell => fmt(v, "price");
const percent = (v: Cell): Cell => fmt(v, "percent");

export type ExportInput = {
  options: Options;
  grants: Grant[];
  companyValuation: number;
  grantTotals: {
    totalShares: number;
    fdFraction: number;
    currentValue: number;
  };
  annual: AnnualEquity[];
  // Editable cash per year, same map the form holds; defaults applied by caller.
  cashByYear: Record<string, number>;
  hypothetical: HypotheticalMatrix;
  // Per-column dilution %, keyed by multiplier (same map the form holds). Applied
  // to the future-value figures so the sheet matches the on-page table and PDF.
  dilutionByMultiplier: Record<string, string>;
  schedule: CombinedSchedule;
};

const VALUE_METHOD_LABEL: Record<ValueMethod, string> = {
  "net-strike": "Preferred PPS minus strike price",
  "preferred-only": "Preferred PPS only",
};

// Coerce a stored numeric string to a real number, or "" when blank/invalid so
// the cell reads as empty rather than 0 / NaN.
function num(s: string): Cell {
  if (s == null || s === "") return "";
  const n = Number(s);
  return Number.isFinite(n) ? n : "";
}

function multiplierLabel(m: number): string {
  return `${m}x`;
}

/** The workbook: one sheet per on-page section, in the same top-to-bottom order. */
export function buildExportSheets(input: ExportInput): Sheet[] {
  const {
    options,
    grants,
    companyValuation,
    grantTotals,
    annual,
    cashByYear,
    hypothetical,
    dilutionByMultiplier,
    schedule,
  } = input;

  const settings: Sheet = {
    name: "Settings",
    rows: [
      ["Setting", "Value"],
      ["Grantee name", options.name],
      ["Preferred price per share", price(num(options.preferredPricePerShare))],
      ["Fully diluted share count", num(options.fullyDilutedShares)],
      ["Company post-money valuation", money(companyValuation)],
      ["Value calculation method", VALUE_METHOD_LABEL[options.valueMethod]],
    ],
  };

  const grantsSheet: Sheet = {
    name: "Grants",
    rows: [
      [
        "Name",
        "Grant type",
        "Total shares",
        "Strike price",
        "Vesting start",
        "Cliff (months)",
        "Cliff %",
        "Duration (years)",
        "Cadence",
        "Milestone date",
      ],
      ...grants.map((g): Cell[] =>
        g.grantType === "milestone"
          ? [
              g.name,
              "Milestone",
              num(g.totalShares),
              price(num(g.strikePrice)),
              "",
              "",
              "",
              "",
              "",
              g.milestoneDate,
            ]
          : [
              g.name,
              "Time-based",
              num(g.totalShares),
              price(num(g.strikePrice)),
              g.vestingStartDate,
              num(g.vestingCliffMonths),
              num(g.vestingCliffPercent),
              num(g.vestingDurationYears),
              formatCadence(g.vestingCadenceValue, g.vestingCadenceUnit),
              "",
            ]
      ),
      [],
      ["Total share count", grantTotals.totalShares],
      ["Total fully diluted %", percent(grantTotals.fdFraction)],
      ["Total value (at current valuation)", money(grantTotals.currentValue)],
    ],
  };

  // Annual compensation: mirror the on-page table (Year / Shares / Equity / Cash
  // / Total) with a summed footer row.
  const annualRows: Cell[][] = annual.map((a) => {
    const cash = cashByYear[a.year] ?? 0;
    return [a.year, a.shares, money(a.equity), money(cash), money(a.equity + cash)];
  });
  const annualTotals = annual.reduce(
    (acc, a) => {
      const cash = cashByYear[a.year] ?? 0;
      acc.shares += a.shares;
      acc.equity += a.equity;
      acc.cash += cash;
      return acc;
    },
    { shares: 0, equity: 0, cash: 0 }
  );
  const annualSheet: Sheet = {
    name: "Annual compensation",
    rows: [
      ["Year", "Vested shares", "Equity value", "Cash", "Total"],
      ...annualRows,
      ...(annual.length > 0
        ? [
            [
              "Total",
              annualTotals.shares,
              money(annualTotals.equity),
              money(annualTotals.cash),
              money(annualTotals.equity + annualTotals.cash),
            ] as Cell[],
          ]
        : []),
    ],
  };

  // Future value: multipliers as columns, years as rows. A "Company valuation"
  // row shows the implied valuation at each multiplier and a "Dilution" row the
  // per-column haircut; the equity cells and the "Total" footer are diluted, so
  // the sheet matches the on-page table and the PDF report.
  const mults = hypothetical.multipliers;
  const dilPercents = dilutionPercents(mults, dilutionByMultiplier);
  const retained = dilPercents.map(retainedFraction);
  const futureSheet: Sheet = {
    name: "Future value",
    rows: [
      ["Year", ...mults.map(multiplierLabel)],
      ["Company valuation", ...mults.map((m) => money(companyValuation * m))],
      ["Dilution", ...dilPercents.map((p) => percent(p / 100))],
      ...hypothetical.years.map((row): Cell[] => [
        row.year,
        ...row.values.map((v, i) => money(v * retained[i])),
      ]),
      ...(hypothetical.years.length > 0
        ? [
            [
              "Total",
              ...hypothetical.totals.map((v, i) => money(v * retained[i])),
            ] as Cell[],
          ]
        : []),
    ],
  };

  const vestingSheet: Sheet = {
    name: "Vesting schedule",
    rows: buildVestingRows(schedule),
  };

  return [settings, grantsSheet, annualSheet, futureSheet, vestingSheet];
}

// The vesting schedule is transposed like the on-page table: months across the
// top, metric rows down the side, grouped per grant, with an "All grants" total
// block when there's more than one grant.
function buildVestingRows(schedule: CombinedSchedule): Cell[][] {
  const { columns, grants, totals } = schedule;
  const header: Cell[] = ["", ...columns.map((c) => c.label)];
  if (columns.length === 0) return [header];

  const seriesBlock = (label: string, s: Series): Cell[][] => [
    [label],
    ["Monthly shares", ...s.monthlyShares],
    ["Monthly value", ...s.monthlyValue.map(money)],
    ["Cumulative shares", ...s.cumulativeShares],
    ["Cumulative value", ...s.cumulativeValue.map(money)],
  ];

  const rows: Cell[][] = [header];
  grants.forEach((g) => rows.push(...seriesBlock(g.name || g.id, g)));
  if (grants.length > 1) rows.push(...seriesBlock("All grants", totals));
  return rows;
}

