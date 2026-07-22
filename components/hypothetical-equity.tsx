"use client";

import { formatValue, groupDigits, stripDigits } from "@/lib/format";
import {
  CUSTOM_DILUTION_KEY,
  defaultDilution,
  dilutionPercents,
  type HypotheticalMatrix,
  retainedFraction,
} from "@/lib/hypothetical";

type Props = {
  matrix: HypotheticalMatrix;
  // Company post-money valuation at the current share price (1x). Each column's
  // valuation is this scaled by the column's multiplier.
  baseValuation: number;
  // Editable dilution percentage per column, keyed by multiplier (and
  // CUSTOM_DILUTION_KEY for the custom column); missing columns default via
  // defaultDilution.
  dilutionByMultiplier: Record<string, string>;
  onDilutionChange: (key: string, value: string) => void;
  // Raw multiplier for the editable custom (rightmost) column.
  customMultiplier: string;
  onCustomMultiplierChange: (value: string) => void;
};

// Column heading for a multiplier: the current-value (1x) column reads
// "Current"; the rest read like "2×".
function multiplierLabel(multiplier: number): string {
  return multiplier === 1 ? "Current" : `${multiplier}×`;
}

export function HypotheticalEquity({
  matrix,
  baseValuation,
  dilutionByMultiplier,
  onDilutionChange,
  customMultiplier,
  onCustomMultiplierChange,
}: Props) {
  if (matrix.years.length === 0) {
    return (
      <p className="table-empty">
        Enter a vesting date to see equity value at future valuations.
      </p>
    );
  }

  const { multipliers, years, totals } = matrix;
  const customIndex = multipliers.length - 1;

  // Dilution key for a column: its multiplier value, except the custom column,
  // which uses a fixed key so its dilution doesn't reset when the multiplier
  // (and thus the key) changes.
  const dilutionKey = (i: number) =>
    i === customIndex ? CUSTOM_DILUTION_KEY : String(multipliers[i]);

  // Retained fraction per column, aligned to `multipliers`.
  const retained = dilutionPercents(multipliers, dilutionByMultiplier).map(
    retainedFraction
  );

  // Editing the custom valuation back-solves the multiplier (valuation / base).
  // Needs a nonzero base to divide by.
  function updateCustomValuation(rawDigits: string) {
    if (baseValuation > 0) {
      onCustomMultiplierChange(String(Number(rawDigits) / baseValuation));
    }
  }

  return (
    <div className="annual-wrap annual-wrap--full">
      <table className="annual-table">
        <thead>
          <tr>
            <th scope="col" aria-label="Year" />
            {multipliers.map((m, i) =>
              i === customIndex ? (
                <th key={i} scope="col" className="custom-mult-head">
                  <span className="mult-input">
                    <input
                      type="text"
                      inputMode="decimal"
                      size={Math.max(2, customMultiplier.length)}
                      aria-label="Custom multiplier"
                      value={customMultiplier}
                      onChange={(e) =>
                        onCustomMultiplierChange(
                          e.target.value.replace(/[^\d.]/g, "")
                        )
                      }
                    />
                    <span className="mult-sign">×</span>
                  </span>
                </th>
              ) : (
                <th key={i} scope="col">
                  {multiplierLabel(m)}
                </th>
              )
            )}
          </tr>
          <tr className="valuation-row">
            <th scope="row">Company valuation</th>
            {multipliers.map((m, i) =>
              i === customIndex ? (
                (() => {
                  const shown = groupDigits(
                    String(Math.round(m * baseValuation))
                  );
                  return (
                    <td key={i} className="valuation-cell">
                      <span className="money-input">
                        <span className="money-sign">$</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          size={Math.max(4, shown.length)}
                          aria-label="Custom company valuation"
                          value={shown}
                          onChange={(e) =>
                            updateCustomValuation(stripDigits(e.target.value))
                          }
                        />
                      </span>
                    </td>
                  );
                })()
              ) : (
                <td key={i}>{formatValue(m * baseValuation)}</td>
              )
            )}
          </tr>
          <tr className="dilution-row">
            <th scope="row">Dilution</th>
            {multipliers.map((m, i) => (
              <td key={i} className="dilution-cell">
                <span className="percent-input">
                  <input
                    type="text"
                    inputMode="numeric"
                    size={1}
                    aria-label={`Dilution for ${
                      i === customIndex ? "custom" : multiplierLabel(m)
                    }`}
                    value={
                      dilutionByMultiplier[dilutionKey(i)] ?? defaultDilution(m)
                    }
                    onChange={(e) =>
                      onDilutionChange(
                        dilutionKey(i),
                        e.target.value.replace(/[^\d]/g, "")
                      )
                    }
                  />
                  <span className="percent-sign">%</span>
                </span>
              </td>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((row) => (
            <tr key={row.year}>
              <th scope="row">{row.year}</th>
              {row.values.map((v, i) => (
                <td key={i}>{formatValue(v * retained[i])}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {totals.map((v, i) => (
              <td key={i}>{formatValue(v * retained[i])}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
