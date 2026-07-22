"use client";

import { useRef } from "react";
import { formatShares, formatValue } from "@/lib/format";
import { todayISO } from "@/lib/grants";
import type { CombinedSchedule, Series } from "@/lib/schedule";
import { absoluteMonth } from "@/lib/vesting";
import { VestingGantt } from "@/components/vesting-gantt";
import { PanelHeader } from "@/components/panel-header";

// Highlight class for the cell at the current-month column, or undefined.
function currentCol(i: number, currentIndex: number): string | undefined {
  return i === currentIndex ? "col-current" : undefined;
}

function SeriesRows({
  series,
  colCount,
  currentIndex,
}: {
  series: Series;
  colCount: number;
  currentIndex: number;
}) {
  const cols = Array.from({ length: colCount }, (_, i) => i);
  return (
    <>
      <tr>
        <th scope="row">Monthly shares</th>
        {cols.map((i) => (
          <td key={i} className={currentCol(i, currentIndex)}>
            {formatShares(series.monthlyShares[i])}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row">Monthly value</th>
        {cols.map((i) => (
          <td key={i} className={currentCol(i, currentIndex)}>
            {formatValue(series.monthlyValue[i])}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row">Cumulative shares</th>
        {cols.map((i) => (
          <td key={i} className={currentCol(i, currentIndex)}>
            {formatShares(series.cumulativeShares[i])}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row">Cumulative value</th>
        {cols.map((i) => (
          <td key={i} className={currentCol(i, currentIndex)}>
            {formatValue(series.cumulativeValue[i])}
          </td>
        ))}
      </tr>
    </>
  );
}

function SectionBand({
  label,
  colCount,
  currentIndex,
}: {
  label: string;
  colCount: number;
  currentIndex: number;
}) {
  return (
    <tr className="section-row">
      <th scope="row">{label}</th>
      {Array.from({ length: colCount }, (_, i) => (
        <td key={i} className={currentCol(i, currentIndex)} />
      ))}
    </tr>
  );
}

export function PortfolioTable({
  schedule,
  collapsed,
  onToggle,
}: {
  schedule: CombinedSchedule;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { columns, grants, totals } = schedule;
  const scrollRef = useRef<HTMLDivElement>(null);

  const colCount = columns.length;

  // The column for the current calendar month, if it falls within the schedule.
  const currentAbs = absoluteMonth(todayISO());
  const currentIndex =
    currentAbs === null
      ? -1
      : columns.findIndex((c) => c.absMonth === currentAbs);

  function goToCurrentMonth() {
    const container = scrollRef.current;
    if (!container) return;
    const cell = container.querySelector<HTMLElement>("[data-current-month]");
    if (!cell) return;
    const containerRect = container.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    // Center the current-month column within the scroll viewport.
    const left =
      container.scrollLeft +
      (cellRect.left - containerRect.left) -
      container.clientWidth / 2 +
      cellRect.width / 2;
    container.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }

  return (
    <>
      <PanelHeader
        title="Vesting schedule"
        collapsed={collapsed}
        onToggle={onToggle}
        action={
          currentIndex >= 0 ? (
            <button
              type="button"
              className="link-btn"
              onClick={goToCurrentMonth}
            >
              Go to this month
            </button>
          ) : undefined
        }
      />

      {!collapsed &&
        (colCount === 0 ? (
          <p className="table-empty">
            Enter a vesting date to see the vesting schedule.
          </p>
        ) : (
          <div className="table-scroll" ref={scrollRef}>
          <table>
            <thead>
            <tr>
              <th scope="col" />
              {columns.map((col, i) => (
                <th
                  key={col.absMonth}
                  scope="col"
                  className={currentCol(i, currentIndex)}
                  data-current-month={i === currentIndex ? "" : undefined}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>

          {grants.map((g) => (
            <tbody key={g.id} className="grant-group">
              <SectionBand
                label={g.name || g.id}
                colCount={colCount}
                currentIndex={currentIndex}
              />
              <SeriesRows
                series={g}
                colCount={colCount}
                currentIndex={currentIndex}
              />
            </tbody>
          ))}

          {grants.length > 1 && (
            <tbody className="totals-group">
              <SectionBand
                label="Portfolio total"
                colCount={colCount}
                currentIndex={currentIndex}
              />
              <SeriesRows
                series={totals}
                colCount={colCount}
                currentIndex={currentIndex}
              />
            </tbody>
          )}
          </table>
        </div>
        ))}

      {!collapsed && colCount > 0 && <VestingGantt schedule={schedule} />}
    </>
  );
}
