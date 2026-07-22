"use client";

import { formatShares, formatValue, groupDigits, stripDigits } from "@/lib/format";
import type { AnnualEquity } from "@/lib/schedule";
import { AnnualChart, type AnnualPoint } from "@/components/annual-chart";

export const DEFAULT_CASH = "100000";

type Props = {
  annual: AnnualEquity[];
  cashByYear: Record<string, string>;
  onCashChange: (year: number, value: string) => void;
};

export function AnnualCompensation({
  annual,
  cashByYear,
  onCashChange,
}: Props) {
  if (annual.length === 0) {
    return (
      <p className="table-empty">
        Enter a vesting date to see annual compensation.
      </p>
    );
  }

  const totalShares = annual.reduce((sum, a) => sum + a.shares, 0);
  const totalEquity = annual.reduce((sum, a) => sum + a.equity, 0);
  const totalCash = annual.reduce(
    (sum, a) => sum + (Number(cashByYear[a.year] ?? DEFAULT_CASH) || 0),
    0
  );

  const annualPoints: AnnualPoint[] = annual.map((a) => {
    const cash = Number(cashByYear[a.year] ?? DEFAULT_CASH) || 0;
    return { year: a.year, equity: a.equity, cash, total: a.equity + cash };
  });

  // Running totals through each year for the cumulative chart.
  let cumEquity = 0;
  let cumCash = 0;
  const cumulativePoints: AnnualPoint[] = annualPoints.map((p) => {
    cumEquity += p.equity;
    cumCash += p.cash;
    return {
      year: p.year,
      equity: cumEquity,
      cash: cumCash,
      total: cumEquity + cumCash,
    };
  });

  return (
    <div className="annual-layout">
      <div className="annual-wrap">
        <table className="annual-table">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Shares</th>
              <th scope="col">Equity</th>
              <th scope="col">Cash</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {annual.map(({ year, shares, equity }) => {
              const cashStr = cashByYear[year] ?? DEFAULT_CASH;
              const cash = Number(cashStr) || 0;
              return (
                <tr key={year}>
                  <th scope="row">{year}</th>
                  <td>{formatShares(shares)}</td>
                  <td>{formatValue(equity)}</td>
                  <td className="cash-cell">
                    <span className="money-input">
                      <span className="money-sign">$</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        size={1}
                        aria-label={`Cash for ${year}`}
                        value={groupDigits(cashStr)}
                        onChange={(e) =>
                          onCashChange(year, stripDigits(e.target.value))
                        }
                      />
                    </span>
                  </td>
                  <td>{formatValue(equity + cash)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td>{formatShares(totalShares)}</td>
              <td>{formatValue(totalEquity)}</td>
              <td>{formatValue(totalCash)}</td>
              <td>{formatValue(totalEquity + totalCash)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="chart-row">
        <AnnualChart title="Annual value" points={annualPoints} />
        <AnnualChart title="Cumulative value" points={cumulativePoints} />
      </div>
    </div>
  );
}
