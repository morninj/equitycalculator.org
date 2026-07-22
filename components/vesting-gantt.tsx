"use client";

import { useEffect, useRef, useState } from "react";
import { formatShares } from "@/lib/format";
import { todayISO } from "@/lib/grants";
import type { CombinedSchedule } from "@/lib/schedule";
import {
  absoluteMonth,
  dayOfMonth,
  labelForAbsoluteMonthDay,
} from "@/lib/vesting";

// Approximate advance width of the 11px monospace axis font, and the minimum
// gap we insist on between two labels. Used to decide, in pixels, which axis
// captions fit — a percentage gap alone collides once the chart gets narrow.
const CHAR_PX = 6.6;
const LABEL_PAD = 8;

// Vested fraction as a percent rounded to one decimal (e.g. "54.2%").
const formatPct1 = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;

// Days in the Gregorian month of an absolute-month index (year*12 + month).
const daysInMonth = (abs: number) => {
  const year = Math.floor(abs / 12);
  const month = ((abs % 12) + 12) % 12; // 0-11
  return new Date(year, month + 1, 0).getDate();
};

// Fractional position of a day-of-month within its month column, in [0, 1).
// Centers the day in its slice (the 1st sits near the left edge, the last day
// near the right). A missing day (0) falls back to the month center — used by
// the dayless "all grants" aggregate row.
const dayFraction = (day: number, abs: number) =>
  day <= 0 ? 0.5 : (day - 0.5) / daysInMonth(abs);

// The per-row shape the bar rendering needs. Both a grant series and the
// synthesized "all grants" aggregate conform to it.
type GanttRow = {
  id: string;
  name: string;
  startIndex: number;
  endIndex: number;
  cumulativeShares: number[];
  monthlyShares: number[];
  vestingDay: number;
  isTotal?: boolean;
};

// One horizontal bar per grant, laid out on the same month axis as the table
// above. The bar spans the grant's vesting window; the filled (accent) portion
// shows how much has vested as of today. A dashed marker aligns "today" across
// every row, and faint gridlines mark each year boundary.
export function VestingGantt({ schedule }: { schedule: CombinedSchedule }) {
  // Measured pixel width of the axis track, so label collisions can be resolved
  // in real pixels instead of timeline percentages (which shrink with the
  // viewport). Re-measured on resize and whenever the column count changes.
  const axisTrackRef = useRef<HTMLDivElement>(null);
  const [trackW, setTrackW] = useState(0);

  // Custom hover tooltip: which row it belongs to, its x within that row's
  // track, and the text. Replaces the native `title` (which only surfaced a
  // "?" help cursor with a slow, unstyled bubble).
  const [tip, setTip] = useState<{
    rowId: string;
    x: number;
    text: string;
  } | null>(null);

  const { columns, grants, totals } = schedule;
  const colCount = columns.length;

  useEffect(() => {
    const el = axisTrackRef.current;
    if (!el) return;
    const measure = () => setTrackW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [colCount]);

  if (colCount === 0) return null;

  const firstAbs = columns[0].absMonth;
  const lastAbs = columns[colCount - 1].absMonth;
  const startLabel = columns[0].label;
  const endLabel = columns[colCount - 1].label;

  const todayStr = todayISO();
  const currentAbs = absoluteMonth(todayStr);
  const todayDay = dayOfMonth(todayStr);
  const currentIndex =
    currentAbs === null
      ? -1
      : columns.findIndex((c) => c.absMonth === currentAbs);

  // Position of the "today" marker as a percentage of the timeline, placed at
  // today's actual day within its month column (not the month center), or null
  // when today falls outside the schedule.
  const todayPct =
    currentIndex >= 0
      ? ((currentIndex + dayFraction(todayDay, currentAbs as number)) /
          colCount) *
        100
      : null;

  // A tick at each January boundary that falls inside the timeline, positioned
  // at the left edge of that month. Gridlines are drawn across every bar.
  const yearMarks: { year: number; pct: number }[] = [];
  for (let abs = firstAbs; abs <= lastAbs; abs++) {
    if (((abs % 12) + 12) % 12 === 0) {
      yearMarks.push({
        year: Math.floor(abs / 12),
        pct: ((abs - firstAbs) / colCount) * 100,
      });
    }
  }
  const yearLines = yearMarks.filter((m) => m.pct > 0.5 && m.pct < 99.5);

  // Decide which axis captions fit, in pixels. Anchor the endpoint month labels
  // (left/right aligned), then place "Today", then years left-to-right, each
  // kept only if it clears every label already placed. This drops whichever
  // year would smear into a neighbour when the chart is narrow.
  const halfWidth = (text: string) => (text.length * CHAR_PX) / 2;
  const placed: [number, number][] = [];
  const fits = (a1: number, a2: number) =>
    !placed.some(([b1, b2]) => a1 < b2 + LABEL_PAD && b1 < a2 + LABEL_PAD);
  const reserve = (a1: number, a2: number) => placed.push([a1, a2]);

  // Endpoints always render and always reserve their space.
  reserve(0, startLabel.length * CHAR_PX);
  reserve(trackW - endLabel.length * CHAR_PX, trackW);

  let showTodayCaption = false;
  if (todayPct !== null && trackW > 0) {
    const cx = (todayPct / 100) * trackW;
    const w = halfWidth("Today");
    if (fits(cx - w, cx + w)) {
      showTodayCaption = true;
      reserve(cx - w, cx + w);
    }
  }

  const yearLabels =
    trackW > 0
      ? yearMarks.filter((m) => {
          const cx = (m.pct / 100) * trackW;
          const w = halfWidth(String(m.year));
          if (!fits(cx - w, cx + w)) return false;
          reserve(cx - w, cx + w);
          return true;
        })
      : [];

  // One row per grant, plus an aggregate "All grants" row spanning the whole
  // timeline once there's more than one grant to combine.
  const rows: GanttRow[] =
    grants.length > 1
      ? [
          ...grants,
          {
            id: "__all__",
            name: "All grants",
            startIndex: 0,
            endIndex: colCount - 1,
            cumulativeShares: totals.cumulativeShares,
            monthlyShares: totals.monthlyShares,
            vestingDay: 0,
            isTotal: true,
          },
        ]
      : grants;

  return (
    <figure
      className="vesting-gantt"
      role="img"
      aria-label={`Vesting progress per grant from ${startLabel} to ${endLabel}.`}
    >
      <div className="gantt-rows">
        {rows.map((g) => {
          const placedBar = g.startIndex >= 0 && g.endIndex >= 0;
          const total = g.cumulativeShares.length
            ? Math.max(...g.cumulativeShares)
            : 0;

          // Column indices are inclusive, so a single-month (milestone) grant
          // still gets one column of width.
          const left = placedBar ? (g.startIndex / colCount) * 100 : 0;
          const width = placedBar
            ? ((g.endIndex - g.startIndex + 1) / colCount) * 100
            : 0;
          const name = g.name || g.id;
          const windowCols = placedBar ? g.endIndex - g.startIndex + 1 : 0;

          // Absolute-column position (month index + fractional day) of a vested
          // tranche, so a tranche sits on its real vesting date rather than the
          // month boundary.
          const eventPos = (col: number) =>
            col + dayFraction(g.vestingDay, columns[col].absMonth);

          // Has a tranche in month `abs` vested as of today? Day-accurate for a
          // dated grant (a vest later this month than today hasn't happened
          // yet); month-resolution for the dayless aggregate row.
          const vestedByToday = (abs: number) =>
            currentAbs !== null &&
            (abs < currentAbs ||
              (abs === currentAbs &&
                (g.vestingDay <= 0 || g.vestingDay <= todayDay)));

          // One event per month that actually vested shares, up to today.
          const events: { col: number; delta: number; cumulative: number }[] =
            [];
          if (total > 0) {
            for (let i = 0; i < colCount; i++) {
              const delta = g.monthlyShares[i];
              if (delta > 0 && vestedByToday(columns[i].absMonth)) {
                events.push({ col: i, delta, cumulative: g.cumulativeShares[i] });
              }
            }
          }

          // Shares vested as of today: the most recent tranche that has vested,
          // or the full total once today is past the whole schedule, else none.
          let vestedNow = 0;
          if (events.length > 0)
            vestedNow = events[events.length - 1].cumulative;
          else if (currentAbs !== null && currentAbs > lastAbs)
            vestedNow = total;
          const pct = total > 0 ? vestedNow / total : 0;

          // The next column after `col` that vests shares in the full schedule
          // — including a tranche still in the future/unvested. Used to give the
          // most recent tranche its full cadence width. -1 when none remains.
          const nextVestCol = (col: number) => {
            for (let i = col + 1; i < colCount; i++) {
              if (g.monthlyShares[i] > 0) return i;
            }
            return -1;
          };

          // The vested portion of the bar, positioned by TIME on the grant's
          // window. Each tranche block spans from its own vesting date to the
          // next scheduled vesting date, so the most recent tranche keeps its
          // full cadence width and extends PAST the today line — the today
          // marker then falls proportionally inside it (e.g. a July 6 tranche
          // runs to Aug 6, with "today" on the 22nd about halfway across). A
          // grant with no further tranches (fully vested) runs to the bar's end.
          const tranches = events.map((e) => {
            const leftPos = eventPos(e.col);
            const nxt = nextVestCol(e.col);
            const rightPos = nxt >= 0 ? eventPos(nxt) : g.endIndex + 1;
            return {
              label:
                // Include the vesting day (e.g. "November 15, 2024") when the
                // grant has a dated start; fall back to the month label.
                g.vestingDay > 0
                  ? labelForAbsoluteMonthDay(columns[e.col].absMonth, g.vestingDay)
                  : columns[e.col].label,
              delta: e.delta,
              cumulative: e.cumulative,
              leftPct:
                windowCols > 0
                  ? ((leftPos - g.startIndex) / windowCols) * 100
                  : 0,
              widthPct:
                windowCols > 0
                  ? (Math.max(0, rightPos - leftPos) / windowCols) * 100
                  : 0,
            };
          });

          return (
            <div
              key={g.id}
              className={`gantt-row${g.isTotal ? " gantt-row--total" : ""}`}
            >
              <div className="gantt-label" title={name}>
                {name}
              </div>
              <div
                className="gantt-track"
                onMouseMove={(e) => {
                  const trackEl = e.currentTarget;
                  const seg = (e.target as HTMLElement).closest<HTMLElement>(
                    ".gantt-tranche"
                  );
                  if (!seg) {
                    setTip((t) => (t?.rowId === g.id ? null : t));
                    return;
                  }
                  const rect = trackEl.getBoundingClientRect();
                  setTip({
                    rowId: g.id,
                    x: e.clientX - rect.left,
                    text: seg.dataset.tip ?? "",
                  });
                }}
                onMouseLeave={() =>
                  setTip((t) => (t?.rowId === g.id ? null : t))
                }
              >
                <div className="gantt-track-clip">
                  {placedBar ? (
                    <div
                      className="gantt-bar"
                      style={{ left: `${left}%`, width: `${width}%` }}
                    >
                      {tranches.map((t, idx) => (
                        <div
                          key={t.label}
                          className={`gantt-tranche gantt-tranche--${
                            idx % 2 === 0 ? "a" : "b"
                          }`}
                          style={{
                            left: `${t.leftPct}%`,
                            width: `${t.widthPct}%`,
                          }}
                          data-tip={`${t.label}\n+${formatShares(
                            t.delta
                          )} vested\n${formatShares(t.cumulative)} of ${formatShares(
                            total
                          )} (${formatPct1(t.cumulative / total)})`}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="gantt-nodate">no vesting date</span>
                  )}
                  {yearLines.map((m) => (
                    <div
                      key={m.year}
                      className="gantt-year-line"
                      style={{ left: `${m.pct}%` }}
                    />
                  ))}
                  {todayPct !== null && (
                    <div
                      className="gantt-today"
                      style={{ left: `${todayPct}%` }}
                    />
                  )}
                </div>
                {tip && tip.rowId === g.id && (
                  <div className="gantt-tooltip" style={{ left: `${tip.x}px` }}>
                    {tip.text}
                  </div>
                )}
              </div>
              <div className="gantt-pct">
                {placedBar
                  ? `${formatPct1(pct)} (${formatShares(
                      vestedNow
                    )} of ${formatShares(total)})`
                  : "—"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="gantt-axis">
        <span />
        <div className="gantt-axis-track" ref={axisTrackRef}>
          <span className="gantt-axis-start">{startLabel}</span>
          {yearLabels.map((m) => (
            <span
              key={m.year}
              className="gantt-axis-year"
              style={{ left: `${m.pct}%` }}
            >
              {m.year}
            </span>
          ))}
          {showTodayCaption && todayPct !== null && (
            <span
              className="gantt-axis-today"
              style={{ left: `${todayPct}%` }}
            >
              Today
            </span>
          )}
          <span className="gantt-axis-end">{endLabel}</span>
        </div>
        <span />
      </div>
    </figure>
  );
}
