import { expect, test } from "bun:test";
import {
  formatCompact,
  formatPercent,
  formatShares,
  formatValue,
  groupDigits,
  stripDigits,
} from "./format";

test("formatPercent shows zero and round numbers without trailing decimals", () => {
  expect(formatPercent(0)).toBe("0%");
  expect(formatPercent(1)).toBe("100%");
  expect(formatPercent(0.02)).toBe("2%");
});

test("formatPercent keeps up to four decimals for small stakes", () => {
  expect(formatPercent(0.005)).toBe("0.5%");
  // Tiny fraction: 0.000417 → 0.0417% (four decimal places preserved).
  expect(formatPercent(0.000417)).toBe("0.0417%");
  expect(formatPercent(0.0417)).toBe("4.17%");
});

test("formatPercent rounds to four decimal places", () => {
  // 12.3456% has exactly four decimals and survives.
  expect(formatPercent(0.123456)).toBe("12.3456%");
  // 12.34565% rounds at the fourth decimal.
  expect(formatPercent(0.1234565)).toBe("12.3457%");
});

test("formatPercent handles negatives", () => {
  expect(formatPercent(-0.05)).toBe("-5%");
});

test("stripDigits removes everything but digits", () => {
  expect(stripDigits("")).toBe("");
  expect(stripDigits("abc")).toBe("");
  expect(stripDigits("$1,234.56")).toBe("123456");
  expect(stripDigits("50000")).toBe("50000");
  // Leading zeros are preserved (raw digit string, not a number).
  expect(stripDigits("007")).toBe("007");
});

test("groupDigits comma-groups a raw digit string, empty stays empty", () => {
  expect(groupDigits("")).toBe("");
  expect(groupDigits("abc")).toBe("");
  expect(groupDigits("1234567")).toBe("1,234,567");
  // Non-digits are stripped first, then grouped.
  expect(groupDigits("$1,234")).toBe("1,234");
  expect(groupDigits("50000")).toBe("50,000");
});

test("formatValue renders whole-dollar USD currency", () => {
  expect(formatValue(0)).toBe("$0");
  expect(formatValue(1000000)).toBe("$1,000,000");
  // Cents round to the nearest dollar.
  expect(formatValue(1234.56)).toBe("$1,235");
  expect(formatValue(999.99)).toBe("$1,000");
  expect(formatValue(-2500.4)).toBe("-$2,500");
});

test("formatShares rounds and comma-groups share counts", () => {
  expect(formatShares(0)).toBe("0");
  expect(formatShares(1234)).toBe("1,234");
  expect(formatShares(49999.6)).toBe("50,000");
  expect(formatShares(1000000)).toBe("1,000,000");
});

test("formatCompact renders compact currency for tight labels", () => {
  expect(formatCompact(0)).toBe("$0");
  expect(formatCompact(999)).toBe("$999");
  expect(formatCompact(1000)).toBe("$1K");
  expect(formatCompact(250000)).toBe("$250K");
  expect(formatCompact(1200000)).toBe("$1.2M");
  expect(formatCompact(1500000000)).toBe("$1.5B");
});
