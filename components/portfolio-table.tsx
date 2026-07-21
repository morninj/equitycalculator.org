import { formatShares, formatValue } from "@/lib/format";
import type { CombinedSchedule, Series } from "@/lib/schedule";

function SeriesRows({
  series,
  colCount,
}: {
  series: Series;
  colCount: number;
}) {
  const cols = Array.from({ length: colCount }, (_, i) => i);
  return (
    <>
      <tr>
        <th scope="row">Monthly shares</th>
        {cols.map((i) => (
          <td key={i}>{formatShares(series.monthlyShares[i])}</td>
        ))}
      </tr>
      <tr>
        <th scope="row">Monthly value</th>
        {cols.map((i) => (
          <td key={i}>{formatValue(series.monthlyValue[i])}</td>
        ))}
      </tr>
      <tr>
        <th scope="row">Cumulative shares</th>
        {cols.map((i) => (
          <td key={i}>{formatShares(series.cumulativeShares[i])}</td>
        ))}
      </tr>
      <tr>
        <th scope="row">Cumulative value</th>
        {cols.map((i) => (
          <td key={i}>{formatValue(series.cumulativeValue[i])}</td>
        ))}
      </tr>
    </>
  );
}

function SectionBand({ label, colCount }: { label: string; colCount: number }) {
  return (
    <tr className="section-row">
      <th scope="row">{label}</th>
      {Array.from({ length: colCount }, (_, i) => (
        <td key={i} />
      ))}
    </tr>
  );
}

export function PortfolioTable({ schedule }: { schedule: CombinedSchedule }) {
  const { columns, grants, totals } = schedule;

  if (columns.length === 0) {
    return (
      <p className="table-empty">
        Enter a vesting date to see the vesting schedule.
      </p>
    );
  }

  const colCount = columns.length;

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col" />
            {columns.map((col) => (
              <th key={col.absMonth} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>

        {grants.map((g) => (
          <tbody key={g.id} className="grant-group">
            <SectionBand label={g.name || g.id} colCount={colCount} />
            <SeriesRows series={g} colCount={colCount} />
          </tbody>
        ))}

        {grants.length > 1 && (
          <tbody className="totals-group">
            <SectionBand label="Portfolio total" colCount={colCount} />
            <SeriesRows series={totals} colCount={colCount} />
          </tbody>
        )}
      </table>
    </div>
  );
}
