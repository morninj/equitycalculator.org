import { expect, test } from "bun:test";
import { EXAMPLE_IMPORT, IMPORT_PROMPT } from "./import-prompt";
import { parseFormState, parseImportedJson } from "./form-state";
import { defaultOptions } from "./grants";

// The whole point of the prompt is that a model copying its example produces
// something we accept. If the schema moves and the example doesn't, this fails
// before a user ever sees a confusing "no grants found".
test("the prompt's example imports cleanly", () => {
  const parsed = parseFormState(JSON.parse(JSON.stringify(EXAMPLE_IMPORT)));
  expect(parsed).not.toBeNull();
  expect(parsed!.grants.map((g) => g.name)).toEqual(["ES-1", "ES-2"]);
  expect(parsed!.grants[1].grantType).toBe("milestone");
  expect(parsed!.options.name).toBe("Alex Rivera");
});

test("the prompt embeds the example verbatim", () => {
  expect(IMPORT_PROMPT).toContain(JSON.stringify(EXAMPLE_IMPORT, null, 2));
});

// Each field name has to appear or a model has no way to produce it.
test("the prompt documents every field the importer reads", () => {
  const fields = [
    "options.name",
    "preferredPricePerShare",
    "fullyDilutedShares",
    "valueMethod",
    "totalShares",
    "strikePrice",
    "grantType",
    "vestingStartDate",
    "vestingCliffMonths",
    "vestingCliffPercent",
    "vestingDurationYears",
    "vestingCadenceValue",
    "vestingCadenceUnit",
    "milestoneDate",
    "cashByYear",
    "dilutionByMultiplier",
    "customMultiplier",
  ];
  for (const field of fields) expect(IMPORT_PROMPT).toContain(field);
});

test("the prompt explains the valuation shortcut for a missing price", () => {
  expect(IMPORT_PROMPT).toContain("options.companyValuation");
  expect(IMPORT_PROMPT).toContain("any two determine the third");
});

test("the prompt names every accepted enum value", () => {
  for (const value of [
    "net-strike",
    "preferred-only",
    "time-based",
    "milestone",
    "months",
    "quarters",
    "years",
  ]) {
    expect(IMPORT_PROMPT).toContain(value);
  }
});

test("the prompt tells the user where to get a Carta export", () => {
  expect(IMPORT_PROMPT).toContain("stakeholder ownership report");
});

// A model that fills gaps with plausible figures produces valuations that look
// right and aren't, which is worse than a field the user can see is missing.
test("the prompt never offers a fallback value for a missing field", () => {
  expect(IMPORT_PROMPT).not.toMatch(/\bDefault "/);
  expect(IMPORT_PROMPT).toContain("NEVER invent a value");
  expect(IMPORT_PROMPT).toContain("leave that field out of the JSON entirely");
});

test("the prompt's example avoids the app's own default values", () => {
  // Copying the example instead of reading the source should be obvious, not
  // indistinguishable from a real import.
  const { options } = EXAMPLE_IMPORT.inputs;
  expect(options.preferredPricePerShare).not.toBe(
    defaultOptions.preferredPricePerShare
  );
  expect(options.fullyDilutedShares).not.toBe(defaultOptions.fullyDilutedShares);
});

// The parser has to tolerate what the "omit it" instruction produces.
test("a grant with only the fields its source contained still imports", () => {
  const sparse = {
    version: 1,
    inputs: {
      options: { name: "Sparse Person" },
      grants: [{ name: "ES-1", totalShares: "12000" }],
    },
  };
  const result = parseImportedJson(JSON.stringify(sparse));
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.state.grants[0].totalShares).toBe("12000");
    expect(result.state.options.preferredPricePerShare).toBe(
      defaultOptions.preferredPricePerShare
    );
  }
});

// What a user actually pastes: a model's reply, fence and commentary included.
test("a fenced LLM reply imports", () => {
  const reply = [
    "Here's the JSON for your two grants:",
    "",
    "```json",
    JSON.stringify(EXAMPLE_IMPORT, null, 2),
    "```",
    "",
    "Assumptions:",
    "- preferredPricePerShare defaulted to 5.00; your export didn't include it.",
  ].join("\n");
  const result = parseImportedJson(reply);
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.state.grants).toHaveLength(2);
});
