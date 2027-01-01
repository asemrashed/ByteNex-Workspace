"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, FolderPlus, PlusCircle } from "lucide-react";
import {
  toggleDailyReaction,
  type AutoUserDailySummary,
} from "@/app/actions/daily-updates";
import { getRoleLabel, getRoleBadgeClass } from "@/lib/roles";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function ProgressDonut({
  achieved,
  target,
}: {
  achieved: number;
  target: number;
}) {
  const safeTarget = Math.max(target, 1);
  const pct = Math.min(100, Math.round((achieved / safeTarget) * 100));
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
      <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
        <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth="10"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute text-lg font-bold text-foreground">{pct}%</span>
      </div>

      <div className="w-full space-y-2 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target (Should Be)</span>
            <span className="font-semibold text-foreground">{target}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full w-full rounded-full bg-slate-400/50" />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Achieved Today</span>
            <span className="font-semibold text-primary">{achieved}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DailyUpdatesClient({
  initialSummaries,
}: {
  initialSummaries: AutoUserDailySummary[];
}) {
  const [summaries, setSummaries] = useState(initialSummaries);
  const [selected, setSelected] = useState<AutoUserDailySummary | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleReact(targetUserId: string, dateStr: string, emoji: string) {
    // Optimistic update
    setSummaries((prev) =>
      prev.map((s) => {
        if (s.userId !== targetUserId) return s;
        const reactions = s.reactions.map((r) => {
          if (r.emoji !== emoji) return r;
          const nextReacted = !r.reactedByMe;
          return {
            ...r,
            reactedByMe: nextReacted,
            count: Math.max(0, r.count + (nextReacted ? 1 : -1)),
          };
        });
        const updated = { ...s, reactions };
        if (selected?.userId === targetUserId) setSelected(updated);
        return updated;
      })
    );

    startTransition(async () => {
      try {
        await toggleDailyReaction(targetUserId, dateStr, emoji);
        router.refresh();
      } catch {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {summaries.map((s) => {
          const totalActivity =
            s.projectsCreated.length +
            s.tasksCreated.length +
            s.tasksCompleted.length +
            s.tasksInProgress.length;
          const pct = Math.min(
            100,
            Math.round((s.achievedCount / Math.max(s.targetCount, 1)) * 100)
          );

          return (
            <div
              key={s.userId}
              onClick={() => setSelected(s)}
              className="flex cursor-pointer flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:border-primary/50 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-foreground">
                    {s.name}
                  </h3>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${getRoleBadgeClass(
                      s.role
                    )}`}
                  >
                    {getRoleLabel(s.role)}
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-primary">
                  {pct}%
                </span>
              </div>

              {/* Compact summary counts */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{s.tasksCompleted.length} completed</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{s.tasksInProgress.length} in progress</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-2.5 py-1.5 text-blue-700 dark:text-blue-300">
                  <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{s.tasksCreated.length} tasks added</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-muted-foreground">
                  <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>{s.projectsCreated.length} projects</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Emoji Reactions (stop propagation so clicking emoji doesn't open modal) */}
              <div
                className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                {s.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleReact(s.userId, s.date, r.emoji)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors",
                      r.reactedByMe
                        ? "border-primary bg-accent font-semibold text-primary"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    )}
                  >
                    <span>{r.emoji}</span>
                    {r.count > 0 && <span className="tabular-nums">{r.count}</span>}
                  </button>
                ))}
                {totalActivity === 0 && (
                  <span className="ml-auto text-[10px] text-muted-foreground">
                    Quiet day
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Daily Update Detail Modal with Progress Chart */}
      <Dialog open={Boolean(selected)} onOpenChange={(next) => !next && setSelected(null)}>
        <DialogContent onClose={() => setSelected(null)} className="sm:max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name} — Daily Progress</DialogTitle>
                <DialogDescription>
                  {selected.date} · Auto-tracked from workspace activity
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <ProgressDonut
                    achieved={selected.achievedCount}
                    target={selected.targetCount}
                  />
                </div>

                {/* Activity lists */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                      Completed ({selected.tasksCompleted.length})
                    </h4>
                    {selected.tasksCompleted.length === 0 ? (
                      <p className="text-xs text-muted-foreground">None yet today</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {selected.tasksCompleted.map((t) => (
                          <li key={t.id}>
                            <Link
                              href={`/projects/${t.projectId}`}
                              className="hover:text-primary hover:underline"
                            >
                              • {t.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase text-amber-600 dark:text-amber-400">
                      In Progress ({selected.tasksInProgress.length})
                    </h4>
                    {selected.tasksInProgress.length === 0 ? (
                      <p className="text-xs text-muted-foreground">None yet today</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {selected.tasksInProgress.map((t) => (
                          <li key={t.id}>
                            <Link
                              href={`/projects/${t.projectId}`}
                              className="hover:text-primary hover:underline"
                            >
                              • {t.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase text-blue-600 dark:text-blue-400">
                      Tasks Created ({selected.tasksCreated.length})
                    </h4>
                    {selected.tasksCreated.length === 0 ? (
                      <p className="text-xs text-muted-foreground">None today</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {selected.tasksCreated.map((t) => (
                          <li key={t.id}>
                            <Link
                              href={`/projects/${t.projectId}`}
                              className="hover:text-primary hover:underline"
                            >
                              • {t.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                      Projects Created ({selected.projectsCreated.length})
                    </h4>
                    {selected.projectsCreated.length === 0 ? (
                      <p className="text-xs text-muted-foreground">None today</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {selected.projectsCreated.map((p) => (
                          <li key={p.id}>
                            <Link
                              href={`/projects/${p.id}`}
                              className="hover:text-primary hover:underline"
                            >
                              • {p.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Reactions inside modal */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    React:
                  </span>
                  {selected.reactions.map((r) => (
                    <button
                      key={r.emoji}
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        handleReact(selected.userId, selected.date, r.emoji)
                      }
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                        r.reactedByMe
                          ? "border-primary bg-accent font-semibold text-primary"
                          : "border-border bg-background text-muted-foreground hover:bg-muted"
                      )}
                    >
                      <span>{r.emoji}</span>
                      {r.count > 0 && <span className="tabular-nums">{r.count}</span>}
                    </button>
                  ))}
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
