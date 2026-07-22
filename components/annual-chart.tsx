"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatCompact, formatValue } from "@/lib/format";

// Full-screen overlay that enlarges a chart. Closes on backdrop click, the
// close button, or Escape; locks page scroll while open. Rendered through a
// portal so it escapes any panel's overflow/stacking context.
function ChartModal({
  title,
  onClose,
  children,
}: {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="chart-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} (enlarged)` : "Chart (enlarged)"}
    >
      <div className="chart-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="chart-modal-close"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
        {children}
      </div>
    </div>,
    document.body
  );
}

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

// Round a value to a clean 1/2/5 x 10^n step.
function niceStep(value: number): number {
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const nice = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
  return nice * pow;
}

// Pick a tidy y-axis: a 1/2/5 step sized to ~4 gridlines, with the top rounded
// up to the next step. Sizing the STEP (not the max) keeps the axis snug — a
// $10.3M series tops out at $12M, not $20M — while gridline labels stay round.
function niceAxis(maxVal: number): { top: number; ticks: number[] } {
  if (maxVal <= 0) return { top: 1, ticks: [0, 1] };
  const step = niceStep(maxVal / 4);
  const top = Math.ceil(maxVal / step) * step;
  const count = Math.round(top / step);
  const ticks = Array.from({ length: count + 1 }, (_, i) => i * step);
  return { top, ticks };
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
  inModal = false,
}: {
  points: AnnualPoint[];
  title?: string;
  // The enlarged instance shown inside the modal: it isn't itself clickable and
  // omits the expand affordance.
  inModal?: boolean;
}) {
  const figureRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  // Hover tooltip for a data point: pixel position within the figure plus the
  // series label, year, and value. Positioned from the dot's rendered rect so
  // it tracks correctly despite the SVG's viewBox scaling.
  const [tip, setTip] = useState<{
    x: number;
    y: number;
    label: string;
    year: number;
    value: number;
  } | null>(null);

  if (points.length === 0) return null;

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.equity, p.cash, p.total))
  );
  const { top, ticks } = niceAxis(maxVal);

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

  const linePoints = (key: "equity" | "cash" | "total") =>
    points.map((p) => `${x(p.year)},${y(p[key])}`).join(" ");

  // Position the tooltip from the hovered dot's rendered rect (not SVG user
  // units), so it lands on the dot regardless of how the viewBox is scaled.
  const showTip = (
    e: React.MouseEvent<SVGCircleElement>,
    label: string,
    year: number,
    value: number
  ) => {
    const fig = figureRef.current;
    if (!fig) return;
    const dot = e.currentTarget.getBoundingClientRect();
    const box = fig.getBoundingClientRect();
    setTip({
      x: dot.left + dot.width / 2 - box.left,
      y: dot.top + dot.height / 2 - box.top,
      label,
      year,
      value,
    });
  };

  const figure = (
    <figure
      ref={figureRef}
      className={`annual-chart${
        inModal ? " annual-chart--modal" : " annual-chart--clickable"
      }`}
      role="img"
      aria-label={`${title ? `${title}: ` : ""}equity, cash, and total value from ${minYear} to ${maxYear}.`}
      onClick={inModal ? undefined : () => setOpen(true)}
    >
      {title && <figcaption className="chart-title">{title}</figcaption>}
      {!inModal && (
        <button
          type="button"
          className="chart-expand"
          aria-label={`Enlarge ${title ?? "chart"}`}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          ⤢
        </button>
      )}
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

        {/* Transparent, larger hit targets over every dot so the small markers
            are easy to hover; drawn last so they sit above every series. */}
        {SERIES.map((s) => (
          <g key={s.key}>
            {points.map((p) => (
              <circle
                key={p.year}
                className="chart-hit"
                cx={x(p.year)}
                cy={y(p[s.key])}
                r={9}
                onMouseEnter={(e) => showTip(e, s.label, p.year, p[s.key])}
                onMouseLeave={() => setTip(null)}
              />
            ))}
          </g>
        ))}
      </svg>

      {tip && (
        <div
          className="chart-tooltip"
          style={{ left: `${tip.x}px`, top: `${tip.y}px` }}
        >
          <span className="chart-tooltip-head">
            {tip.label} · {tip.year}
          </span>
          {formatValue(tip.value)}
        </div>
      )}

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

  if (inModal) return figure;

  return (
    <>
      {figure}
      {open && (
        <ChartModal title={title} onClose={() => setOpen(false)}>
          <AnnualChart points={points} title={title} inModal />
        </ChartModal>
      )}
    </>
  );
}
