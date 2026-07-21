"use client";

import { formatValueWhole } from "@/lib/format";
import type { HypotheticalMatrix } from "@/lib/hypothetical";

type Props = {
  matrix: HypotheticalMatrix;
  // Company post-money valuation at the current share price (1x). Each column's
  // valuation is this scaled by the column's multiplier.
  baseValuation: number;
};

// Column heading for a multiplier: the current-value (1x) column reads
// "Current"; the rest read like "2×".
function multiplierLabel(multiplier: number): string {
  return multiplier === 1 ? "Current" : `${multiplier}×`;
}

export function HypotheticalEquity({ matrix, baseValuation }: Props) {
  if (matrix.years.length === 0) {
    return (
      <p className="table-empty">
        Enter a vesting date to see equity value at future valuations.
      </p>
    );
  }

  const { multipliers, years, totals } = matrix;

  return (
    <div className="annual-wrap">
      <table className="annual-table">
        <thead>
          <tr>
            <th scope="col">Year</th>
            {multipliers.map((m) => (
              <th key={m} scope="col">
                {multiplierLabel(m)}
              </th>
            ))}
          </tr>
          <tr className="valuation-row">
            <th scope="row">Company valuation</th>
            {multipliers.map((m) => (
              <td key={m}>{formatValueWhole(m * baseValuation)}</td>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((row) => (
            <tr key={row.year}>
              <th scope="row">{row.year}</th>
              {row.values.map((v, i) => (
                <td key={multipliers[i]}>{formatValueWhole(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {totals.map((v, i) => (
              <td key={multipliers[i]}>{formatValueWhole(v)}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
