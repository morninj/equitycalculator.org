import { test, expect } from "bun:test";
import {
  calc,
  thresholds,
  validateState,
  commonPerShareAt,
  type CalcState,
  type CompanyFacts,
} from "./equity-calc";

// Reference company: 10M fully diluted, 4M preferred, $20M raised at $5.00/share.
// N_common = 6M. P = $20M. Crossover (preferred converts) at E = P*N_fd/N_pref = $50M.
const company: CompanyFacts = {
  fullyDilutedShares: 10_000_000,
  preferredShares: 4_000_000,
  preferredInvestedCapital: 20_000_000,
  preferenceMultiple: 1,
  lastPreferredPps: 5,
  lastRoundValuation: 50_000_000,
  futureDilutionPct: 0,
};
const grant = { shares: 10_000, strike: 1, vestedPct: 1 };
const state: CalcState = { company, grants: [grant] };

test("exit below the pref floor → every option is worth $0", () => {
  const r = calc(state, 10_000_000); // E < P
  expect(r.preferredConverts).toBe(false);
  expect(r.commonPerShare).toBe(0);
  expect(r.totalNetValue).toBe(0);
});

test("exit exactly at the pref floor → $0, no NaN", () => {
  const r = calc(state, 20_000_000); // E == P
  expect(Number.isNaN(r.totalNetValue)).toBe(false);
  expect(r.totalNetValue).toBe(0);
});

test("mid exit: preferred does not convert, common = (E-P)/N_common", () => {
  const r = calc(state, 50_000_000);
  expect(r.preferredConverts).toBe(false);
  expect(r.commonPerShare).toBeCloseTo(5, 6); // (50M-20M)/6M
  expect(r.totalNetValue).toBeCloseTo(40_000, 6); // 10k*(5-1)
});

test("high exit: preferred converts, common = E/N_fd", () => {
  const r = calc(state, 100_000_000);
  expect(r.preferredConverts).toBe(true);
  expect(r.commonPerShare).toBeCloseTo(10, 6); // 100M/10M
  expect(r.totalNetValue).toBeCloseTo(90_000, 6); // 10k*(10-1)
});

test("the two branches are continuous at the conversion crossover", () => {
  const justBelow = commonPerShareAt(company, 49_999_990);
  const justAbove = commonPerShareAt(company, 50_000_010);
  expect(justBelow.perShare).toBeCloseTo(justAbove.perShare, 2);
});

test("underwater strike → $0, never negative", () => {
  const s: CalcState = { company, grants: [{ shares: 10_000, strike: 20, vestedPct: 1 }] };
  const r = calc(s, 50_000_000); // common $5/share < $20 strike
  expect(r.totalNetValue).toBe(0);
  expect(r.grants[0].netValue).toBeGreaterThanOrEqual(0);
});

test("multiple grants each apply their own strike and vested %", () => {
  const s: CalcState = {
    company,
    grants: [
      { shares: 10_000, strike: 1, vestedPct: 1 },
      { shares: 10_000, strike: 1, vestedPct: 0.5 },
    ],
  };
  const r = calc(s, 50_000_000); // common $5/share
  expect(r.grants[0].netValue).toBeCloseTo(40_000, 6);
  expect(r.grants[1].netValue).toBeCloseTo(20_000, 6); // half vested
  expect(r.totalNetValue).toBeCloseTo(60_000, 6);
});

test("future dilution applies once as an ownership haircut", () => {
  const c2 = { ...company, futureDilutionPct: 0.5 };
  const r = calc({ company: c2, grants: [grant] }, 50_000_000); // effective $2.5/share
  expect(r.totalNetValue).toBeCloseTo(15_000, 6); // 10k*(2.5-1)
});

test("pref floor and option breakeven are DISTINCT values", () => {
  const t = thresholds(state);
  expect(t.prefFloor).toBe(20_000_000); // E = P
  expect(t.optionBreakeven).toBeCloseTo(26_000_000, 6); // P + strike*N_common = 20M + 1*6M
  // at the breakeven, net value is ~0
  expect(calc(state, 26_000_000).totalNetValue).toBeCloseTo(0, 4);
});

test("validateState hard-rejects divide-by-zero shapes", () => {
  expect(
    validateState({ company: { ...company, fullyDilutedShares: 0 }, grants: [grant] }).errors.length,
  ).toBeGreaterThan(0);
  expect(
    validateState({ company: { ...company, preferredShares: 10_000_000 }, grants: [grant] }).errors.length,
  ).toBeGreaterThan(0);
});

test("validateState warns on implied-PPS mismatch but still computes", () => {
  const c2 = { ...company, preferredInvestedCapital: 40_000_000 }; // implied $10 vs stated $5
  const v = validateState({ company: c2, grants: [grant] });
  expect(v.errors.length).toBe(0);
  expect(v.warnings.some((w) => w.includes("preferred price"))).toBe(true);
});
