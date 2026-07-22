// A print-only, paginated report of the whole calculation, laid out for 8.5x11
// (US Letter) pages. Hidden on screen (`.report { display: none }`) and revealed
// only by the print stylesheet, so "Export report as PDF" is just the browser's
// print-to-PDF over this markup. It shows the annual rollup rather than the
// month-by-month vesting grid, which is far too wide for a page.

import { DisclaimerText } from "@/components/disclaimer-text";
import { DEFAULT_CASH } from "@/components/annual-compensation";
import type { Grant, Options } from "@/lib/grants";
import type { AnnualEquity } from "@/lib/schedule";
import {
  dilutionPercents,
  type HypotheticalMatrix,
  retainedFraction,
} from "@/lib/hypothetical";
import { formatCompact, formatPercent, formatShares, formatValue } from "@/lib/format";

const VALUE_METHOD_LABEL: Record<Options["valueMethod"], string> = {
  "net-strike": "Preferred PPS − strike price",
  "preferred-only": "Preferred PPS only",
};

// Per-share prices keep cents (and a little more), unlike the whole-dollar
// figures everywhere else.
function formatPrice(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

type Props = {
  options: Options;
  grants: Grant[];
  companyValuation: number;
  totalGrantShares: number;
  totalGrantFdFraction: number;
  totalGrantCurrentValue: number;
  annual: AnnualEquity[];
  cashByYear: Record<string, string>;
  hypothetical: HypotheticalMatrix;
  // Per-column dilution %, keyed by multiplier (same map the form holds); used to
  // haircut the future equity values, matching the on-page table.
  dilutionByMultiplier: Record<string, string>;
  // Human-readable generation date, filled in on the client after mount.
  generatedDate: string;
};

export function ReportDocument({
  options,
  grants,
  companyValuation,
  totalGrantShares,
  totalGrantFdFraction,
  totalGrantCurrentValue,
  annual,
  cashByYear,
  hypothetical,
  dilutionByMultiplier,
  generatedDate,
}: Props) {
  // Dilution % per scenario column and the fraction of value it leaves behind.
  const dilPercents = dilutionPercents(
    hypothetical.multipliers,
    dilutionByMultiplier
  );
  const retained = dilPercents.map(retainedFraction);

  const annualTotals = annual.reduce(
    (acc, a) => {
      const cash = Number(cashByYear[a.year] ?? DEFAULT_CASH) || 0;
      acc.shares += a.shares;
      acc.equity += a.equity;
      acc.cash += cash;
      return acc;
    },
    { shares: 0, equity: 0, cash: 0 }
  );

  return (
    <div className="report" aria-hidden="true">
      <header className="report-header">
        <h1>Equity compensation report</h1>
        <p className="report-sub">
          equitycalculator.org
          {generatedDate ? ` · ${generatedDate}` : ""}
        </p>
      </header>

      <section className="report-block report-summary-block">
        <h2>Summary</h2>
        <table className="report-summary">
          <tbody>
            <tr>
              <th scope="row">Grantee name</th>
              <td colSpan={3}>{options.name}</td>
            </tr>
            <tr>
              <th scope="row">Preferred price per share</th>
              <td>{formatPrice(Number(options.preferredPricePerShare) || 0)}</td>
              <th scope="row">Total grant shares</th>
              <td>{formatShares(totalGrantShares)}</td>
            </tr>
            <tr>
              <th scope="row">Fully diluted shares</th>
              <td>{formatShares(Number(options.fullyDilutedShares) || 0)}</td>
              <th scope="row">Total fully diluted %</th>
              <td>{formatPercent(totalGrantFdFraction)}</td>
            </tr>
            <tr>
              <th scope="row">Company post-money valuation</th>
              <td>{formatValue(companyValuation)}</td>
              <th scope="row">Total value (current)</th>
              <td>{formatValue(totalGrantCurrentValue)}</td>
            </tr>
            <tr>
              <th scope="row">Value calculation method</th>
              <td colSpan={3}>{VALUE_METHOD_LABEL[options.valueMethod]}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="report-block">
        <h2>Grants</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th scope="col" className="col-text">Name</th>
              <th scope="col" className="col-text">Type</th>
              <th scope="col">Shares</th>
              <th scope="col">Strike</th>
              <th scope="col" className="col-text">Start / date</th>
              <th scope="col" className="col-text">Cliff</th>
              <th scope="col" className="col-text">Duration</th>
              <th scope="col" className="col-text">Cadence</th>
            </tr>
          </thead>
          <tbody>
            {grants.map((g) =>
              g.grantType === "milestone" ? (
                <tr key={g.id}>
                  <td className="col-text">{g.name}</td>
                  <td className="col-text">Milestone</td>
                  <td>{formatShares(Number(g.totalShares) || 0)}</td>
                  <td>{formatPrice(Number(g.strikePrice) || 0)}</td>
                  <td className="col-text">{g.milestoneDate}</td>
                  <td className="col-text">—</td>
                  <td className="col-text">—</td>
                  <td className="col-text">—</td>
                </tr>
              ) : (
                <tr key={g.id}>
                  <td className="col-text">{g.name}</td>
                  <td className="col-text">Time-based</td>
                  <td>{formatShares(Number(g.totalShares) || 0)}</td>
                  <td>{formatPrice(Number(g.strikePrice) || 0)}</td>
                  <td className="col-text">{g.vestingStartDate}</td>
                  <td className="col-text">
                    {Number(g.vestingCliffMonths) === 0
                      ? `${g.vestingCliffMonths}mo`
                      : `${g.vestingCliffMonths}mo / ${g.vestingCliffPercent}%`}
                  </td>
                  <td className="col-text">{g.vestingDurationYears}y</td>
                  <td className="col-text">
                    {g.vestingCadenceValue} {g.vestingCadenceUnit}
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </section>

      {annual.length > 0 && (
        <section className="report-block">
          <h2>Annual compensation</h2>
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col" className="col-text">Year</th>
                <th scope="col">Vested shares</th>
                <th scope="col">Equity</th>
                <th scope="col">Cash</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {annual.map((a) => {
                const cash = Number(cashByYear[a.year] ?? DEFAULT_CASH) || 0;
                return (
                  <tr key={a.year}>
                    <td className="col-text">{a.year}</td>
                    <td>{formatShares(a.shares)}</td>
                    <td>{formatValue(a.equity)}</td>
                    <td>{formatValue(cash)}</td>
                    <td>{formatValue(a.equity + cash)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="col-text">Total</th>
                <td>{formatShares(annualTotals.shares)}</td>
                <td>{formatValue(annualTotals.equity)}</td>
                <td>{formatValue(annualTotals.cash)}</td>
                <td>{formatValue(annualTotals.equity + annualTotals.cash)}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {hypothetical.years.length > 0 && (
        <section className="report-block">
          <h2>Equity value at future company valuations</h2>
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col" className="col-text">Year</th>
                {hypothetical.multipliers.map((m, i) => (
                  <th scope="col" key={i}>
                    {m}×
                  </th>
                ))}
              </tr>
              <tr className="report-subhead">
                <th scope="row" className="col-text">Valuation</th>
                {hypothetical.multipliers.map((m, i) => (
                  <th scope="col" key={i}>
                    {formatCompact(companyValuation * m)}
                  </th>
                ))}
              </tr>
              <tr className="report-subhead">
                <th scope="row" className="col-text">Dilution</th>
                {dilPercents.map((p, i) => (
                  <th scope="col" key={i}>
                    {p}%
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hypothetical.years.map((row) => (
                <tr key={row.year}>
                  <td className="col-text">{row.year}</td>
                  {row.values.map((v, i) => (
                    <td key={i}>{formatCompact(v * retained[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="col-text">Total</th>
                {hypothetical.totals.map((v, i) => (
                  <td key={i}>{formatCompact(v * retained[i])}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      <section className="report-block report-disclaimer">
        <h2>Disclaimer</h2>
        <DisclaimerText />
      </section>
    </div>
  );
}
