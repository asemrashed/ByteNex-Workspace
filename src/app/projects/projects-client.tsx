"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Edit3, Trash2 } from "lucide-react";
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
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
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
  const [editing, setEditing] = useState<ProjectDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProjectDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {projects.length} project{projects.length === 1 ? "" : "s"} shown
        </span>

        <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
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

      {projects.length === 0 ? (
        <Card className="p-12 text-center">
          <CardTitle className="text-base font-medium">No projects found</CardTitle>
          <CardDescription className="mt-1">
            Get started by creating a new project.
          </CardDescription>
        </Card>
      ) : viewMode === "list" ? (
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
              {projects.map((project) => (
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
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
                      <SelectOption value="PLANNING">Planning</SelectOption>
                      <SelectOption value="ACTIVE">Active</SelectOption>
                      <SelectOption value="ON_HOLD">On Hold</SelectOption>
                      <SelectOption value="COMPLETED">Completed</SelectOption>
                      <SelectOption value="CANCELLED">Cancelled</SelectOption>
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
