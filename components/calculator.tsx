"use client";

import { useMemo, useState } from "react";
import {
  calcAll,
  defaultScenarios,
  thresholds,
  validateState,
  type CalcState,
  type Grant,
} from "@/lib/equity-calc";
import { money, moneyCompact } from "@/lib/format";
import { ValueChart } from "./value-chart";

// A populated example loads by default so a first-time visitor immediately sees
// what the tool does. Everything is editable; a shared link overrides these.
const DEFAULT_STATE: CalcState = {
  company: {
    fullyDilutedShares: 10_000_000,
    preferredShares: 4_000_000,
    preferredInvestedCapital: 20_000_000,
    preferenceMultiple: 1,
    lastPreferredPps: 5,
    lastRoundValuation: 50_000_000,
    futureDilutionPct: 0,
  },
  grants: [{ shares: 10_000, strike: 1, vestedPct: 1 }],
};

export function Calculator() {
  const [state, setState] = useState<CalcState>(DEFAULT_STATE);
  const [customExit, setCustomExit] = useState<number>(0);

  const setCompany = (patch: Partial<CalcState["company"]>) =>
    setState((s) => ({ ...s, company: { ...s.company, ...patch } }));

  const setGrant = (i: number, patch: Partial<Grant>) =>
    setState((s) => ({
      ...s,
      grants: s.grants.map((g, j) => (j === i ? { ...g, ...patch } : g)),
    }));

  const addGrant = () =>
    setState((s) => ({ ...s, grants: [...s.grants, { shares: 1000, strike: 1, vestedPct: 1 }] }));

  const removeGrant = (i: number) =>
    setState((s) => ({ ...s, grants: s.grants.filter((_, j) => j !== i) }));

  const { errors, warnings } = useMemo(() => validateState(state), [state]);

  const scenarios = useMemo(() => {
    const presets = defaultScenarios(state.company);
    const all = customExit > 0 ? [...presets, customExit] : presets;
    return Array.from(new Set(all)).sort((a, b) => a - b);
  }, [state.company, customExit]);

  const results = useMemo(
    () => (errors.length === 0 ? calcAll(state, scenarios) : []),
    [state, scenarios, errors.length],
  );
  const t = useMemo(() => thresholds(state), [state]);

  const values = results.map((r) => r.totalNetValue);
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 0;

  return (
    <>
      {/* ---- RESULT (range-first) ---- */}
      <section className="card" aria-labelledby="result-title" style={{ marginBottom: "var(--sp-lg)" }}>
        <h2 id="result-title" className="label" style={{ marginBottom: "var(--sp-xs)" }}>
          Your grant could be worth
        </h2>

        {errors.length > 0 ? (
          <p style={{ color: "var(--cliff-text)", margin: 0 }}>
            Check your inputs: {errors[0]}
          </p>
        ) : (
          <>
            <div className="tnum" style={{ fontSize: 34, fontWeight: 650, letterSpacing: "-0.02em" }}>
              {lo === hi ? money(hi) : `${money(lo)} – ${money(hi)}`}
            </div>
            <p className="muted" style={{ marginTop: "var(--sp-xs)", fontSize: 14 }}>
              pre-tax, across the exit scenarios below.{" "}
              <span className="pill pill-cliff">
                $0 below {moneyCompact(t.prefFloor)} exit
              </span>
            </p>

            {/* per-scenario rows */}
            <div style={{ marginTop: "var(--sp-md)" }}>
              {results.map((r) => {
                const mult = r.exitValuation / state.company.lastRoundValuation;
                return (
                  <div
                    key={r.exitValuation}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      padding: "8px 0",
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    <span className="muted tnum" style={{ fontSize: 14 }}>
                      {moneyCompact(r.exitValuation)} exit
                      <span className="muted" style={{ fontSize: 12 }}> · {mult.toFixed(1)}× last round</span>
                    </span>
                    <span
                      className="tnum"
                      style={{
                        fontSize: 20,
                        fontWeight: 600,
                        color: r.totalNetValue > 0 ? "var(--positive)" : "var(--text-muted)",
                      }}
                    >
                      {money(r.totalNetValue)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: "var(--sp-md)" }}>
              <ValueChart state={state} />
            </div>
          </>
        )}

        {warnings.length > 0 && (
          <ul className="pill pill-cliff" style={{ listStyle: "none", padding: "8px 12px", marginTop: "var(--sp-md)", display: "block" }}>
            {warnings.map((w, i) => (
              <li key={i} style={{ fontWeight: 500 }}>⚠ {w}</li>
            ))}
          </ul>
        )}
      </section>

      {/* ---- INPUTS: grant on top, then company facts ---- */}
      <section className="card" style={{ marginBottom: "var(--sp-lg)" }}>
        <h2 style={{ fontSize: 16, marginBottom: "var(--sp-md)" }}>Your grant</h2>
        {state.grants.map((g, i) => (
          <div key={i} className="grid" style={gridStyle}>
            <NumberField label="Options (shares)" tip="The number of options in your grant." value={g.shares} step={1000} onChange={(v) => setGrant(i, { shares: v })} />
            <NumberField label="Strike price" tip="Your exercise price per share, from your grant agreement." value={g.strike} step={0.1} onChange={(v) => setGrant(i, { strike: v })} />
            <PercentField label="Vested %" tip="How much of the grant has vested so far." value={g.vestedPct} onChange={(v) => setGrant(i, { vestedPct: v })} />
            {state.grants.length > 1 && (
              <button className="btn btn-ghost" onClick={() => removeGrant(i)} style={{ alignSelf: "end" }}>Remove</button>
            )}
          </div>
        ))}
        <button className="btn btn-ghost" onClick={addGrant} style={{ marginTop: "var(--sp-sm)" }}>+ Add another grant</button>
      </section>

      <section className="card" style={{ marginBottom: "var(--sp-lg)" }}>
        <h2 style={{ fontSize: 16, marginBottom: "var(--sp-md)" }}>Company facts</h2>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          Your ops/HR team usually fills these in. They come from the last priced round.
        </p>
        <div className="grid" style={gridStyle}>
          <NumberField label="Fully diluted shares" tip="Total shares outstanding, as-converted, including the unissued option pool." value={state.company.fullyDilutedShares} step={100000} onChange={(v) => setCompany({ fullyDilutedShares: v })} />
          <NumberField label="Preferred shares" tip="Total preferred shares (as-converted) held by investors." value={state.company.preferredShares} step={100000} onChange={(v) => setCompany({ preferredShares: v })} />
          <NumberField label="Total preferred raised ($)" tip="Aggregate dollars investors put in. Sets the liquidation preference." value={state.company.preferredInvestedCapital} step={1000000} onChange={(v) => setCompany({ preferredInvestedCapital: v })} />
          <NumberField label="Preference multiple" tip="Usually 1×. The multiple on the liquidation preference." value={state.company.preferenceMultiple} step={0.5} onChange={(v) => setCompany({ preferenceMultiple: v })} />
          <NumberField label="Preferred price / share" tip="Price per share at the last priced round, from the term sheet or 409A." value={state.company.lastPreferredPps} step={0.5} onChange={(v) => setCompany({ lastPreferredPps: v })} />
          <NumberField label="Last round valuation ($)" tip="Post-money valuation at the last round. Used to set exit-scenario presets." value={state.company.lastRoundValuation} step={1000000} onChange={(v) => setCompany({ lastRoundValuation: v })} />
          <PercentField label="Expected future dilution %" tip="Optional haircut for future rounds diluting your ownership." value={state.company.futureDilutionPct} onChange={(v) => setCompany({ futureDilutionPct: v })} />
          <NumberField label="Custom exit ($, optional)" tip="Add your own exit valuation to the scenarios above." value={customExit} step={1000000} onChange={setCustomExit} />
        </div>
      </section>

      <p className="muted" style={{ fontSize: 12 }}>
        Estimate only. Not an offer, a promise of value, or tax advice. Pre-tax; does not
        model AMT or income tax. Numbers only — this tool stores no names, emails, or
        identifying information.
      </p>
    </>
  );
}

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "var(--sp-md)",
  alignItems: "end",
};

function NumberField({
  label,
  tip,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  tip?: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <div>
      <label className="label">
        {label}
        {tip ? <span className="info" title={tip} aria-label={tip}>i</span> : null}
      </label>
      <input
        className="field tnum"
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? 0 : parseFloat(e.target.value))}
      />
    </div>
  );
}

function PercentField({
  label,
  tip,
  value,
  onChange,
}: {
  label: string;
  tip?: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="label">
        {label}
        {tip ? <span className="info" title={tip} aria-label={tip}>i</span> : null}
      </label>
      <input
        className="field tnum"
        type="number"
        inputMode="decimal"
        min={0}
        max={100}
        step={1}
        value={Number.isFinite(value) ? Math.round(value * 100) : ""}
        onChange={(e) => {
          const pct = e.target.value === "" ? 0 : parseFloat(e.target.value);
          onChange(Math.min(1, Math.max(0, pct / 100)));
        }}
      />
    </div>
  );
}
