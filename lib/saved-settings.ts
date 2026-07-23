// Opt-in persistence of the company-wide settings to localStorage, so a
// returning visitor doesn't have to retype the same company terms every time.
//
// Only the three independent fields are stored — the company post-money
// valuation shown in the form is derived (preferred PPS x fully diluted
// shares), so restoring those two restores the valuation exactly.
//
// The presence of the key IS the opt-in: no key means the feature is off,
// which keeps it off by default with nothing written until the user asks.

import { defaultOptions, isValueMethod, type Options } from "@/lib/grants";

export const SAVED_SETTINGS_KEY = "equity-calc:saved-settings";

export type SavedSettings = Pick<
  Options,
  "preferredPricePerShare" | "fullyDilutedShares" | "valueMethod"
>;

// Coerce arbitrary parsed JSON into a complete SavedSettings, falling back to
// the defaults field by field so a partial or hand-edited record still loads.
export function parseSavedSettings(raw: unknown): SavedSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  return {
    preferredPricePerShare: String(
      obj.preferredPricePerShare ?? defaultOptions.preferredPricePerShare
    ),
    fullyDilutedShares: String(
      obj.fullyDilutedShares ?? defaultOptions.fullyDilutedShares
    ),
    valueMethod: isValueMethod(obj.valueMethod)
      ? obj.valueMethod
      : defaultOptions.valueMethod,
  };
}

// Every call is wrapped: localStorage throws in private-mode Safari and when a
// browser blocks storage entirely. Persistence is a convenience, so failing to
// read or write it should never break the calculator.

export function loadSavedSettings(): SavedSettings | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SETTINGS_KEY);
    if (!raw) return null;
    return parseSavedSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeSavedSettings(settings: SavedSettings): void {
  try {
    window.localStorage.setItem(SAVED_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable or full — nothing to do.
  }
}

export function clearSavedSettings(): void {
  try {
    window.localStorage.removeItem(SAVED_SETTINGS_KEY);
  } catch {
    // Storage unavailable — nothing to do.
  }
}
