"use client";

import { formatCompact } from "@/lib/format";

export type AnnualPoint = {
  year: number;
  equity: number;
  cash: number;
  total: number;
};

// Fixed SVG coordinate space; the element scales to its container via viewBox.
const W = 680;
const H = 280;
const M = { top: 16, right: 16, bottom: 44, left: 68 };
const PLOT_W = W - M.left - M.right;
const PLOT_H = H - M.top - M.bottom;

// Round an axis maximum up to a clean 1/2/5 x 10^n so gridline labels are tidy.
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * pow;
}

// Drawn in this order so Total sits on top of Equity and Cash.
const SERIES = [
  { key: "equity", label: "Equity", cls: "chart-series--equity" },
  { key: "cash", label: "Cash", cls: "chart-series--cash" },
  { key: "total", label: "Total", cls: "chart-series--total" },
] as const;

export function AnnualChart({
  points,
  title,
}: {
  points: AnnualPoint[];
  title?: string;
}) {
  if (points.length === 0) return null;

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.equity, p.cash, p.total))
  );
  const top = niceMax(maxVal);

  const minYear = points[0].year;
  const maxYear = points[points.length - 1].year;
  const singleYear = maxYear === minYear;
  const spanYears = Math.max(1, maxYear - minYear);

  // Single-year edge case: center the lone point instead of pinning it left.
  const x = (year: number) =>
    singleYear
      ? M.left + PLOT_W / 2
      : M.left + ((year - minYear) / spanYears) * PLOT_W;
  const y = (val: number) => M.top + PLOT_H - (val / top) * PLOT_H;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const linePoints = (key: "equity" | "cash" | "total") =>
    points.map((p) => `${x(p.year)},${y(p[key])}`).join(" ");

  return (
    <figure
      className="annual-chart"
      role="img"
      aria-label={`${title ? `${title}: ` : ""}equity, cash, and total value from ${minYear} to ${maxYear}.`}
    >
      {title && <figcaption className="chart-title">{title}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        {ticks.map((t) => (
          <g key={t}>
            <line
              className="chart-grid"
              x1={M.left}
              x2={W - M.right}
              y1={y(t)}
              y2={y(t)}
            />
            <text
              className="chart-axis-label"
              x={M.left - 10}
              y={y(t)}
              textAnchor="end"
              dominantBaseline="middle"
            >
              {formatCompact(t)}
            </text>
          </g>
        ))}

        {points.map((p) => (
          <text
            key={p.year}
            className="chart-axis-label"
            x={x(p.year)}
            y={H - M.bottom + 20}
            textAnchor="middle"
          >
            {p.year}
          </text>
        ))}

        {SERIES.map((s) => (
          <g key={s.key} className={`chart-series ${s.cls}`}>
            <polyline className="chart-line" points={linePoints(s.key)} />
            {points.map((p) => (
              <circle
                key={p.year}
                className="chart-dot"
                cx={x(p.year)}
                cy={y(p[s.key])}
                r={2.5}
              />
            ))}
          </g>
        ))}
      </svg>

      <ul className="chart-legend">
        {SERIES.map((s) => (
          <li key={s.key} className={`chart-series ${s.cls}`}>
            <span className="chart-swatch" />
            {s.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}
