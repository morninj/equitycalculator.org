// Minimal, dependency-free .xlsx writer. Turns the Sheet model from ./export
// into a real (binary) OOXML workbook so Excel opens it without the
// "format and extension don't match" warning that plain SpreadsheetML/.xls
// triggers. We only need what this app emits — inline strings, plain numbers,
// and a bold header row — so the OOXML surface stays tiny, and the package is
// zipped with the STORE method (no compression) to avoid pulling in a deflate
// library.

import type { Cell, NumFmt, Sheet } from "./export";

const enc = new TextEncoder();

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Excel worksheet names can't exceed 31 chars or contain : \ / ? * [ ].
function safeSheetName(name: string): string {
  return name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31);
}

// 0-based column index -> spreadsheet column letters (0 -> A, 26 -> AA).
function colName(index: number): string {
  let s = "";
  let i = index + 1;
  while (i > 0) {
    const rem = (i - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

// cellXfs style indices (see STYLES_XML): 0 default, 1 bold header, then one per
// number format. Header cells stay bold regardless of any format.
const FMT_STYLE: Record<NumFmt, number> = {
  currency: 2,
  price: 3,
  percent: 4,
};

// Serialize a number for an OOXML <v>. Default JS stringification switches to
// exponential notation for very large/small magnitudes (e.g. 1e+21), which is
// not a valid decimal for <v> and Excel rejects it — expand those to plain
// decimal while keeping full precision for normal values.
function numToXml(value: number): string {
  const s = String(value);
  if (!s.includes("e") && !s.includes("E")) return s;
  return value.toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: 20,
  });
}

function cellXml(cell: Cell, ref: string, header: boolean): string {
  // Resolve the cell to a numeric value (if any) and a style index.
  let value: number | null = null;
  let styleId = header ? 1 : 0;
  if (typeof cell === "number") {
    if (Number.isFinite(cell)) value = cell;
  } else if (cell != null && typeof cell === "object") {
    if (Number.isFinite(cell.value)) {
      value = cell.value;
      if (!header) styleId = FMT_STYLE[cell.fmt];
    }
  }

  const style = styleId ? ` s="${styleId}"` : "";
  if (value !== null) {
    return `<c r="${ref}"${style}><v>${numToXml(value)}</v></c>`;
  }
  const text = typeof cell === "string" ? cell : "";
  return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(
    text
  )}</t></is></c>`;
}

function worksheetXml(sheet: Sheet): string {
  const rows = sheet.rows
    .map((row, r) => {
      const cells = row
        .map((cell, c) => cellXml(cell, `${colName(c)}${r + 1}`, r === 0))
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rows}</sheetData></worksheet>`
  );
}

// styles.xml. Custom number formats (ids 164+) for currency and percent, two
// fonts (normal + bold), and the cell formats (cellXfs) the sheets reference by
// index: 0 default, 1 bold header, 2 currency, 3 per-share price, 4 percent.
const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="3">' +
  '<numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/>' +
  '<numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00"/>' +
  '<numFmt numFmtId="166" formatCode="0.####%"/>' +
  "</numFmts>" +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
  '<fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";

function contentTypesXml(count: number): string {
  const overrides = Array.from(
    { length: count },
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    overrides +
    "</Types>"
  );
}

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
  "</Relationships>";

function workbookXml(sheets: Sheet[]): string {
  const entries = sheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEscape(safeSheetName(s.name))}" sheetId="${
          i + 1
        }" r:id="rId${i + 1}"/>`
    )
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets>${entries}</sheets></workbook>`
  );
}

// Worksheet rels rId1..rIdN; styles takes the next id after the sheets.
function workbookRels(count: number): string {
  const sheetRels = Array.from(
    { length: count },
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
  ).join("");
  const stylesRel = `<Relationship Id="rId${count + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheetRels +
    stylesRel +
    "</Relationships>"
  );
}

// ---- ZIP (STORE / no compression) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function u16(out: number[], v: number) {
  out.push(v & 0xff, (v >>> 8) & 0xff);
}

function u32(out: number[], v: number) {
  out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}

function pushBytes(out: number[], b: Uint8Array) {
  for (let i = 0; i < b.length; i++) out.push(b[i]);
}

type ZipFile = { name: string; data: Uint8Array };

function zipStore(files: ZipFile[]): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  const central: number[] = [];
  // Fixed DOS timestamp (1980-01-01 00:00) so output is deterministic.
  const dosTime = 0;
  const dosDate = 0x21;

  const meta = files.map((f) => {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const offset = out.length;

    u32(out, 0x04034b50); // local file header signature
    u16(out, 20); // version needed
    u16(out, 0x0800); // flags: UTF-8 filenames
    u16(out, 0); // method: store
    u16(out, dosTime);
    u16(out, dosDate);
    u32(out, crc);
    u32(out, f.data.length); // compressed size
    u32(out, f.data.length); // uncompressed size
    u16(out, nameBytes.length);
    u16(out, 0); // extra length
    pushBytes(out, nameBytes);
    pushBytes(out, f.data);

    return { nameBytes, crc, size: f.data.length, offset };
  });

  const cdStart = out.length;
  for (const m of meta) {
    u32(central, 0x02014b50); // central directory header signature
    u16(central, 20); // version made by
    u16(central, 20); // version needed
    u16(central, 0x0800); // flags: UTF-8
    u16(central, 0); // method: store
    u16(central, dosTime);
    u16(central, dosDate);
    u32(central, m.crc);
    u32(central, m.size);
    u32(central, m.size);
    u16(central, m.nameBytes.length);
    u16(central, 0); // extra length
    u16(central, 0); // comment length
    u16(central, 0); // disk number start
    u16(central, 0); // internal attributes
    u32(central, 0); // external attributes
    u32(central, m.offset);
    pushBytes(central, m.nameBytes);
  }
  const cdSize = central.length;
  pushBytes(out, new Uint8Array(central));

  u32(out, 0x06054b50); // end of central directory signature
  u16(out, 0); // disk number
  u16(out, 0); // disk with central directory
  u16(out, meta.length); // entries on this disk
  u16(out, meta.length); // total entries
  u32(out, cdSize);
  u32(out, cdStart);
  u16(out, 0); // comment length

  return new Uint8Array(out);
}

/**
 * Serialize the sheet model to a binary .xlsx workbook. First row of each sheet
 * is bolded as a header; numbers stay numeric, everything else is an inline
 * string. Returns the raw bytes for the caller to download.
 */
export function sheetsToXlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const files: ZipFile[] = [
    { name: "[Content_Types].xml", data: enc.encode(contentTypesXml(sheets.length)) },
    { name: "_rels/.rels", data: enc.encode(ROOT_RELS) },
    { name: "xl/workbook.xml", data: enc.encode(workbookXml(sheets)) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(workbookRels(sheets.length)) },
    { name: "xl/styles.xml", data: enc.encode(STYLES_XML) },
    ...sheets.map((sheet, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(worksheetXml(sheet)),
    })),
  ];
  return zipStore(files);
}
