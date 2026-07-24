import { expect, test } from "bun:test";
import { confidentialNotice } from "./confidential";

test("the notice names its subject and warns against sharing", () => {
  expect(confidentialNotice("report")).toBe(
    "This report contains highly sensitive and confidential information. Do not share it without company permission."
  );
  expect(confidentialNotice("link")).toContain("This link contains");
});
