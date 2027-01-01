"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  updateProject,
  archiveProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
} from "@/app/actions/projects";
import { EntityAssetsSection } from "@/components/ui/entity-assets-section";
import { ProjectNotesSection } from "@/components/ui/project-notes-section";
import { ProjectTasksView } from "@/app/projects/[id]/project-tasks-view";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TiptapEditor } from "@/components/ui/tiptap-editor";
import { Select, SelectOption } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Member = {
  userId: string;
  name: string | null;
  email: string;
  role: "ADMIN" | "MEMBER";
  joinedAt: string;
};

type UserOption = {
  id: string;
  name: string | null;
  email: string;
};

type TaskItem = {
  id: string;
  title: string;
  description: string | null;
  status: "BACKLOG" | "TO_DO" | "IN_PROGRESS" | "REVIEW" | "TESTING" | "DONE" | "BLOCKED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  startDate: string | null;
  dueDate: string | null;
  assigneeId: string | null;
  assignee: { name: string | null; email: string } | null;
  creator: { name: string | null; email: string };
  createdAt: string;
};

type ProjectDetailProps = {
  project: {
    id: string;
    name: string;
    description: string | null;
    status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
    isPrivate: boolean;
    assigneeId?: string | null;
    assignee?: { id: string; name: string | null; email: string } | null;
    createdAt: string;
    updatedAt: string;
    memberCount: number;
    members: Member[];
  };
  tasks: TaskItem[];
  allUsers: UserOption[];
  currentUserId: string;
  canManage: boolean;
};

export function ProjectDetailView({
  project,
  tasks,
  allUsers,
  currentUserId,
  canManage,
}: ProjectDetailProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDescription, setEditDescription] = useState(project.description || "");
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  async function handleUpdateProject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("description", editDescription);

    startTransition(async () => {
      try {
        await updateProject(project.id, formData);
        setIsEditing(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to update project");
      }
    });
  }

  function handleArchive() {
    if (isPending) return;
    setConfirmArchiveOpen(true);
  }

  function confirmArchive() {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        await archiveProject(project.id);
        setConfirmArchiveOpen(false);
        router.refresh();
      } catch (err: any) {
        setConfirmArchiveOpen(false);
        setError(err.message || "Failed to archive project");
      }
    });
  }

  function handleDeleteProject() {
    if (isPending) return;
    setConfirmDeleteOpen(true);
  }

  function confirmDeleteProject() {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteProject(project.id);
        setConfirmDeleteOpen(false);
        router.push("/projects");
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteOpen(false);
        setError(err.message || "Failed to delete project");
      }
    });
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (isPending || !selectedUserId) return;
    setError(null);

    startTransition(async () => {
      try {
        await addProjectMember(project.id, selectedUserId);
        setIsMemberModalOpen(false);
        setSelectedUserId("");
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to add member");
      }
    });
  }

  function handleRemoveMember(userId: string) {
    if (isPending) return;
    setConfirmRemoveUserId(userId);
  }

  function confirmRemoveMember() {
    if (isPending || !confirmRemoveUserId) return;
    const userId = confirmRemoveUserId;
    setError(null);

    startTransition(async () => {
      try {
        await removeProjectMember(project.id, userId);
        setConfirmRemoveUserId(null);
        router.refresh();
      } catch (err: any) {
        setConfirmRemoveUserId(null);
        setError(err.message || "Failed to remove member");
      }
    });
  }

  const existingMemberIds = new Set(project.members.map((m) => m.userId));
  const availableUsers = allUsers.filter((u) => !existingMemberIds.has(u.id));
  const doneCount = tasks.filter((t) => t.status === "DONE").length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">{project.name}</h1>
            <Badge variant="outline">{project.status.replace("_", " ")}</Badge>
            <Badge variant="secondary">
              {project.isPrivate ? "Restricted" : "Company-wide"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Created on {new Date(project.createdAt).toLocaleDateString()} ·{" "}
            {doneCount}/{tasks.length} tasks done ·{" "}
            Lead:{" "}
            <span className="font-medium text-foreground">
              {project.assignee
                ? project.assignee.name || project.assignee.email
                : "Unassigned"}
            </span>
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setError(null);
                setEditDescription(project.description || "");
                setIsEditing(true);
              }}
            >
              Edit Project
            </Button>
            {project.status !== "CANCELLED" && (
              <Button
                variant="outline"
                onClick={handleArchive}
                disabled={isPending}
              >
                Archive
              </Button>
            )}
            <Button
              variant="destructive"
              onClick={handleDeleteProject}
              disabled={isPending}
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              Delete Project
            </Button>
          </div>
        )}
      </div>

      {/* Row 1: Description (left) & Team Members (right) */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <Card className="h-full border-border shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Description</CardTitle>
            </CardHeader>
            <CardContent>
              {project.description ? (
                <div
                  className="tiptap-content text-sm text-foreground"
                  dangerouslySetInnerHTML={{ __html: project.description }}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No description provided for this project.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="h-full border-border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base font-medium">
                Team Members ({project.members.length})
              </CardTitle>
              {canManage && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    setSelectedUserId("");
                    setIsMemberModalOpen(true);
                  }}
                >
                  Add Member
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {project.members.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between border-b border-border py-2 text-sm last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {m.name || m.email}
                    </p>
                    <p className="text-xs text-muted-foreground">{m.role}</p>
                  </div>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-destructive hover:text-destructive"
                      onClick={() => handleRemoveMember(m.userId)}
                      disabled={isPending}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Row 2: Project Tasks Board (full width right after description & team) */}
      <ProjectTasksView
        projectId={project.id}
        projectAssigneeId={project.assigneeId ?? null}
        members={project.members}
        tasks={tasks}
      />

      {/* Row 2.5: Project Progress & Deadline Bar (right after tasks & before notes) */}
      {(() => {
        const total = tasks.length;
        const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
        const dueDates = tasks
          .map((t) => (t.dueDate ? new Date(t.dueDate).getTime() : null))
          .filter((d): d is number => d !== null);
        const startDates = tasks
          .map((t) => (t.startDate ? new Date(t.startDate).getTime() : null))
          .filter((d): d is number => d !== null);
        const latestDue = dueDates.length ? new Date(Math.max(...dueDates)) : null;
        const earliestStart = startDates.length ? new Date(Math.min(...startDates)) : null;
        const daysLeft = latestDue
          ? Math.ceil((latestDue.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
          : null;

        return (
          <Card className="border-border shadow-sm">
            <CardContent className="space-y-3 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Project Progress &amp; Deadline
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {doneCount} of {total} task{total === 1 ? "" : "s"} completed
                    {earliestStart ? ` · Started ${earliestStart.toLocaleDateString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {latestDue && (
                    <Badge
                      variant={
                        daysLeft !== null && daysLeft < 0 && pct < 100
                          ? "destructive"
                          : "outline"
                      }
                      className="text-xs"
                    >
                      {daysLeft !== null && daysLeft < 0 && pct < 100
                        ? `Overdue by ${Math.abs(daysLeft)}d`
                        : daysLeft === 0
                          ? "Due today"
                          : `Deadline: ${latestDue.toLocaleDateString()} (${daysLeft}d left)`}
                    </Badge>
                  )}
                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                    {pct}%
                  </span>
                </div>
              </div>

              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* Row 3: Team Notes & Discussion (single full-width container: Tiptap editor left | notes list right) */}
      <ProjectNotesSection
        projectId={project.id}
        currentUserId={currentUserId}
        canManage={canManage}
      />

      {/* Row 4: Project Files & Images (full width) */}
      <Card className="border-border shadow-sm">
        <CardContent className="pt-6">
          <EntityAssetsSection
            entityType="PROJECT"
            entityId={project.id}
            title="Project Files & Images"
          />
        </CardContent>
      </Card>

      {/* Edit Project Modal */}
      <Dialog
        open={isEditing}
        onOpenChange={(next) => {
          if (!next && !isPending) setIsEditing(false);
          else if (next) setIsEditing(true);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setIsEditing(false);
          }}
          className="sm:max-w-2xl"
        >
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>Update project details and status.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateProject} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Name</Label>
              <Input
                id="edit-name"
                name="name"
                defaultValue={project.name}
                required
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <TiptapEditor
                content={editDescription}
                onChange={setEditDescription}
                placeholder="Write project description, headings, links, checklists..."
                minHeightClass="min-h-[160px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-status">Status</Label>
                <Select id="edit-status" name="status" defaultValue={project.status}>
                  <SelectOption value="PLANNING">Planning</SelectOption>
                  <SelectOption value="ACTIVE">Active</SelectOption>
                  <SelectOption value="ON_HOLD">On Hold</SelectOption>
                  <SelectOption value="COMPLETED">Completed</SelectOption>
                  <SelectOption value="CANCELLED">Cancelled</SelectOption>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-assignee">Assignee (Lead)</Label>
                <select
                  id="edit-assignee"
                  name="assigneeId"
                  defaultValue={project.assigneeId || ""}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                >
                  <option value="">Unassigned</option>
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name ? `${u.name} (${u.email})` : u.email}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setIsEditing(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
              >
                {isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Member Modal */}
      <Dialog
        open={isMemberModalOpen}
        onOpenChange={(next) => {
          if (!next && !isPending) setIsMemberModalOpen(false);
          else if (next) setIsMemberModalOpen(true);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setIsMemberModalOpen(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>Add Project Member</DialogTitle>
            <DialogDescription>
              Select an active team member to add to this project.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddMember} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="userId">Team Member</Label>
              <select
                id="userId"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                required
              >
                <option value="">Select a member...</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name ? `${u.name} (${u.email})` : u.email}
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setIsMemberModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || !selectedUserId}
                className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
              >
                {isPending ? "Adding..." : "Add to Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmArchiveOpen}
        onOpenChange={setConfirmArchiveOpen}
        title="Archive Project?"
        description={`Mark "${project.name}" as Cancelled / Archived? You can restore its status later by editing it.`}
        confirmLabel="Archive Project"
        loading={isPending}
        onConfirm={confirmArchive}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete Project Permanently?"
        description={`Permanently delete "${project.name}" and all its tasks, comments, and project files? This cannot be undone.`}
        confirmLabel="Delete Project"
        loading={isPending}
        onConfirm={confirmDeleteProject}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveUserId)}
        onOpenChange={(next) => {
          if (!next) setConfirmRemoveUserId(null);
        }}
        title="Remove Team Member?"
        description="Remove this member from the project? They will lose access if this project is restricted."
        confirmLabel="Remove Member"
        loading={isPending}
        onConfirm={confirmRemoveMember}
      />
    </div>
  );
}
