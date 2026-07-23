import { expect, test } from "bun:test";
import { defaultOptions } from "./grants";
import { parseSavedSettings } from "./saved-settings";

test("parseSavedSettings round-trips a complete record", () => {
  const settings = {
    preferredPricePerShare: "7.25",
    fullyDilutedShares: "12500000",
    valueMethod: "preferred-only" as const,
  };
  expect(parseSavedSettings(JSON.parse(JSON.stringify(settings)))).toEqual(
    settings
  );
});

test("parseSavedSettings fills missing fields from the defaults", () => {
  expect(parseSavedSettings({ preferredPricePerShare: "3" })).toEqual({
    preferredPricePerShare: "3",
    fullyDilutedShares: defaultOptions.fullyDilutedShares,
    valueMethod: defaultOptions.valueMethod,
  });
});

test("parseSavedSettings rejects an unknown value method", () => {
  const parsed = parseSavedSettings({ valueMethod: "made-up" });
  expect(parsed?.valueMethod).toBe(defaultOptions.valueMethod);
});

test("parseSavedSettings coerces numeric fields to strings", () => {
  const parsed = parseSavedSettings({
    preferredPricePerShare: 5,
    fullyDilutedShares: 10000000,
  });
  expect(parsed?.preferredPricePerShare).toBe("5");
  expect(parsed?.fullyDilutedShares).toBe("10000000");
});

test("parseSavedSettings returns null for non-objects", () => {
  expect(parseSavedSettings(null)).toBeNull();
  expect(parseSavedSettings("nope")).toBeNull();
});
