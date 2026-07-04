// Single source of truth for the numeric calculator state.
// Consumed by the client form, the (future) link API, and re-exported so the
// calc engine's types stay aligned. NUMBERS ONLY — no names, no PII, ever.
import { z } from "zod";

export const companySchema = z.object({
  fullyDilutedShares: z.number().positive(),
  preferredShares: z.number().min(0),
  preferredInvestedCapital: z.number().min(0),
  preferenceMultiple: z.number().min(1).default(1),
  lastPreferredPps: z.number().positive(),
  lastRoundValuation: z.number().positive(),
  futureDilutionPct: z.number().min(0).max(1).default(0),
});

export const grantSchema = z.object({
  shares: z.number().positive(),
  strike: z.number().min(0),
  vestedPct: z.number().min(0).max(1).default(1),
});

// Stored / shared state. schemaVersion lets old links migrate forward.
export const stateSchema = z.object({
  schemaVersion: z.literal(1),
  company: companySchema,
  grants: z.array(grantSchema).min(1).max(20),
  // Custom exit valuations (dollars). Empty → derive presets from the last round.
  exits: z.array(z.number().positive()).max(20).default([]),
});

export type StoredState = z.infer<typeof stateSchema>;

// Guard for the public write endpoint: rejects anything that isn't the strict
// numeric shape, which also keeps non-numeric / identifying payloads out of the DB.
export function parseStoredState(input: unknown): StoredState {
  return stateSchema.parse(input);
}
