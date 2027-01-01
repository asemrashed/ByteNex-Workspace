"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type GrowthPoint = {
  label: string;
  planned: number;
  actual: number;
};

export type ActivityDay = {
  date: string; // YYYY-MM-DD
  label: string;
  count: number;
};

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

/**
 * Dual-line smooth Company Growth chart matching the user's 1st reference image:
 * - Purple line: Planned (cumulative tasks)
 * - Coral-orange line: Actual (completed tasks)
 * - Vertical dashed line + hollow circles + floating pill labels at latest point
 */
export function CompanyGrowthChart({ data }: { data: GrowthPoint[] }) {
  const safeData =
    data.length >= 2
      ? data
      : [
          { label: "Start", planned: 0, actual: 0 },
          ...(data.length === 1 ? data : [{ label: "Today", planned: 0, actual: 0 }]),
        ];

  const width = 460;
  const height = 210;
  const padL = 20;
  const padR = 72;
  const padT = 36;
  const padB = 28;

  const maxVal = Math.max(
    1,
    ...safeData.flatMap((d) => [d.planned, d.actual])
  );

  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const mapX = (i: number) =>
    padL + (i / Math.max(1, safeData.length - 1)) * innerW;
  const mapY = (v: number) => padT + innerH - (v / maxVal) * innerH;

  const plannedPts = safeData.map((d, i) => ({ x: mapX(i), y: mapY(d.planned) }));
  const actualPts = safeData.map((d, i) => ({ x: mapX(i), y: mapY(d.actual) }));

  const lastPlanned = plannedPts[plannedPts.length - 1];
  const lastActual = actualPts[actualPts.length - 1];
  const latest = safeData[safeData.length - 1];

  // Prevent floating pills from overlapping vertically
  let plannedLabelY = lastPlanned.y - 22;
  let actualLabelY = lastActual.y + 8;
  if (Math.abs(lastPlanned.y - lastActual.y) < 30) {
    plannedLabelY = Math.min(lastPlanned.y, lastActual.y) - 28;
    actualLabelY = Math.max(lastPlanned.y, lastActual.y) + 12;
  }

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Company Growth</h2>
          <p className="text-[11px] text-muted-foreground">
            Planned vs. actual project progress
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full bg-[#9b51e0]" />
            Plan
          </span>
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f05a37]" />
            Actual
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
          {/* Subtle grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + innerH * t;
            return (
              <line
                key={t}
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="hsl(var(--border))"
                strokeWidth="1"
                strokeDasharray="3 4"
                opacity={0.7}
              />
            );
          })}
          {safeData.map((_, i) => (
            <line
              key={i}
              x1={mapX(i)}
              x2={mapX(i)}
              y1={padT}
              y2={height - padB}
              stroke="hsl(var(--border))"
              strokeWidth="1"
              strokeDasharray="3 4"
              opacity={0.45}
            />
          ))}

          {/* Latest vertical dashed marker */}
          <line
            x1={lastPlanned.x}
            x2={lastPlanned.x}
            y1={8}
            y2={height - padB}
            stroke="hsl(var(--foreground))"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            opacity={0.5}
          />

          {/* Smooth curves */}
          <path
            d={buildSmoothPath(plannedPts)}
            fill="none"
            stroke="#9b51e0"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d={buildSmoothPath(actualPts)}
            fill="none"
            stroke="#f05a37"
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {/* Hollow white dots at latest point */}
          <circle
            cx={lastPlanned.x}
            cy={lastPlanned.y}
            r="6"
            fill="hsl(var(--card))"
            stroke="#9b51e0"
            strokeWidth="3"
          />
          <circle
            cx={lastActual.x}
            cy={lastActual.y}
            r="6"
            fill="hsl(var(--card))"
            stroke="#f05a37"
            strokeWidth="3"
          />

          {/* Floating pill badges */}
          <g transform={`translate(${lastPlanned.x - 24}, ${Math.max(2, plannedLabelY)})`}>
            <rect width="58" height="22" rx="11" fill="#9b51e0" />
            <text
              x="29"
              y="14.5"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#ffffff"
            >
              {latest.planned}
            </text>
          </g>
          <g
            transform={`translate(${lastActual.x - 24}, ${Math.min(
              height - padB - 14,
              actualLabelY
            )})`}
          >
            <rect width="58" height="22" rx="11" fill="#f05a37" />
            <text
              x="29"
              y="14.5"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#ffffff"
            >
              {latest.actual}
            </text>
          </g>

          {/* X-axis labels */}
          {safeData.map((d, i) => (
            <text
              key={d.label + i}
              x={mapX(i)}
              y={height - 8}
              textAnchor="middle"
              fontSize="9.5"
              fill="hsl(var(--muted-foreground))"
            >
              {d.label}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}

function getHeatColor(count: number): string {
  if (count === 0) return "bg-muted";
  if (count === 1) return "bg-orange-200 dark:bg-orange-900/60";
  if (count <= 3) return "bg-orange-300 dark:bg-orange-700/80";
  if (count <= 6) return "bg-orange-400 dark:bg-orange-600";
  return "bg-orange-500 dark:bg-orange-500";
}

/**
 * GitHub-style Activity Heatmap matching the user's 2nd reference image:
 * - Weekly (default) and Monthly toggle
 * - Rounded square orange intensity ramp
 */
export function ActivityHeatmapChart({
  weeklyDays,
  monthlyDays,
}: {
  weeklyDays: ActivityDay[];
  monthlyDays: ActivityDay[];
}) {
  const [mode, setMode] = useState<"weekly" | "monthly">("weekly");
  const days = mode === "weekly" ? weeklyDays : monthlyDays;
  const totalCount = days.reduce((s, d) => s + d.count, 0);

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Activity Chart</h2>
          <p className="text-[11px] text-muted-foreground">
            {totalCount} action{totalCount === 1 ? "" : "s"} in{" "}
            {mode === "weekly" ? "last 5 weeks" : "last 12 months"}
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode("weekly")}
            className={cn(
              "rounded-md px-2.5 py-1 font-medium transition-colors",
              mode === "weekly"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Weekly
          </button>
          <button
            type="button"
            onClick={() => setMode("monthly")}
            className={cn(
              "rounded-md px-2.5 py-1 font-medium transition-colors",
              mode === "monthly"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Monthly
          </button>
        </div>
      </div>

      {/* Rounded square heatmap grid */}
      <div
        className={cn(
          "grid gap-1.5 sm:gap-2",
          mode === "weekly" ? "grid-cols-7" : "grid-cols-6 sm:grid-cols-12"
        )}
      >
        {days.map((d) => (
          <div
            key={d.date}
            title={`${d.label}: ${d.count} activit${d.count === 1 ? "y" : "ies"}`}
            className={cn(
              "aspect-square w-full rounded-md transition-transform hover:scale-105",
              getHeatColor(d.count)
            )}
          />
        ))}
      </div>

      {/* Bottom labels for Monthly mode */}
      {mode === "monthly" && (
        <div className="mt-2 grid grid-cols-6 gap-1 text-center text-[9px] text-muted-foreground sm:grid-cols-12">
          {days.map((d) => (
            <span key={d.date} className="truncate">
              {d.label}
            </span>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        <span>Less</span>
        <span className="h-3 w-3 rounded-sm bg-muted" />
        <span className="h-3 w-3 rounded-sm bg-orange-200 dark:bg-orange-900/60" />
        <span className="h-3 w-3 rounded-sm bg-orange-300 dark:bg-orange-700/80" />
        <span className="h-3 w-3 rounded-sm bg-orange-400 dark:bg-orange-600" />
        <span className="h-3 w-3 rounded-sm bg-orange-500" />
        <span>More</span>
      </div>
    </section>
  );
}
