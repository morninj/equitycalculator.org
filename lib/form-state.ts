// The calculator's editable state — everything the user types — plus the
// parsing that rebuilds it from untrusted JSON.
//
// The same shape travels three ways: mirrored into the `?s=` query param (a
// shareable URL), written as the `inputs` block of the JSON export, and read
// back by the JSON importer. All three land here so a file, a link, and the
// live form can never drift apart.

import {
  defaultOptions,
  type Grant,
  hydrateGrant,
  isValueMethod,
  makeGrant,
  type Options,
} from "@/lib/grants";

// Default multiplier for the editable custom (rightmost) hypothetical column.
export const DEFAULT_CUSTOM_MULTIPLIER = "50";

export type FormState = {
  options: Options;
  grants: Grant[];
  // Editable cash compensation per calendar year (keyed by year); missing
  // years default to DEFAULT_CASH.
  cashByYear: Record<string, string>;
  // Editable dilution percentage per hypothetical column (keyed by multiplier);
  // missing columns default to DEFAULT_DILUTION.
  dilutionByMultiplier: Record<string, string>;
  // Multiplier for the editable custom (rightmost) hypothetical column.
  customMultiplier: string;
};

export const defaultFormState: FormState = {
  options: defaultOptions,
  grants: [makeGrant("ES-1")],
  cashByYear: {},
  dilutionByMultiplier: {},
  customMultiplier: DEFAULT_CUSTOM_MULTIPLIER,
};

// Bumped only when the export's shape changes incompatibly. Stamped into every
// exported file so a file from a future build can be rejected with a clear
// message instead of importing halfway. Files with no version are pre-versioning
// exports, which are compatible.
export const EXPORT_FORMAT_VERSION = 1;

// Both editable maps are string-keyed and string-valued (their values are bound
// to text inputs). Values that can't be a string are dropped rather than
// defaulted, since the consumers already fall back per missing key.
function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === "string") out[key] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[key] = String(v);
  }
  return out;
}

// Unwrap a whole exported file to the state it carries, or pass a bare state
// object straight through. Both readers below go via this, so the two wrapper
// shapes are only understood in one place.
function readSource(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const outer = raw as Record<string, unknown>;
  return (
    outer.inputs && typeof outer.inputs === "object" ? outer.inputs : outer
  ) as Record<string, unknown>;
}

// Pull the options object out of a state object.
function readOptions(source: Record<string, unknown>): Record<string, unknown> {
  return (
    source.options && typeof source.options === "object" ? source.options : {}
  ) as Record<string, unknown>;
}

// A finite, positive number from a string or number field, else null. Used for
// the valuation math, where a zero or a stray "$1.2M" has to be rejected rather
// than silently become 0 and poison the division.
function positiveNumber(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Preferred price per share back-solved from a company valuation, when the file
 * gave a valuation and a share count but no price. The form treats price and
 * share count as the two independent inputs and derives the valuation from
 * them, so any two of the three pin down the third — and a cap-table export or
 * a funding announcement carries the valuation far more often than it carries a
 * preferred price. Returns null when the price was supplied directly (it wins)
 * or when there isn't enough to compute one.
 */
function derivedPricePerShare(
  options: Record<string, unknown>
): string | null {
  if (options.preferredPricePerShare != null) return null;
  const valuation = positiveNumber(options.companyValuation);
  const shares = positiveNumber(options.fullyDilutedShares);
  if (valuation === null || shares === null) return null;
  return String(valuation / shares);
}

/**
 * Which of the two independent settings a file didn't pin down. The form fills
 * these from its own defaults when they're absent, which look like real figures
 * — so the caller flags them for the user instead of letting a placeholder
 * price quietly drive every valuation on the page.
 */
export function missingSettings(raw: unknown): SettingKey[] {
  const source = readSource(raw);
  if (!source) return [];
  const options = readOptions(source);

  const missing: SettingKey[] = [];
  if (
    options.preferredPricePerShare == null &&
    derivedPricePerShare(options) === null
  ) {
    missing.push("preferredPricePerShare");
  }
  if (options.fullyDilutedShares == null) missing.push("fullyDilutedShares");
  return missing;
}

/**
 * Rebuild a complete FormState from arbitrary parsed JSON, or null if it can't
 * be one. Accepts either a bare state object (what the URL carries) or a whole
 * exported file with the state under `inputs` — the export's `calculated` block
 * is ignored, since every figure in it is recomputed from these inputs.
 *
 * At least one grant is required: a file with no grants has nothing to
 * calculate, and silently substituting a default grant would look like the
 * import succeeded.
 */
export function parseFormState(raw: unknown): FormState | null {
  const source = readSource(raw);
  if (!source) return null;

  if (!Array.isArray(source.grants) || source.grants.length === 0) return null;
  const grants = source.grants.map(hydrateGrant);

  const options = readOptions(source);

  return {
    options: {
      name: String(options.name ?? defaultOptions.name),
      preferredPricePerShare:
        derivedPricePerShare(options) ??
        String(
          options.preferredPricePerShare ??
            defaultOptions.preferredPricePerShare
        ),
      fullyDilutedShares: String(
        options.fullyDilutedShares ?? defaultOptions.fullyDilutedShares
      ),
      valueMethod: isValueMethod(options.valueMethod)
        ? options.valueMethod
        : defaultOptions.valueMethod,
    },
    grants,
    cashByYear: stringRecord(source.cashByYear),
    dilutionByMultiplier: stringRecord(source.dilutionByMultiplier),
    customMultiplier: String(
      source.customMultiplier ?? DEFAULT_CUSTOM_MULTIPLIER
    ),
  };
}

// The whole form state rides in this query-string param when the user asks for
// a share link. Reading it back is how an incoming link is restored.
export const STATE_QS_KEY = "s";

/** The query string ("s=...") carrying a full state, for a share link. */
export function encodeStateQuery(state: FormState): string {
  const params = new URLSearchParams();
  params.set(STATE_QS_KEY, JSON.stringify(state));
  return params.toString();
}

/** The state carried by a `?s=` query string, or null if there isn't a usable one. */
export function decodeStateQuery(search: string): FormState | null {
  try {
    const raw = new URLSearchParams(search).get(STATE_QS_KEY);
    if (!raw) return null;
    return parseFormState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export type SettingKey = "preferredPricePerShare" | "fullyDilutedShares";

export type ImportResult =
  | { ok: true; state: FormState; missing: SettingKey[] }
  | { ok: false; error: string };

// What arrives from a paste is usually an LLM reply, not a bare file: a fenced
// ```json block with commentary around it. Pull the first fenced block out when
// there is one; otherwise fall back to the trimmed text, which covers a plain
// file and a paste of nothing but JSON.
export function extractJsonText(text: string): string {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(text);
  return (fenced ? fenced[1] : text).trim();
}

/**
 * Parse the text of an uploaded file into form state, with a message the UI can
 * show verbatim when it doesn't work out. Kept DOM-free so the whole import path
 * is testable without a browser; the caller only reads the file and applies the
 * result.
 */
export function parseImportedJson(text: string): ImportResult {
  const json = extractJsonText(text);
  if (!json) {
    return { ok: false, error: "There's nothing to import yet." };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return {
      ok: false,
      error:
        "That isn't valid JSON. Paste the whole JSON block your assistant produced, including the outer { and }.",
    };
  }

  const version =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>).version
      : undefined;
  if (typeof version === "number" && version > EXPORT_FORMAT_VERSION) {
    return {
      ok: false,
      error: `That file was exported by a newer version of this calculator (format ${version}). Reload the page and try again.`,
    };
  }

  const state = parseFormState(raw);
  if (!state) {
    return {
      ok: false,
      error:
        "That file doesn't look like exported calculator data — no grants found.",
    };
  }
  return { ok: true, state, missing: missingSettings(raw) };
}
