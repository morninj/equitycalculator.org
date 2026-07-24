// Grant/options model shared by the form and the per-grant editor.

export type CadenceUnit = "months" | "quarters" | "years";

export const CADENCE_UNIT_MONTHS: Record<CadenceUnit, number> = {
  months: 1,
  quarters: 3,
  years: 12,
};

// Plain-language label for a vesting cadence. A cadence of one unit reads as an
// adverb ("Monthly"); anything else spells out the interval ("Every 3 months").
const CADENCE_ADVERB: Record<CadenceUnit, string> = {
  months: "Monthly",
  quarters: "Quarterly",
  years: "Yearly",
};

export function formatCadence(value: string, unit: CadenceUnit): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n === 1) return CADENCE_ADVERB[unit];
  return `Every ${n} ${unit}`;
}

// Plain-language label for a vesting duration ("4 years", "1 year").
export function formatDuration(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `${n} ${n === 1 ? "year" : "years"}`;
}

export type GrantType = "time-based" | "milestone";

export function isGrantType(v: unknown): v is GrantType {
  return v === "time-based" || v === "milestone";
}

export function isCadenceUnit(v: unknown): v is CadenceUnit {
  return v === "months" || v === "quarters" || v === "years";
}

export type Grant = {
  id: string;
  name: string;
  totalShares: string;
  strikePrice: string;
  grantType: GrantType;
  // Time-based fields.
  vestingStartDate: string;
  vestingCliffMonths: string;
  vestingCliffPercent: string;
  vestingDurationYears: string;
  vestingCadenceValue: string;
  vestingCadenceUnit: CadenceUnit;
  // Milestone field.
  milestoneDate: string;
};

// How a grant's dollar value is calculated:
//  - "net-strike": shares x (preferred PPS - strike price)  [default]
//  - "preferred-only": shares x preferred PPS (ignores the strike price)
export type ValueMethod = "net-strike" | "preferred-only";

export function isValueMethod(v: unknown): v is ValueMethod {
  return v === "net-strike" || v === "preferred-only";
}

// Global company terms, shared across all grants — not tied to any one grant.
export type Options = {
  name: string;
  preferredPricePerShare: string;
  // Total fully diluted share count for the company — used as the denominator
  // for ownership math.
  fullyDilutedShares: string;
  // Methodology for converting vested shares into a dollar value.
  valueMethod: ValueMethod;
};

export const defaultOptions: Options = {
  name: "",
  preferredPricePerShare: "5.00",
  fullyDilutedShares: "10000000",
  valueMethod: "net-strike",
};

// Today's date as "YYYY-MM-DD" in the user's local timezone.
export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Stable ids for React keys. Deterministic at module load so the initial
// server and client renders agree; increments only for grants added later.
let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `g${idCounter}`;
}

// A fresh grant with the given name. Dates default to `date` (pass "" for the
// initial render to avoid a hydration mismatch, then fill with today on mount).
export function makeGrant(name: string, date = ""): Grant {
  return {
    id: nextId(),
    name,
    totalShares: "50000",
    strikePrice: "1.00",
    grantType: "time-based",
    vestingStartDate: date,
    vestingCliffMonths: "12",
    vestingCliffPercent: "25",
    vestingDurationYears: "4",
    vestingCadenceValue: "1",
    vestingCadenceUnit: "months",
    milestoneDate: date,
  };
}

// Every editable grant field is a string (they're all bound to inputs), so a
// number from hand-written JSON is accepted and coerced; anything else — null,
// an object, a boolean — falls back to the default for that field.
function str(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

// Rebuild a grant from persisted/partial/untrusted data, filling any missing or
// unusable field from the defaults and assigning a fresh id (ids are ephemeral
// React keys). Input is `unknown` because it can come from a shared URL or an
// imported file, not just from our own serializer.
export function hydrateGrant(data: unknown): Grant {
  const d = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const base = makeGrant(typeof d.name === "string" ? d.name : "ES-1");
  return {
    ...base,
    totalShares: str(d.totalShares, base.totalShares),
    strikePrice: str(d.strikePrice, base.strikePrice),
    // The two enums are validated rather than coerced: an unrecognized cadence
    // unit would otherwise reach the schedule math as NaN months.
    grantType: isGrantType(d.grantType) ? d.grantType : base.grantType,
    vestingStartDate: str(d.vestingStartDate, base.vestingStartDate),
    vestingCliffMonths: str(d.vestingCliffMonths, base.vestingCliffMonths),
    vestingCliffPercent: str(d.vestingCliffPercent, base.vestingCliffPercent),
    vestingDurationYears: str(d.vestingDurationYears, base.vestingDurationYears),
    vestingCadenceValue: str(d.vestingCadenceValue, base.vestingCadenceValue),
    vestingCadenceUnit: isCadenceUnit(d.vestingCadenceUnit)
      ? d.vestingCadenceUnit
      : base.vestingCadenceUnit,
    milestoneDate: str(d.milestoneDate, base.milestoneDate),
  };
}
