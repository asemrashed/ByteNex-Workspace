"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export type ChartTaskEvent = {
  createdAt: string;
  updatedAt: string;
  status: string;
};

type RangeMode = "weekly" | "monthly" | "yearly";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function getLastMonthValue(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function getMonthOptions(): { value: string; label: string }[] {
  const now = new Date();
  const list: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    list.push({ value, label: `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}` });
  }
  return list;
}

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

function RangeSelector({
  mode,
  setMode,
  selectedMonth,
  setSelectedMonth,
  monthOptions,
}: {
  mode: RangeMode;
  setMode: (m: RangeMode) => void;
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  monthOptions: { value: string; label: string }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {mode === "monthly" && (
        <select
          aria-label="Select month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="h-7 rounded-md border border-border bg-background px-2 text-[11px] text-foreground"
        >
          {monthOptions.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      )}
      <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
        {(["weekly", "monthly", "yearly"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setMode(r)}
            className={cn(
              "rounded-md px-2 py-1 font-medium capitalize transition-colors",
              mode === r
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {r === "weekly" ? "Week" : r === "monthly" ? "Month" : "Year"}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Dual-line smooth Company Growth chart:
 * - Default: Current Week (7 days)
 * - Month: All days of selected month (default: last month)
 * - Year: All 12 months
 */
export function CompanyGrowthChart({ tasks }: { tasks: ChartTaskEvent[] }) {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [mode, setMode] = useState<RangeMode>("weekly");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLastMonthValue());

  const data = useMemo(() => {
    const now = new Date();
    const points: { label: string; planned: number; actual: number }[] = [];

    if (mode === "weekly") {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i, 23, 59, 59));
        points.push({
          label: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
          planned: tasks.filter((t) => new Date(t.createdAt) <= d).length,
          actual: tasks.filter((t) => t.status === "DONE" && new Date(t.updatedAt) <= d).length,
        });
      }
    } else if (mode === "monthly") {
      const [y, m] = selectedMonth.split("-").map(Number);
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(Date.UTC(y, m - 1, day, 23, 59, 59));
        points.push({
          label: day === 1 || day % 5 === 0 || day === daysInMonth ? String(day) : "",
          planned: tasks.filter((t) => new Date(t.createdAt) <= d).length,
          actual: tasks.filter((t) => t.status === "DONE" && new Date(t.updatedAt) <= d).length,
        });
      }
    } else {
      for (let i = 11; i >= 0; i--) {
        const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
        points.push({
          label: MONTH_NAMES[end.getUTCMonth()],
          planned: tasks.filter((t) => new Date(t.createdAt) <= end).length,
          actual: tasks.filter((t) => t.status === "DONE" && new Date(t.updatedAt) <= end).length,
        });
      }
    }
    return points;
  }, [tasks, mode, selectedMonth]);

  const width = 460;
  const height = 210;
  const padL = 18;
  const padR = 72;
  const padT = 36;
  const padB = 28;
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.planned, d.actual]));
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const mapX = (i: number) => padL + (i / Math.max(1, data.length - 1)) * innerW;
  const mapY = (v: number) => padT + innerH - (v / maxVal) * innerH;

  const plannedPts = data.map((d, i) => ({ x: mapX(i), y: mapY(d.planned) }));
  const actualPts = data.map((d, i) => ({ x: mapX(i), y: mapY(d.actual) }));
  const lastPlanned = plannedPts[plannedPts.length - 1];
  const lastActual = actualPts[actualPts.length - 1];
  const latest = data[data.length - 1];

  let plannedLabelY = lastPlanned.y - 24;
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
          <div className="mt-0.5 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#9b51e0]" /> Plan
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#f05a37]" /> Actual
            </span>
          </div>
        </div>

        <RangeSelector
          mode={mode}
          setMode={setMode}
          selectedMonth={selectedMonth}
          setSelectedMonth={setSelectedMonth}
          monthOptions={monthOptions}
        />
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line
              key={t}
              x1={padL}
              x2={width - padR}
              y1={padT + innerH * t}
              y2={padT + innerH * t}
              stroke="hsl(var(--border))"
              strokeWidth="1"
              strokeDasharray="3 4"
              opacity={0.7}
            />
          ))}

          <line
            x1={lastPlanned.x}
            x2={lastPlanned.x}
            y1={8}
            y2={height - padB}
            stroke="hsl(var(--foreground))"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            opacity={0.45}
          />

          <path d={buildSmoothPath(plannedPts)} fill="none" stroke="#9b51e0" strokeWidth="2.8" strokeLinecap="round" />
          <path d={buildSmoothPath(actualPts)} fill="none" stroke="#f05a37" strokeWidth="2.8" strokeLinecap="round" />

          <circle cx={lastPlanned.x} cy={lastPlanned.y} r="6" fill="hsl(var(--card))" stroke="#9b51e0" strokeWidth="3" />
          <circle cx={lastActual.x} cy={lastActual.y} r="6" fill="hsl(var(--card))" stroke="#f05a37" strokeWidth="3" />

          <g transform={`translate(${lastPlanned.x - 26}, ${Math.max(2, plannedLabelY)})`}>
            <rect width="58" height="22" rx="11" fill="#9b51e0" />
            <text x="29" y="14.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffff">
              {latest.planned}
            </text>
          </g>
          <g transform={`translate(${lastActual.x - 26}, ${Math.min(height - padB - 14, actualLabelY)})`}>
            <rect width="58" height="22" rx="11" fill="#f05a37" />
            <text x="29" y="14.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffff">
              {latest.actual}
            </text>
          </g>

          {data.map((d, i) =>
            d.label ? (
              <text
                key={`${d.label}-${i}`}
                x={mapX(i)}
                y={height - 8}
                textAnchor="middle"
                fontSize="9.5"
                fill="hsl(var(--muted-foreground))"
              >
                {d.label}
              </text>
            ) : null
          )}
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
 * GitHub-style Activity Heatmap:
 * - Week (default): 7 boxes (1 row, current 7 days)
 * - Month: days of selected month (default: last month) in 7 cols (4-5 rows)
 * - Year: 12 months in 2 rows of 6
 */
export function ActivityHeatmapChart({
  activityTimestamps,
}: {
  activityTimestamps: string[];
}) {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [mode, setMode] = useState<RangeMode>("weekly");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLastMonthValue());

  const dayCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ts of activityTimestamps) {
      const k = ts.slice(0, 10);
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [activityTimestamps]);

  const monthCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ts of activityTimestamps) {
      const k = ts.slice(0, 7);
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [activityTimestamps]);

  const cells = useMemo(() => {
    const now = new Date();
    if (mode === "weekly") {
      const list: { key: string; label: string; shortLabel: string; count: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
        const key = d.toISOString().slice(0, 10);
        list.push({
          key,
          label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
          shortLabel: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
          count: dayCounts.get(key) ?? 0,
        });
      }
      return list;
    }

    if (mode === "monthly") {
      const [y, m] = selectedMonth.split("-").map(Number);
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const list: { key: string; label: string; shortLabel: string; count: number }[] = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(Date.UTC(y, m - 1, day));
        const key = d.toISOString().slice(0, 10);
        list.push({
          key,
          label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
          shortLabel: String(day),
          count: dayCounts.get(key) ?? 0,
        });
      }
      return list;
    }

    // Yearly: 12 months in 2 rows of 6
    const list: { key: string; label: string; shortLabel: string; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      list.push({
        key,
        label: `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
        shortLabel: MONTH_NAMES[d.getUTCMonth()],
        count: monthCounts.get(key) ?? 0,
      });
    }
    return list;
  }, [mode, selectedMonth, dayCounts, monthCounts]);

  const totalCount = cells.reduce((s, c) => s + c.count, 0);

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Activity Chart</h2>
          <p className="text-[11px] text-muted-foreground">
            {totalCount} action{totalCount === 1 ? "" : "s"} ·{" "}
            {mode === "weekly"
              ? "current week (7 days)"
              : mode === "monthly"
                ? monthOptions.find((o) => o.value === selectedMonth)?.label || selectedMonth
                : "last 12 months"}
          </p>
        </div>

        <RangeSelector
          mode={mode}
          setMode={setMode}
          selectedMonth={selectedMonth}
          setSelectedMonth={setSelectedMonth}
          monthOptions={monthOptions}
        />
      </div>

      {/* Grid: Week = 7 cols (1 row), Month = 7 cols (4–5 rows), Year = 6 cols (2 rows) */}
      <div
        className={cn(
          "grid gap-2",
          mode === "yearly" ? "grid-cols-6" : "grid-cols-7"
        )}
      >
        {cells.map((c) => (
          <div
            key={c.key}
            title={`${c.label}: ${c.count} activit${c.count === 1 ? "y" : "ies"}`}
            className={cn(
              "flex flex-col items-center justify-center rounded-lg border border-transparent transition-transform hover:scale-105",
              mode === "weekly"
                ? "aspect-square"
                : mode === "monthly"
                  ? "aspect-square"
                  : "h-16",
              getHeatColor(c.count)
            )}
          >
            <span
              className={cn(
                "font-medium",
                mode === "monthly" ? "text-[10px]" : "text-[11px]",
                c.count > 0 ? "text-white drop-shadow-sm" : "text-muted-foreground"
              )}
            >
              {c.shortLabel}
            </span>
            {mode !== "monthly" && (
              <span
                className={cn(
                  "text-[10px] font-bold tabular-nums",
                  c.count > 0 ? "text-white/95" : "text-muted-foreground/60"
                )}
              >
                {c.count}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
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
