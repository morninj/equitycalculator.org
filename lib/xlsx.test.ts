import { expect, test } from "bun:test";
import { sheetsToXlsx } from "./xlsx";
import type { Sheet } from "./export";

// The workbook is a STORE-method (uncompressed) zip, so every part's bytes are
// embedded verbatim. Decode as latin1 (1 byte -> 1 char) so binary zip headers
// and ASCII XML substrings both survive intact for assertion.
function asLatin1(u8: Uint8Array): string {
  return Buffer.from(u8).toString("latin1");
}

test("sheetsToXlsx: emits a zip container with the expected OOXML parts", () => {
  const out = sheetsToXlsx([{ name: "Settings", rows: [["A", "B"]] }]);
  // Local file header magic "PK\x03\x04".
  expect([out[0], out[1], out[2], out[3]]).toEqual([0x50, 0x4b, 0x03, 0x04]);

  const s = asLatin1(out);
  expect(s).toContain("[Content_Types].xml");
  expect(s).toContain("xl/workbook.xml");
  expect(s).toContain("xl/styles.xml");
  expect(s).toContain("xl/worksheets/sheet1.xml");
  // End-of-central-directory signature "PK\x05\x06".
  expect(s).toContain("PK\x05\x06");
});

test("sheetsToXlsx: numbers stay numeric, text becomes inline strings, header bold", () => {
  const sheets: Sheet[] = [
    {
      name: "S",
      rows: [
        ["Label", 5],
        ["x", { value: 1000, fmt: "currency" }],
      ],
    },
  ];
  const s = asLatin1(sheetsToXlsx(sheets));
  expect(s).toContain("<v>5</v>"); // plain numeric cell
  expect(s).toContain("<v>1000</v>"); // formatted numeric keeps the raw value
  expect(s).toContain('t="inlineStr"'); // string cell
  expect(s).toContain('<t xml:space="preserve">Label</t>');
  expect(s).toContain('s="1"'); // header row -> bold style index
  expect(s).toContain('s="2"'); // currency style index
});

test("sheetsToXlsx: XML-escapes cell text", () => {
  const s = asLatin1(sheetsToXlsx([{ name: "S", rows: [["a & <b>"]] }]));
  expect(s).toContain("a &amp; &lt;b&gt;");
});

test("sheetsToXlsx: sanitizes and truncates the worksheet name to 31 chars", () => {
  const longName = "This/Name:Is*Way[Too]Long?And\\Exceeds31Chars";
  const s = asLatin1(sheetsToXlsx([{ name: longName, rows: [["x"]] }]));
  const expected = longName.replace(/[:\\/?*[\]]/g, " ").slice(0, 31);
  expect(s).toContain(`name="${expected}"`);
});

test("sheetsToXlsx: very large numbers are written as plain decimals, not exponential", () => {
  // String(1e21) is "1e+21", which is invalid inside an OOXML <v> element.
  const s = asLatin1(sheetsToXlsx([{ name: "S", rows: [[1e21]] }]));
  expect(s).not.toMatch(/<v>[^<]*[eE][+-]/); // no exponential in any value cell
  expect(s).toContain("<v>1000000000000000000000</v>");
});

test("sheetsToXlsx: one worksheet part per sheet", () => {
  const sheets: Sheet[] = [
    { name: "One", rows: [["a"]] },
    { name: "Two", rows: [["b"]] },
    { name: "Three", rows: [["c"]] },
  ];
  const s = asLatin1(sheetsToXlsx(sheets));
  expect(s).toContain("xl/worksheets/sheet1.xml");
  expect(s).toContain("xl/worksheets/sheet2.xml");
  expect(s).toContain("xl/worksheets/sheet3.xml");
  expect(s).not.toContain("xl/worksheets/sheet4.xml");
});
