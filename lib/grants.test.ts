import { expect, test } from "bun:test";
import { formatCadence } from "./grants";

test("formatCadence reads as an adverb when the cadence is one unit", () => {
  expect(formatCadence("1", "months")).toBe("Monthly");
  expect(formatCadence("1", "quarters")).toBe("Quarterly");
  expect(formatCadence("1", "years")).toBe("Yearly");
});

test("formatCadence spells out multi-unit intervals", () => {
  expect(formatCadence("3", "months")).toBe("Every 3 months");
  expect(formatCadence("2", "quarters")).toBe("Every 2 quarters");
});

test("formatCadence falls back to a dash for a missing or invalid cadence", () => {
  expect(formatCadence("", "months")).toBe("—");
  expect(formatCadence("0", "months")).toBe("—");
  expect(formatCadence("-1", "months")).toBe("—");
  expect(formatCadence("abc", "months")).toBe("—");
});
