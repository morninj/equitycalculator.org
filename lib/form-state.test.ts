import { expect, test } from "bun:test";
import {
  DEFAULT_CUSTOM_MULTIPLIER,
  decodeStateQuery,
  defaultFormState,
  encodeStateQuery,
  EXPORT_FORMAT_VERSION,
  extractJsonText,
  missingSettings,
  parseFormState,
  parseImportedJson,
} from "./form-state";
import { defaultOptions, makeGrant } from "./grants";

// A filled-in state that exercises every field, standing in for a real export.
const populated = {
  options: {
    name: "Jane Doe",
    preferredPricePerShare: "7.25",
    fullyDilutedShares: "12500000",
    valueMethod: "preferred-only" as const,
  },
  grants: [
    { ...makeGrant("ES-1"), totalShares: "80000", vestingStartDate: "2024-01-15" },
  ],
  cashByYear: { "2024": "150000" },
  dilutionByMultiplier: { "10": "12.5" },
  customMultiplier: "75",
};

test("parseFormState round-trips a state through JSON", () => {
  const parsed = parseFormState(JSON.parse(JSON.stringify(populated)));
  expect(parsed).not.toBeNull();
  // Ids are ephemeral React keys reassigned on hydrate; everything else survives.
  expect({ ...parsed!, grants: parsed!.grants.map(({ id, ...g }) => g) }).toEqual({
    ...populated,
    grants: populated.grants.map(({ id, ...g }) => g),
  });
});

test("parseFormState unwraps the `inputs` block of an exported file", () => {
  const file = {
    version: EXPORT_FORMAT_VERSION,
    inputs: populated,
    calculated: { companyValuation: 90625000 },
  };
  const parsed = parseFormState(JSON.parse(JSON.stringify(file)));
  expect(parsed?.options.name).toBe("Jane Doe");
  expect(parsed?.grants[0].totalShares).toBe("80000");
  expect(parsed?.customMultiplier).toBe("75");
});

test("parseFormState fills missing options and maps from the defaults", () => {
  const parsed = parseFormState({ grants: [{ name: "ES-9" }] });
  expect(parsed?.options).toEqual(defaultOptions);
  expect(parsed?.cashByYear).toEqual({});
  expect(parsed?.dilutionByMultiplier).toEqual({});
  expect(parsed?.customMultiplier).toBe(DEFAULT_CUSTOM_MULTIPLIER);
  expect(parsed?.grants[0].name).toBe("ES-9");
  // Unspecified grant fields come from the new-grant defaults.
  expect(parsed?.grants[0].vestingDurationYears).toBe("4");
});

test("parseFormState rejects input with no usable grants", () => {
  expect(parseFormState({ grants: [] })).toBeNull();
  expect(parseFormState({ options: defaultOptions })).toBeNull();
  expect(parseFormState({ inputs: { grants: [] } })).toBeNull();
  expect(parseFormState(null)).toBeNull();
  expect(parseFormState("nope")).toBeNull();
  expect(parseFormState([1, 2, 3])).toBeNull();
});

test("parseFormState coerces hand-written numbers to strings", () => {
  const parsed = parseFormState({
    options: { preferredPricePerShare: 5, fullyDilutedShares: 10000000 },
    grants: [{ name: "ES-1", totalShares: 50000, strikePrice: 1 }],
    cashByYear: { "2024": 150000 },
    dilutionByMultiplier: { "10": 12.5 },
    customMultiplier: 30,
  });
  expect(parsed?.options.preferredPricePerShare).toBe("5");
  expect(parsed?.grants[0].totalShares).toBe("50000");
  expect(parsed?.grants[0].strikePrice).toBe("1");
  expect(parsed?.cashByYear["2024"]).toBe("150000");
  expect(parsed?.dilutionByMultiplier["10"]).toBe("12.5");
  expect(parsed?.customMultiplier).toBe("30");
});

test("parseFormState drops map entries that can't be strings", () => {
  const parsed = parseFormState({
    grants: [{ name: "ES-1" }],
    cashByYear: { "2024": null, "2025": "1000" },
    dilutionByMultiplier: "not-a-map",
  });
  expect(parsed?.cashByYear).toEqual({ "2025": "1000" });
  expect(parsed?.dilutionByMultiplier).toEqual({});
});

test("parseFormState falls back on unrecognized enum values", () => {
  const parsed = parseFormState({
    options: { valueMethod: "made-up" },
    grants: [{ name: "ES-1", grantType: "bogus", vestingCadenceUnit: "fortnights" }],
  });
  expect(parsed?.options.valueMethod).toBe(defaultOptions.valueMethod);
  expect(parsed?.grants[0].grantType).toBe("time-based");
  expect(parsed?.grants[0].vestingCadenceUnit).toBe("months");
});

test("parseFormState assigns each imported grant a distinct id", () => {
  const parsed = parseFormState({
    grants: [{ name: "ES-1" }, { name: "ES-2" }, { name: "ES-3" }],
  });
  const ids = parsed!.grants.map((g) => g.id);
  expect(new Set(ids).size).toBe(3);
});

test("parseImportedJson accepts a file the exporter would produce", () => {
  const file = JSON.stringify({
    version: EXPORT_FORMAT_VERSION,
    inputs: populated,
    calculated: {},
  });
  const result = parseImportedJson(file);
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.state.options.name).toBe("Jane Doe");
});

test("a valuation and share count stand in for a missing price per share", () => {
  const parsed = parseFormState({
    options: { companyValuation: "1000000", fullyDilutedShares: "500000" },
    grants: [{ name: "ES-1" }],
  });
  expect(parsed?.options.preferredPricePerShare).toBe("2");
});

test("an explicit price per share wins over one implied by a valuation", () => {
  const parsed = parseFormState({
    options: {
      preferredPricePerShare: "3.50",
      companyValuation: "1000000",
      fullyDilutedShares: "500000",
    },
    grants: [{ name: "ES-1" }],
  });
  expect(parsed?.options.preferredPricePerShare).toBe("3.50");
});

test("an unusable valuation or share count doesn't produce a price", () => {
  for (const options of [
    { companyValuation: "0", fullyDilutedShares: "500000" },
    { companyValuation: "1000000", fullyDilutedShares: "0" },
    { companyValuation: "$1.2M", fullyDilutedShares: "500000" },
    { companyValuation: "1000000" },
  ]) {
    const parsed = parseFormState({ options, grants: [{ name: "ES-1" }] });
    expect(parsed?.options.preferredPricePerShare).toBe(
      defaultOptions.preferredPricePerShare
    );
  }
});

test("missingSettings reports the settings a file didn't pin down", () => {
  const grants = [{ name: "ES-1" }];
  expect(missingSettings({ grants })).toEqual([
    "preferredPricePerShare",
    "fullyDilutedShares",
  ]);
  expect(
    missingSettings({ options: { preferredPricePerShare: "5" }, grants })
  ).toEqual(["fullyDilutedShares"]);
  expect(
    missingSettings({ options: { fullyDilutedShares: "100" }, grants })
  ).toEqual(["preferredPricePerShare"]);
  expect(
    missingSettings({
      options: { preferredPricePerShare: "5", fullyDilutedShares: "100" },
      grants,
    })
  ).toEqual([]);
});

test("missingSettings counts a derivable price as supplied", () => {
  expect(
    missingSettings({
      inputs: {
        options: { companyValuation: "1000000", fullyDilutedShares: "500000" },
        grants: [{ name: "ES-1" }],
      },
    })
  ).toEqual([]);
});

test("parseImportedJson reports missing settings alongside the state", () => {
  const result = parseImportedJson(
    JSON.stringify({ inputs: { grants: [{ name: "ES-1" }] } })
  );
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.missing).toEqual([
      "preferredPricePerShare",
      "fullyDilutedShares",
    ]);
  }
});

test("a complete export reports nothing missing", () => {
  const result = parseImportedJson(JSON.stringify({ inputs: populated }));
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.missing).toEqual([]);
});

test("parseImportedJson accepts a pre-versioning export", () => {
  const result = parseImportedJson(JSON.stringify({ inputs: populated }));
  expect(result.ok).toBe(true);
});

test("parseImportedJson reports unparseable JSON", () => {
  const result = parseImportedJson("{ not json");
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("valid JSON");
});

test("parseImportedJson reports empty input separately", () => {
  const result = parseImportedJson("   \n  ");
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("nothing to import");
});

test("extractJsonText pulls JSON out of a fenced reply", () => {
  const body = '{\n  "grants": []\n}';
  expect(extractJsonText("Sure!\n\n```json\n" + body + "\n```\n\nEnjoy.")).toBe(
    body
  );
  // An unlabelled fence is just as common as a ```json one.
  expect(extractJsonText("```\n" + body + "\n```")).toBe(body);
});

test("extractJsonText leaves unfenced text alone apart from trimming", () => {
  expect(extractJsonText('\n  {"grants": []}  \n')).toBe('{"grants": []}');
});

test("extractJsonText takes the first fence when a reply has several", () => {
  const reply = '```json\n{"a": 1}\n```\nand also\n```json\n{"b": 2}\n```';
  expect(extractJsonText(reply)).toBe('{"a": 1}');
});

test("parseImportedJson refuses a file from a newer format version", () => {
  const result = parseImportedJson(
    JSON.stringify({ version: EXPORT_FORMAT_VERSION + 1, inputs: populated })
  );
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("newer version");
});

test("parseImportedJson reports JSON that isn't calculator data", () => {
  const result = parseImportedJson(JSON.stringify({ hello: "world" }));
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("no grants found");
});

test("a share link round-trips the whole state", () => {
  const query = encodeStateQuery(populated as never);
  const restored = decodeStateQuery(`?${query}`);
  expect(restored).not.toBeNull();
  expect(restored!.options).toEqual(populated.options);
  expect(restored!.cashByYear).toEqual(populated.cashByYear);
  expect(restored!.dilutionByMultiplier).toEqual(populated.dilutionByMultiplier);
  expect(restored!.customMultiplier).toBe(populated.customMultiplier);
  expect(restored!.grants.map((g) => g.name)).toEqual(["ES-1"]);
});

test("encodeStateQuery escapes the state so the link survives a URL", () => {
  const query = encodeStateQuery({
    ...defaultFormState,
    options: { ...defaultFormState.options, name: "Ampersand & Hash #1" },
  });
  expect(query).not.toContain("&&");
  expect(decodeStateQuery(`?${query}`)?.options.name).toBe("Ampersand & Hash #1");
});

test("decodeStateQuery ignores a missing or unusable param", () => {
  expect(decodeStateQuery("")).toBeNull();
  expect(decodeStateQuery("?other=1")).toBeNull();
  expect(decodeStateQuery("?s=not-json")).toBeNull();
  expect(decodeStateQuery("?s=%7B%7D")).toBeNull();
});

test("the default form state is itself importable", () => {
  const result = parseImportedJson(JSON.stringify({ inputs: defaultFormState }));
  expect(result.ok).toBe(true);
});
