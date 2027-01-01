"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutGrid,
  List,
  Edit3,
  Trash2,
  ChevronDown,
  Search,
  X,
} from "lucide-react";
import {
  updateProject,
  deleteProject,
  type ProjectDTO,
} from "@/app/actions/projects";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectOption } from "@/components/ui/select";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CardActionMenu } from "@/components/ui/card-action-menu";
import { cn } from "@/lib/utils";

type UserOption = { id: string; name: string | null; email: string };
type GroupMode = "none" | "assignee" | "status" | "visibility" | "date";
type DateSort = "newest" | "oldest";
type DateFilter = "all" | "custom";
type DropdownKey = "assignee" | "status" | "visibility" | "date" | null;

const PAGE_SIZE = 5;

const statusVariant: Record<
  string,
  "default" | "secondary" | "destructive" | "outline" | "success" | "warning"
> = {
  PLANNING: "outline",
  ACTIVE: "success",
  ON_HOLD: "warning",
  COMPLETED: "default",
  CANCELLED: "destructive",
};

const STATUS_OPTIONS = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"];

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
        <div className="absolute left-0 top-11 z-30 min-w-[220px] rounded-xl border border-border bg-popover p-2 shadow-xl">
          {children}
        </div>
      )}
    </div>
  );
}

export function ProjectsClient({
  projects,
  users,
  canManageAll,
}: {
  projects: ProjectDTO[];
  users: UserOption[];
  canManageAll: boolean;
}) {
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [openDropdown, setOpenDropdown] = useState<DropdownKey>(null);

  const [search, setSearch] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [dateSort, setDateSort] = useState<DateSort>("newest");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sectionPages, setSectionPages] = useState<Record<string, number>>({});

  const [editing, setEditing] = useState<ProjectDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProjectDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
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

  const assignees = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.assignee) map.set(p.assignee.id, p.assignee.name || p.assignee.email);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.description || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (assigneeFilter === "unassigned" && p.assignee !== null) return false;
      if (
        assigneeFilter !== "all" &&
        assigneeFilter !== "unassigned" &&
        p.assignee?.id !== assigneeFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (visibilityFilter === "public" && p.isPrivate) return false;
      if (visibilityFilter === "private" && !p.isPrivate) return false;

      if (dateFilter === "custom") {
        const d = new Date(p.createdAt);
        if (dateFrom && d < new Date(dateFrom)) return false;
        if (dateTo) {
          const end = new Date(dateTo);
          end.setUTCHours(23, 59, 59, 999);
          if (d > end) return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) =>
      dateSort === "oldest"
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [
    projects,
    search,
    assigneeFilter,
    statusFilter,
    visibilityFilter,
    dateFilter,
    dateFrom,
    dateTo,
    dateSort,
  ]);

  const sections = useMemo(() => {
    if (groupMode === "none") {
      return [{ key: "all", title: "All Projects", items: filteredProjects }];
    }

    const map = new Map<string, { title: string; items: ProjectDTO[] }>();
    for (const p of filteredProjects) {
      let key = "other";
      let title = "Other";
      if (groupMode === "assignee") {
        key = p.assignee ? p.assignee.id : "unassigned";
        title = p.assignee ? p.assignee.name || p.assignee.email : "Unassigned";
      } else if (groupMode === "status") {
        key = p.status;
        title = p.status.replace("_", " ");
      } else if (groupMode === "visibility") {
        key = p.isPrivate ? "private" : "public";
        title = p.isPrivate ? "Restricted" : "Company-wide";
      } else if (groupMode === "date") {
        const d = new Date(p.createdAt);
        key = d.toISOString().slice(0, 10);
        title = d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      }
      if (!map.has(key)) map.set(key, { title, items: [] });
      map.get(key)!.items.push(p);
    }

    return [...map.entries()].map(([key, val]) => ({
      key,
      title: val.title,
      items: val.items,
    }));
  }, [filteredProjects, groupMode]);

  const hasAnyFilter =
    search !== "" ||
    assigneeFilter !== "all" ||
    statusFilter !== "all" ||
    visibilityFilter !== "all" ||
    dateFilter !== "all" ||
    groupMode !== "none";

  function resetFilters() {
    setSearch("");
    setAssigneeFilter("all");
    setStatusFilter("all");
    setVisibilityFilter("all");
    setDateFilter("all");
    setDateFrom("");
    setDateTo("");
    setDateSort("newest");
    setGroupMode("none");
    setSectionPages({});
  }

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending || !editing) return;
    setError(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await updateProject(editing.id, fd);
        setEditing(null);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to update project");
      }
    });
  }

  function handleConfirmDelete() {
    if (isPending || !confirmDelete) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteProject(confirmDelete.id);
        setConfirmDelete(null);
        router.refresh();
      } catch (err: any) {
        setConfirmDelete(null);
        setError(err?.message || "Failed to delete project");
      }
    });
  }

  function renderItems(items: ProjectDTO[]) {
    if (viewMode === "list") {
      return (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="p-3.5">Project</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Visibility</th>
                <th className="p-3.5">Created</th>
                {canManageAll && <th className="p-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((project) => (
                <tr
                  key={project.id}
                  className="border-b border-border last:border-0 hover:bg-muted/30"
                >
                  <td className="p-3.5">
                    <Link
                      href={`/projects/${project.id}`}
                      className="font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {project.name}
                    </Link>
                    {project.description && (
                      <p className="line-clamp-1 max-w-xs text-xs text-muted-foreground">
                        {project.description}
                      </p>
                    )}
                  </td>
                  <td className="p-3.5">
                    <Badge variant={statusVariant[project.status] || "outline"}>
                      {project.status.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {project.assignee
                      ? project.assignee.name || project.assignee.email
                      : "Unassigned"}
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {project.isPrivate ? "Restricted" : "Company-wide"}
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {new Date(project.createdAt).toLocaleDateString()}
                  </td>
                  {canManageAll && (
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setError(null);
                            setEditing(project);
                          }}
                          className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setError(null);
                            setConfirmDelete(project);
                          }}
                          className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((project) => (
          <Link
            key={project.id}
            href={`/projects/${project.id}`}
            className="group block"
          >
            <Card className="h-full border-border shadow-sm transition-shadow hover:shadow-md">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="line-clamp-1 text-base group-hover:text-primary">
                    {project.name}
                  </CardTitle>
                  <div className="flex items-center gap-1">
                    <Badge variant={statusVariant[project.status] || "outline"}>
                      {project.status.replace("_", " ")}
                    </Badge>
                    {canManageAll && (
                      <CardActionMenu
                        onEdit={() => {
                          setError(null);
                          setEditing(project);
                        }}
                        onDelete={() => {
                          setError(null);
                          setConfirmDelete(project);
                        }}
                      />
                    )}
                  </div>
                </div>
                <CardDescription className="line-clamp-2 min-h-[40px]">
                  {project.description || "No description provided."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between border-t border-border pt-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    {project.assignee
                      ? project.assignee.name || project.assignee.email
                      : "Unassigned"}
                  </span>
                  <span className="shrink-0">
                    {project.isPrivate ? "Restricted" : "Company-wide"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Split Filter/Group Toolbar (matching /tasks) */}
      <div
        ref={toolbarRef}
        className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search projects..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-44 pl-8 text-xs sm:w-52"
            />
          </div>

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
              {[
                { id: "all", name: "All Assignees" },
                { id: "unassigned", name: "Unassigned" },
                ...assignees,
              ].map((a) => (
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

          <SplitFilterButton
            label="By Status"
            active={groupMode === "status"}
            hasFilter={statusFilter !== "all"}
            dropdownOpen={openDropdown === "status"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "status" ? "none" : "status"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "status" ? null : "status"))
            }
          >
            <div className="space-y-1">
              {["all", ...STATUS_OPTIONS].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s);
                    setOpenDropdown(null);
                    setSectionPages({});
                  }}
                  className={cn(
                    "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                    statusFilter === s && "bg-accent font-semibold text-primary"
                  )}
                >
                  {s === "all" ? "All Statuses" : s.replace("_", " ")}
                </button>
              ))}
            </div>
          </SplitFilterButton>

          <SplitFilterButton
            label="By Visibility"
            active={groupMode === "visibility"}
            hasFilter={visibilityFilter !== "all"}
            dropdownOpen={openDropdown === "visibility"}
            onToggleGroup={() => {
              setGroupMode((m) => (m === "visibility" ? "none" : "visibility"));
              setSectionPages({});
            }}
            onToggleDropdown={() =>
              setOpenDropdown((d) => (d === "visibility" ? null : "visibility"))
            }
          >
            <div className="space-y-1">
              {[
                { key: "all", label: "All Projects" },
                { key: "public", label: "Company-wide" },
                { key: "private", label: "Restricted" },
              ].map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => {
                    setVisibilityFilter(v.key);
                    setOpenDropdown(null);
                    setSectionPages({});
                  }}
                  className={cn(
                    "flex w-full rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted",
                    visibilityFilter === v.key && "bg-accent font-semibold text-primary"
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </SplitFilterButton>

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

          {hasAnyFilter && (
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

        <div className="flex items-center self-start rounded-lg border border-border bg-card p-0.5 lg:self-auto">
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

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {filteredProjects.length === 0 ? (
        <Card className="p-12 text-center">
          <CardTitle className="text-base font-medium">No projects found</CardTitle>
          <CardDescription className="mt-1">
            Try adjusting your filters or create a new project.
          </CardDescription>
        </Card>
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
                        className="rounded-md border border-border bg-card px-2 py-1 font-medium hover:bg-muted disabled:opacity-40"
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
                        className="rounded-md border border-border bg-card px-2 py-1 font-medium hover:bg-muted disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
                {renderItems(slice)}
              </section>
            );
          })}
        </div>
      )}

      {/* Edit Project Modal */}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(next) => {
          if (!next && !isPending) setEditing(null);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setEditing(null);
          }}
        >
          {editing && (
            <>
              <DialogHeader>
                <DialogTitle>Edit Project</DialogTitle>
                <DialogDescription>
                  Update project details, status, or assignee.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleUpdate} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="list-edit-name">Project Name</Label>
                  <Input
                    id="list-edit-name"
                    name="name"
                    defaultValue={editing.name}
                    required
                    maxLength={120}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="list-edit-desc">Description</Label>
                  <Textarea
                    id="list-edit-desc"
                    name="description"
                    defaultValue={editing.description || ""}
                    rows={3}
                    maxLength={2000}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="list-edit-status">Status</Label>
                    <Select
                      id="list-edit-status"
                      name="status"
                      defaultValue={editing.status}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <SelectOption key={s} value={s}>
                          {s.replace("_", " ")}
                        </SelectOption>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="list-edit-assignee">Assignee</Label>
                    <select
                      id="list-edit-assignee"
                      name="assigneeId"
                      defaultValue={editing.assigneeId || ""}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name ? `${u.name} (${u.email})` : u.email}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isPending}>
                    {isPending ? "Saving..." : "Save Changes"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
        title="Delete Project?"
        description={`Permanently delete "${confirmDelete?.name}" and all its tasks, comments, and project files?`}
        confirmLabel="Delete Project"
        loading={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
