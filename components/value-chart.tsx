"use client";

import { calc, thresholds, type CalcState } from "@/lib/equity-calc";
import { moneyCompact } from "@/lib/format";

// Hand-rolled SVG chart (single accent line, light gridlines, markers) per
// DESIGN.md. Net grant value across exit valuations, 0 to 10x the last round.
export function ValueChart({ state }: { state: CalcState }) {
  const W = 720;
  const H = 280;
  const padL = 70;
  const padR = 16;
  const padT = 16;
  const padB = 40;

  const c = state.company;
  const xMax = Math.max(c.lastRoundValuation * 10, c.lastRoundValuation, 1);
  const N = 80;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = (xMax * i) / N;
    return { x, y: calc(state, x).totalNetValue };
  });
  const yMax = Math.max(1, ...pts.map((p) => p.y));

  const sx = (x: number) => padL + (x / xMax) * (W - padL - padR);
  const sy = (y: number) => H - padB - (y / yMax) * (H - padT - padB);

  const path = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`)
    .join(" ");

  const t = thresholds(state);
  const markers = [
    { x: c.lastRoundValuation, label: "last round", color: "var(--text-muted)" },
    { x: t.prefFloor, label: "$0 cliff", color: "var(--cliff-text)" },
  ];
  if (t.optionBreakeven != null && t.optionBreakeven > 0 && t.optionBreakeven <= xMax) {
    markers.push({ x: t.optionBreakeven, label: "breakeven", color: "var(--text-muted)" });
  }

  const yTicks = [0, 0.5, 1].map((f) => f * yMax);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * xMax);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label="Net grant value across exit valuations. The full figures are in the table below."
      style={{ display: "block" }}
    >
      {/* gridlines + y labels */}
      {yTicks.map((y, i) => (
        <g key={`y${i}`}>
          <line x1={padL} y1={sy(y)} x2={W - padR} y2={sy(y)} stroke="var(--border)" strokeWidth={1} />
          <text x={padL - 8} y={sy(y) + 4} textAnchor="end" fontSize={11} fill="var(--text-muted)">
            {moneyCompact(y)}
          </text>
        </g>
      ))}

      {/* x labels */}
      {xTicks.map((x, i) => (
        <text key={`x${i}`} x={sx(x)} y={H - padB + 18} textAnchor="middle" fontSize={11} fill="var(--text-muted)">
          {moneyCompact(x)}
        </text>
      ))}

      {/* markers */}
      {markers.map((m, i) => (
        <g key={`m${i}`}>
          <line
            x1={sx(m.x)}
            y1={padT}
            x2={sx(m.x)}
            y2={H - padB}
            stroke={m.color}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.7}
          />
          <text x={sx(m.x)} y={padT + 10} textAnchor="middle" fontSize={10} fill={m.color}>
            {m.label}
          </text>
        </g>
      ))}

      {/* the value line */}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
    </svg>
  );
}
