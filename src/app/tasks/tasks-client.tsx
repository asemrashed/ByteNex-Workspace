"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, ChevronDown, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
  createdAt: string;
  project: { id: string; name: string };
  assignee: { id: string; name: string | null; email: string } | null;
};

type GroupMode = "none" | "assignee" | "project" | "urgency" | "date";
type DateSort = "newest" | "oldest" | "due_soon";
type DateFilter = "all" | "overdue" | "week" | "custom";
type DropdownKey = "assignee" | "project" | "urgency" | "date" | null;

const PAGE_SIZE = 5;

const STATUS_LABELS: Record<string, string> = {
  BACKLOG: "Backlog",
  TO_DO: "To Do",
  IN_PROGRESS: "In Progress",
  REVIEW: "Review",
  TESTING: "Testing",
  DONE: "Done",
  BLOCKED: "Blocked",
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "secondary",
  MEDIUM: "outline",
  HIGH: "default",
  URGENT: "destructive",
};

const PRIORITY_ORDER: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function SplitFilterButton({
  label,
  active,
  hasFilter,
  dropdownOpen,
  onToggleGroup,
  onToggleDropdown,
  children,
}: {
  label: string;
  active: boolean;
  hasFilter: boolean;
  dropdownOpen: boolean;
  onToggleGroup: () => void;
  onToggleDropdown: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <div
        className={cn(
          "inline-flex h-9 overflow-hidden rounded-lg border text-xs font-medium transition-colors",
          active || hasFilter
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-foreground"
        )}
      >
        <button
          type="button"
          onClick={onToggleGroup}
          className={cn(
            "px-3 py-1.5 transition-colors",
            active || hasFilter ? "hover:bg-primary/90" : "hover:bg-muted"
          )}
        >
          {label}
        </button>
        <button
          type="button"
          aria-label={`Filter by ${label}`}
          onClick={onToggleDropdown}
          className={cn(
            "flex items-center justify-center border-l px-2 transition-colors",
            active || hasFilter
              ? "border-primary-foreground/25 hover:bg-primary/90"
              : "border-border hover:bg-muted"
          )}
        >
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform",
              dropdownOpen && "rotate-180"
            )}
          />
        </button>
      </div>

      {dropdownOpen && (
        <div className="absolute left-0 top-11 z-30 min-w-[230px] rounded-xl border border-border bg-popover p-2 shadow-xl">
          {children}
        </div>
      )}
    </div>
  );
}

export function TasksClient({
  tasks,
  initialAssigneeFilter = "all",
}: {
  tasks: TaskRow[];
  initialAssigneeFilter?: string;
}) {
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [openDropdown, setOpenDropdown] = useState<DropdownKey>(null);

  // Filters
  const [assigneeFilter, setAssigneeFilter] = useState<string>(initialAssigneeFilter);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [urgencyFilter, setUrgencyFilter] = useState<string>("all");
  const [dateSort, setDateSort] = useState<DateSort>("newest");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // Per-section pagination map: sectionKey -> page number (1-based)
  const [sectionPages, setSectionPages] = useState<Record<string, number>>({});

  const toolbarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const projects = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks) map.set(t.project.id, t.project.name);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const assignees = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks) {
      if (t.assignee) {
        map.set(t.assignee.id, t.assignee.name || t.assignee.email);
      }
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setUTCHours(0, 0, 0, 0);
    const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);

    const list = tasks.filter((t) => {
      if (assigneeFilter === "unassigned" && t.assignee !== null) return false;
      if (
        assigneeFilter !== "all" &&
        assigneeFilter !== "unassigned" &&
        t.assignee?.id !== assigneeFilter
      ) {
        return false;
      }

      if (projectFilter !== "all" && t.project.id !== projectFilter) return false;
      if (urgencyFilter !== "all" && t.priority !== urgencyFilter) return false;

      if (dateFilter === "overdue") {
        if (!t.dueDate || t.status === "DONE" || new Date(t.dueDate) >= todayStart) {
          return false;
        }
      } else if (dateFilter === "week") {
        if (!t.dueDate || t.status === "DONE") return false;
        const d = new Date(t.dueDate);
        if (d < todayStart || d > weekEnd) return false;
      } else if (dateFilter === "custom") {
        const refDate = new Date(t.dueDate || t.createdAt);
        if (dateFrom && refDate < new Date(dateFrom)) return false;
        if (dateTo) {
          const end = new Date(dateTo);
          end.setUTCHours(23, 59, 59, 999);
          if (refDate > end) return false;
        }
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (dateSort === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (dateSort === "due_soon") {
        const ad = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bd = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ad - bd;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    tasks,
    assigneeFilter,
    projectFilter,
    urgencyFilter,
    dateFilter,
    dateFrom,
    dateTo,
    dateSort,
  ]);

  const sections = useMemo(() => {
    if (groupMode === "none") {
      return [{ key: "all", title: "All Tasks", items: filteredTasks }];
    }

    const map = new Map<string, { title: string; order: number; items: TaskRow[] }>();

    for (const t of filteredTasks) {
      let key = "other";
      let title = "Other";
      let order = 99;

      if (groupMode === "assignee") {
        key = t.assignee ? t.assignee.id : "unassigned";
        title = t.assignee ? t.assignee.name || t.assignee.email : "Unassigned";
        order = t.assignee ? 0 : 1;
      } else if (groupMode === "project") {
        key = t.project.id;
        title = t.project.name;
        order = 0;
      } else if (groupMode === "urgency") {
        key = t.priority;
        title = t.priority;
        order = PRIORITY_ORDER[t.priority] ?? 99;
      } else if (groupMode === "date") {
        if (!t.dueDate) {
          key = "no-due";
          title = "No Due Date";
          order = 9999999999999;
        } else {
          const d = new Date(t.dueDate);
          key = d.toISOString().slice(0, 10);
          title = d.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          order = dateSort === "oldest" ? d.getTime() : -d.getTime();
        }
      }

      if (!map.has(key)) map.set(key, { title, order, items: [] });
      map.get(key)!.items.push(t);
    }

    return [...map.entries()]
      .sort((a, b) => a[1].order - b[1].order || a[1].title.localeCompare(b[1].title))
      .map(([key, val]) => ({ key, title: val.title, items: val.items }));
  }, [filteredTasks, groupMode, dateSort]);

  const hasAnyFilter =
    assigneeFilter !== "all" ||
    projectFilter !== "all" ||
    urgencyFilter !== "all" ||
    dateFilter !== "all";

  function resetFilters() {
    setAssigneeFilter("all");
    setProjectFilter("all");
    setUrgencyFilter("all");
    setDateFilter("all");
    setDateFrom("");
    setDateTo("");
    setDateSort("newest");
    setGroupMode("none");
    setSectionPages({});
  }

  function renderTaskItems(items: TaskRow[]) {
    if (viewMode === "list") {
      return (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="p-3.5">Task</th>
                <th className="p-3.5">Project</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Due</th>
              </tr>
            </thead>
            <tbody>
              {items.map((task) => (
                <tr
                  key={task.id}
                  className="border-b border-border last:border-0 hover:bg-muted/30"
                >
                  <td className="p-3.5">
                    <Link
                      href={`/projects/${task.project.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {task.title}
                    </Link>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    <Link
                      href={`/projects/${task.project.id}`}
                      className="hover:underline"
                    >
                      {task.project.name}
                    </Link>
                  </td>
                  <td className="p-3.5 text-xs font-medium text-foreground">
                    {STATUS_LABELS[task.status] || task.status}
                  </td>
                  <td className="p-3.5">
                    <Badge variant={(PRIORITY_COLORS[task.priority] as any) || "outline"}>
                      {task.priority}
                    </Badge>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {task.assignee
                      ? task.assignee.name || task.assignee.email
                      : "Unassigned"}
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {task.dueDate
                      ? new Date(task.dueDate).toLocaleDateString()
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((task) => (
          <li
            key={task.id}
            className="flex flex-col justify-between space-y-3 rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/projects/${task.project.id}`}
                  className="text-base font-semibold leading-snug text-foreground hover:text-primary"
                >
                  {task.title}
                </Link>
                <Badge variant={(PRIORITY_COLORS[task.priority] as any) || "outline"}>
                  {task.priority}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Project:{" "}
                <Link
                  href={`/projects/${task.project.id}`}
                  className="font-medium text-foreground hover:underline"
                >
                  {task.project.name}
                </Link>
              </p>
              {task.description && (
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {task.description}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <span className="font-medium text-foreground">
                {STATUS_LABELS[task.status] || task.status}
              </span>
              <span className="text-muted-foreground">
                {task.assignee
                  ? task.assignee.name || task.assignee.email
                  : "Unassigned"}
              </span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-5">
      {/* Split Group/Filter Toolbar + View Toggle */}
      <div
        ref={toolbarRef}
        className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* By Assignee */}
          <SplitFilterButton
            label="By Assignee"
            active={groupMode === "assignee"}
            hasFilter={assigneeFilter !== "all"}
            dropdownOpen={openDropdown === "assignee"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "assignee" ? "none" : "assignee"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "assignee" ? null : "assignee"))
            }
          >
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setAssigneeFilter("all");
                  setOpenDropdown(null);
                  setSectionPages({});
                }}
                className={cn(
                  "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                  assigneeFilter === "all" && "bg-accent font-semibold text-primary"
                )}
              >
                All Assignees
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssigneeFilter("unassigned");
                  setOpenDropdown(null);
                  setSectionPages({});
                }}
                className={cn(
                  "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                  assigneeFilter === "unassigned" && "bg-accent font-semibold text-primary"
                )}
              >
                Unassigned
              </button>
              {assignees.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setAssigneeFilter(a.id);
                    setOpenDropdown(null);
                    setSectionPages({});
                  }}
                  className={cn(
                    "flex w-full truncate rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                    assigneeFilter === a.id && "bg-accent font-semibold text-primary"
                  )}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </SplitFilterButton>

          {/* By Project */}
          <SplitFilterButton
            label="By Project"
            active={groupMode === "project"}
            hasFilter={projectFilter !== "all"}
            dropdownOpen={openDropdown === "project"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "project" ? "none" : "project"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "project" ? null : "project"))
            }
          >
            <div className="max-h-60 space-y-1 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setProjectFilter("all");
                  setOpenDropdown(null);
                  setSectionPages({});
                }}
                className={cn(
                  "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                  projectFilter === "all" && "bg-accent font-semibold text-primary"
                )}
              >
                All Projects
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProjectFilter(p.id);
                    setOpenDropdown(null);
                    setSectionPages({});
                  }}
                  className={cn(
                    "flex w-full truncate rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                    projectFilter === p.id && "bg-accent font-semibold text-primary"
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </SplitFilterButton>

          {/* By Urgency */}
          <SplitFilterButton
            label="By Urgency"
            active={groupMode === "urgency"}
            hasFilter={urgencyFilter !== "all"}
            dropdownOpen={openDropdown === "urgency"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "urgency" ? "none" : "urgency"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "urgency" ? null : "urgency"))
            }
          >
            <div className="space-y-1">
              {(["all", "URGENT", "HIGH", "MEDIUM", "LOW"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setUrgencyFilter(lvl);
                    setOpenDropdown(null);
                    setSectionPages({});
                  }}
                  className={cn(
                    "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                    urgencyFilter === lvl && "bg-accent font-semibold text-primary"
                  )}
                >
                  {lvl === "all" ? "All Priorities" : lvl}
                </button>
              ))}
            </div>
          </SplitFilterButton>

          {/* By Date */}
          <SplitFilterButton
            label="By Date"
            active={groupMode === "date"}
            hasFilter={dateFilter !== "all" || dateSort !== "newest"}
            dropdownOpen={openDropdown === "date"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "date" ? "none" : "date"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "date" ? null : "date"))
            }
          >
            <div className="space-y-2 p-1">
              <div className="space-y-1">
                <p className="px-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                  Sort Order
                </p>
                {[
                  { key: "newest", label: "New to Old" },
                  { key: "oldest", label: "Old to New" },
                  { key: "due_soon", label: "Due Soonest" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDateSort(opt.key as DateSort)}
                    className={cn(
                      "flex w-full rounded-md px-2 py-1 text-left text-xs hover:bg-muted",
                      dateSort === opt.key && "bg-accent font-semibold text-primary"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1 border-t border-border pt-2">
                <p className="px-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                  Duration
                </p>
                {[
                  { key: "all", label: "All Dates" },
                  { key: "overdue", label: "Overdue" },
                  { key: "week", label: "Next 7 Days" },
                  { key: "custom", label: "Specific Range" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setDateFilter(opt.key as DateFilter);
                      if (opt.key !== "custom") setOpenDropdown(null);
                    }}
                    className={cn(
                      "flex w-full rounded-md px-2 py-1 text-left text-xs hover:bg-muted",
                      dateFilter === opt.key && "bg-accent font-semibold text-primary"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
                {dateFilter === "custom" && (
                  <div className="space-y-1.5 px-1 pt-1">
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
                    />
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          </SplitFilterButton>

          {(hasAnyFilter || groupMode !== "none") && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center rounded-lg border border-border bg-card p-0.5 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              viewMode === "list"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              viewMode === "grid"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
        </div>
      </div>

      {/* Sections with Per-Section Pagination (5 tasks per page when grouped) */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No tasks match the current filters.
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => {
            const perPage = groupMode === "none" ? 20 : PAGE_SIZE;
            const totalPages = Math.max(1, Math.ceil(section.items.length / perPage));
            const currPage = Math.min(sectionPages[section.key] || 1, totalPages);
            const slice = section.items.slice(
              (currPage - 1) * perPage,
              currPage * perPage
            );

            return (
              <section key={section.key} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">
                    {section.title}{" "}
                    <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {section.items.length}
                    </span>
                  </h2>

                  {totalPages > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">
                        {currPage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={currPage <= 1}
                        onClick={() =>
                          setSectionPages((prev) => ({
                            ...prev,
                            [section.key]: Math.max(1, currPage - 1),
                          }))
                        }
                        className="rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={currPage >= totalPages}
                        onClick={() =>
                          setSectionPages((prev) => ({
                            ...prev,
                            [section.key]: Math.min(totalPages, currPage + 1),
                          }))
                        }
                        className="rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>

                {renderTaskItems(slice)}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
