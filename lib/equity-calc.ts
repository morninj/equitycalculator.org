// Pure, dependency-free equity valuation engine — the trust surface.
//
// Liquidation-preference model (v1): a single aggregate NON-PARTICIPATING
// preferred class. For an exit equity value E:
//
//   P         = preferredInvestedCapital * preferenceMultiple   // total liq pref ($)
//   N_fd      = fullyDilutedShares                              // all classes, incl. pool
//   N_pref    = preferredShares                                 // as-converted
//   N_common  = N_fd - N_pref                                   // common + options + pool
//
//   prefAsConverted = E * (N_pref / N_fd)
//   converts        = prefAsConverted > P      // preferred converts at high exits
//   commonPerShare  = converts ? E / N_fd : max(0, E - P) / N_common
//
//   effectivePerShare = commonPerShare * (1 - futureDilutionPct)
//   grantNet          = max(0, effectivePerShare * vested - strike * vested)
//
// The two branches are continuous at the crossover (both equal E / N_fd), so the
// curve has no discontinuity where preferred decides to convert.

export interface CompanyFacts {
  fullyDilutedShares: number; // N_fd
  preferredShares: number; // N_pref (as-converted)
  preferredInvestedCapital: number; // aggregate $ raised across preferred
  preferenceMultiple: number; // default 1
  lastPreferredPps: number; // for presets + sanity checks
  lastRoundValuation: number; // post-money, for presets
  futureDilutionPct: number; // [0,1], default 0
}

export interface Grant {
  shares: number;
  strike: number;
  vestedPct: number; // [0,1], default 1
}

export interface CalcState {
  company: CompanyFacts;
  grants: Grant[];
}

export interface GrantResult {
  shares: number;
  vestedShares: number;
  grossValue: number;
  exerciseCost: number;
  netValue: number;
}

export interface ScenarioResult {
  exitValuation: number;
  preferredConverts: boolean;
  commonPerShare: number;
  grants: GrantResult[];
  totalNetValue: number;
}

export interface Thresholds {
  prefFloor: number; // exit equity below which common (every option) = $0
  optionBreakeven: number | null; // exit equity below which the grant nets $0
}

function liqPref(c: CompanyFacts): number {
  return c.preferredInvestedCapital * c.preferenceMultiple;
}

function commonShares(c: CompanyFacts): number {
  return c.fullyDilutedShares - c.preferredShares;
}

export function commonPerShareAt(
  c: CompanyFacts,
  exitValuation: number,
): { perShare: number; converts: boolean } {
  const E = exitValuation;
  const P = liqPref(c);
  const N_fd = c.fullyDilutedShares;
  const N_pref = c.preferredShares;
  const N_common = commonShares(c);
  const prefAsConverted = E * (N_pref / N_fd);
  const converts = prefAsConverted > P;
  const perShare = converts ? E / N_fd : Math.max(0, E - P) / N_common;
  return { perShare, converts };
}

export function calc(state: CalcState, exitValuation: number): ScenarioResult {
  const { company, grants } = state;
  const { perShare, converts } = commonPerShareAt(company, exitValuation);
  const effectivePerShare = perShare * (1 - company.futureDilutionPct);
  const grantResults: GrantResult[] = grants.map((g) => {
    const vestedShares = g.shares * g.vestedPct;
    const grossValue = effectivePerShare * vestedShares;
    const exerciseCost = g.strike * vestedShares;
    const netValue = Math.max(0, grossValue - exerciseCost); // never negative
    return { shares: g.shares, vestedShares, grossValue, exerciseCost, netValue };
  });
  const totalNetValue = grantResults.reduce((sum, r) => sum + r.netValue, 0);
  return {
    exitValuation,
    preferredConverts: converts,
    commonPerShare: perShare,
    grants: grantResults,
    totalNetValue,
  };
}

export function calcAll(state: CalcState, exitValuations: number[]): ScenarioResult[] {
  return exitValuations.map((E) => calc(state, E));
}

export function thresholds(state: CalcState): Thresholds {
  const c = state.company;
  const P = liqPref(c);
  const N_common = commonShares(c);
  const d = c.futureDilutionPct;
  // The lowest strike among vested grants is where the first dollar of net value
  // appears. Solve effectivePerShare = strike in the non-convert region:
  //   (E - P)/N_common * (1 - d) = strike  =>  E = P + strike * N_common / (1 - d)
  const vestedGrants = state.grants.filter((g) => g.vestedPct > 0 && g.shares > 0);
  let optionBreakeven: number | null = null;
  if (vestedGrants.length > 0 && d < 1) {
    const minStrike = Math.min(...vestedGrants.map((g) => g.strike));
    optionBreakeven = P + (minStrike * N_common) / (1 - d);
  }
  return { prefFloor: P, optionBreakeven };
}

export interface ValidationResult {
  errors: string[]; // hard-reject (block computation)
  warnings: string[]; // advisory (still computes)
}

export function validateState(state: CalcState): ValidationResult {
  const c = state.company;
  const errors: string[] = [];
  const warnings: string[] = [];

  // Hard guards (prevent divide-by-zero / nonsense)
  if (!(c.fullyDilutedShares > 0))
    errors.push("Fully diluted shares must be greater than 0.");
  if (!(c.preferredShares >= 0 && c.preferredShares < c.fullyDilutedShares))
    errors.push("Preferred shares must be between 0 and fully diluted shares (common shares must be > 0).");
  if (c.preferredInvestedCapital < 0)
    errors.push("Preferred invested capital cannot be negative.");
  if (c.preferenceMultiple < 1) errors.push("Preference multiple must be at least 1.");
  if (!(c.futureDilutionPct >= 0 && c.futureDilutionPct <= 1))
    errors.push("Future dilution % must be between 0 and 1.");
  for (const g of state.grants) {
    if (!(g.shares > 0)) errors.push("Each grant must have more than 0 shares.");
    if (g.strike < 0) errors.push("Strike price cannot be negative.");
    if (!(g.vestedPct >= 0 && g.vestedPct <= 1))
      errors.push("Vested % must be between 0 and 1.");
  }

  // Soft warnings (only meaningful once the hard guards pass)
  if (errors.length === 0) {
    if (c.lastPreferredPps > 0 && c.preferredShares > 0) {
      const impliedPps = c.preferredInvestedCapital / c.preferredShares;
      const lo = c.lastPreferredPps * 0.8;
      const hi = c.lastPreferredPps * 1.2;
      if (impliedPps < lo || impliedPps > hi)
        warnings.push(
          `Implied preferred price ($${impliedPps.toFixed(2)}) is more than 20% off the stated preferred price ($${c.lastPreferredPps.toFixed(2)}). Double-check the numbers.`,
        );
    }
    for (const g of state.grants) {
      if (c.lastPreferredPps > 0 && g.strike > c.lastPreferredPps)
        warnings.push(
          `A grant's strike ($${g.strike}) is above the current preferred price ($${c.lastPreferredPps}) — unusual for a new grant.`,
        );
      if (g.shares > c.fullyDilutedShares)
        warnings.push("A grant has more shares than the company's fully diluted total — double-check.");
    }
  }

  return { errors, warnings };
}

// Default exit-valuation presets derived from the last round (0.5x / 1x / 3x / 10x).
export function defaultScenarios(c: CompanyFacts): number[] {
  return [0.5, 1, 3, 10].map((m) => c.lastRoundValuation * m);
}
