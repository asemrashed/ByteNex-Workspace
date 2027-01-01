"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus, LayoutGrid, List, GripVertical, Trash2, Edit3 } from "lucide-react";
import { CardActionMenu } from "@/components/ui/card-action-menu";
import { createTask, updateTask, deleteTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectOption } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TaskCommentsSection } from "@/app/projects/[id]/task-comments-section";
import { TaskAttachmentsSection } from "@/app/projects/[id]/task-attachments-section";
import { cn } from "@/lib/utils";

type Member = {
  userId: string;
  name: string | null;
  email: string;
  role: "ADMIN" | "MEMBER";
};

type TaskStatusKey =
  | "BACKLOG"
  | "TO_DO"
  | "IN_PROGRESS"
  | "REVIEW"
  | "TESTING"
  | "BLOCKED"
  | "DONE";

type TaskItem = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatusKey;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  startDate: string | null;
  dueDate: string | null;
  assigneeId: string | null;
  assignee: { name: string | null; email: string } | null;
  creator: { name: string | null; email: string };
  createdAt: string;
};

// Simplified 4-column board: To Do → In Progress → In Testing → Completed
const COLUMNS: { key: TaskStatusKey; label: string; accent: string }[] = [
  { key: "TO_DO", label: "To Do", accent: "bg-blue-400" },
  { key: "IN_PROGRESS", label: "In Progress", accent: "bg-amber-400" },
  { key: "TESTING", label: "In Testing", accent: "bg-cyan-400" },
  { key: "DONE", label: "Completed", accent: "bg-primary" },
];

// Map any legacy statuses cleanly so no task is ever hidden on the 4-column board
function mapStatusToColumn(status: TaskStatusKey): TaskStatusKey {
  if (status === "BACKLOG" || status === "TO_DO") return "TO_DO";
  if (status === "IN_PROGRESS" || status === "REVIEW" || status === "BLOCKED") {
    return "IN_PROGRESS";
  }
  if (status === "TESTING") return "TESTING";
  return "DONE";
}

const STATUS_LABELS: Record<string, string> = {
  BACKLOG: "To Do",
  TO_DO: "To Do",
  IN_PROGRESS: "In Progress",
  REVIEW: "In Progress",
  BLOCKED: "In Progress",
  TESTING: "In Testing",
  DONE: "Completed",
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "secondary",
  MEDIUM: "outline",
  HIGH: "default",
  URGENT: "destructive",
};

export function ProjectTasksView({
  projectId,
  members,
  tasks,
}: {
  projectId: string;
  members: Member[];
  tasks: TaskItem[];
}) {
  const [localTasks, setLocalTasks] = useState<TaskItem[]>(tasks);
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [isEditingTask, setIsEditingTask] = useState(false);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatusKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  function handleCloseCreate() {
    if (isPending) return;
    setIsCreateOpen(false);
    setError(null);
  }

  function handleCreateTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        await createTask(projectId, formData);
        form.reset();
        setIsCreateOpen(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to create task");
      }
    });
  }

  function handleMoveTask(taskId: string, newStatus: TaskStatusKey) {
    const task = localTasks.find((t) => t.id === taskId);
    if (!task || task.status === newStatus) return;

    const prevTasks = localTasks;
    setError(null);
    setLocalTasks((curr) =>
      curr.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );
    if (selectedTask?.id === taskId) {
      setSelectedTask({ ...selectedTask, status: newStatus });
    }

    const formData = new FormData();
    formData.append("status", newStatus);

    startTransition(async () => {
      try {
        await updateTask(taskId, formData);
        router.refresh();
      } catch (err: any) {
        setLocalTasks(prevTasks);
        setError(err.message || "Failed to move task");
      }
    });
  }

  function handleEditTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending || !selectedTask) return;
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const updated = await updateTask(selectedTask.id, formData);
        const newAssignee = members.find((m) => m.userId === updated.assigneeId);
        const merged: TaskItem = {
          ...selectedTask,
          title: updated.title,
          description: updated.description,
          status: updated.status as TaskStatusKey,
          priority: updated.priority,
          startDate: updated.startDate,
          dueDate: updated.dueDate,
          assigneeId: updated.assigneeId,
          assignee: newAssignee
            ? { name: newAssignee.name, email: newAssignee.email }
            : null,
        };
        setSelectedTask(merged);
        setLocalTasks((prev) =>
          prev.map((t) => (t.id === merged.id ? merged : t))
        );
        setIsEditingTask(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to update task");
      }
    });
  }

  function handleDeleteTask(taskId: string) {
    if (isPending) return;
    setConfirmDeleteTaskId(taskId);
  }

  function confirmDeleteTask() {
    if (isPending || !confirmDeleteTaskId) return;
    const taskId = confirmDeleteTaskId;
    setError(null);

    startTransition(async () => {
      try {
        await deleteTask(taskId);
        setLocalTasks((prev) => prev.filter((t) => t.id !== taskId));
        setConfirmDeleteTaskId(null);
        setSelectedTask(null);
        setIsEditingTask(false);
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteTaskId(null);
        setError(err.message || "Failed to delete task");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Project Tasks
          </h2>
          <p className="text-sm text-slate-500">
            Drag tasks from left (unfinished) to right (Done). Click a card to edit,
            comment, or attach files.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                viewMode === "board"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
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
          </div>

          <Button
            onClick={() => {
              setError(null);
              setIsCreateOpen(true);
            }}
            className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Create Task
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Board — 2 columns per row on mobile, 4 clean columns on desktop, ZERO scroll */}
      {viewMode === "board" ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTasks = localTasks.filter(
              (t) => mapStatusToColumn(t.status) === col.key
            );
            const isOver = dragOverColumn === col.key;
            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverColumn !== col.key) setDragOverColumn(col.key);
                }}
                onDragLeave={() => {
                  if (dragOverColumn === col.key) setDragOverColumn(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId =
                    e.dataTransfer.getData("text/plain") || draggingTaskId;
                  setDragOverColumn(null);
                  setDraggingTaskId(null);
                  if (taskId) handleMoveTask(taskId, col.key);
                }}
                className={cn(
                  "flex min-h-[240px] min-w-0 flex-col rounded-xl border border-slate-200/80 bg-white/90 shadow-sm transition-colors",
                  isOver && "border-[#5fb878] bg-emerald-50/60 ring-2 ring-[#5fb878]/30"
                )}
              >
                <div className={cn("h-1.5 w-full rounded-t-xl", col.accent)} />
                <div className="flex items-center justify-between gap-1 border-b border-slate-100 px-2.5 py-2 sm:px-3.5 sm:py-2.5">
                  <h3 className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-700 sm:text-xs">
                    {col.label}
                  </h3>
                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 sm:px-2 sm:text-xs">
                    {colTasks.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-2 sm:gap-2.5 sm:p-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingTaskId(task.id);
                          e.dataTransfer.setData("text/plain", task.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggingTaskId(null);
                          setDragOverColumn(null);
                        }}
                        onClick={() => {
                          setIsEditingTask(false);
                          setSelectedTask(task);
                        }}
                        className={cn(
                          "cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition-all hover:border-slate-300 hover:shadow active:cursor-grabbing",
                          draggingTaskId === task.id && "opacity-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-1.5 min-w-0">
                            <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                            <p className="text-sm font-medium leading-snug text-foreground">
                              {task.title}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge
                              variant={(PRIORITY_COLORS[task.priority] as any) || "outline"}
                              className="shrink-0 text-[10px]"
                            >
                              {task.priority}
                            </Badge>
                            <CardActionMenu
                              onEdit={() => {
                                setSelectedTask(task);
                                setIsEditingTask(true);
                              }}
                              onDelete={() => handleDeleteTask(task.id)}
                            />
                          </div>
                        </div>

                        {task.description && (
                          <p className="mt-1.5 line-clamp-2 pl-5 text-xs text-slate-500">
                            {task.description}
                          </p>
                        )}

                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 pl-5 text-[11px] text-slate-400">
                          <span className="truncate">
                            {task.assignee
                              ? task.assignee.name || task.assignee.email
                              : "Unassigned"}
                          </span>
                          {task.dueDate && (
                            <span className="shrink-0">
                              {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : localTasks.length === 0 ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="p-12 text-center text-sm text-slate-500">
            No tasks created yet.
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                <th className="p-3.5">Task</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Due</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {localTasks.map((task) => (
                <tr key={task.id} className="border-b border-slate-100 last:border-0">
                  <td className="p-3.5 font-medium text-slate-900">{task.title}</td>
                  <td className="p-3.5">
                    <select
                      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
                      value={mapStatusToColumn(task.status)}
                      onChange={(e) =>
                        handleMoveTask(task.id, e.target.value as TaskStatusKey)
                      }
                      disabled={isPending}
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3.5">
                    <Badge variant={(PRIORITY_COLORS[task.priority] as any) || "outline"}>
                      {task.priority}
                    </Badge>
                  </td>
                  <td className="p-3.5 text-xs text-slate-500">
                    {task.assignee
                      ? task.assignee.name || task.assignee.email
                      : "Unassigned"}
                  </td>
                  <td className="p-3.5 text-xs text-slate-500">
                    {task.dueDate
                      ? new Date(task.dueDate).toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs text-primary hover:text-primary"
                        onClick={() => {
                          setIsEditingTask(false);
                          setSelectedTask(task);
                        }}
                      >
                        Details
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setSelectedTask(task);
                          setIsEditingTask(true);
                        }}
                      >
                        <Edit3 className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                        onClick={() => handleDeleteTask(task.id)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Dialog */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(next) => (next ? setIsCreateOpen(true) : handleCloseCreate())}
      >
        <DialogContent onClose={handleCloseCreate} className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Task</DialogTitle>
            <DialogDescription>
              Add a new task to this project and assign it to a team member.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="title">Task Title</Label>
              <Input
                id="title"
                name="title"
                placeholder="e.g. Implement user authentication"
                required
                maxLength={255}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                name="description"
                placeholder="Detailed description or requirements..."
                rows={3}
                maxLength={10000}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select id="status" name="status" defaultValue="TO_DO">
                  {COLUMNS.map((c) => (
                    <SelectOption key={c.key} value={c.key}>
                      {c.label}
                    </SelectOption>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="priority">Priority</Label>
                <Select id="priority" name="priority" defaultValue="MEDIUM">
                  <SelectOption value="LOW">Low</SelectOption>
                  <SelectOption value="MEDIUM">Medium</SelectOption>
                  <SelectOption value="HIGH">High</SelectOption>
                  <SelectOption value="URGENT">Urgent</SelectOption>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="assigneeId">Assignee</Label>
              <select
                id="assigneeId"
                name="assigneeId"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name ? `${m.name} (${m.email})` : m.email} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDate">Start Date</Label>
                <Input id="startDate" name="startDate" type="date" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueDate">Due Date</Label>
                <Input id="dueDate" name="dueDate" type="date" />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={handleCloseCreate}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
              >
                {isPending ? "Creating..." : "Create Task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Task Details / Edit / Delete Modal */}
      <Dialog
        open={Boolean(selectedTask)}
        onOpenChange={(next) => {
          if (!next && !isPending) {
            setSelectedTask(null);
            setIsEditingTask(false);
          }
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) {
              setSelectedTask(null);
              setIsEditingTask(false);
            }
          }}
          className="sm:max-w-2xl"
        >
          {selectedTask && !isEditingTask && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-3">
                  <DialogTitle>{selectedTask.title}</DialogTitle>
                  <Badge variant={(PRIORITY_COLORS[selectedTask.priority] as any) || "outline"}>
                    {selectedTask.priority}
                  </Badge>
                </div>
                <DialogDescription>
                  Created by {selectedTask.creator.name || selectedTask.creator.email} ·{" "}
                  {selectedTask.assignee
                    ? `Assigned to ${selectedTask.assignee.name || selectedTask.assignee.email}`
                    : "Unassigned"}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {selectedTask.description && (
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    {selectedTask.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="detail-status" className="text-xs text-slate-500">
                      Status
                    </Label>
                    <select
                      id="detail-status"
                      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
                      value={mapStatusToColumn(selectedTask.status)}
                      onChange={(e) =>
                        handleMoveTask(
                          selectedTask.id,
                          e.target.value as TaskStatusKey
                        )
                      }
                      disabled={isPending}
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingTask(true)}
                    >
                      Edit Task
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleDeleteTask(selectedTask.id)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <TaskAttachmentsSection taskId={selectedTask.id} />
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <TaskCommentsSection taskId={selectedTask.id} />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedTask(null)}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}

          {selectedTask && isEditingTask && (
            <>
              <DialogHeader>
                <DialogTitle>Edit Task</DialogTitle>
                <DialogDescription>
                  Update task fields and save your changes.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEditTask} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="edit-task-title">Title</Label>
                  <Input
                    id="edit-task-title"
                    name="title"
                    defaultValue={selectedTask.title}
                    required
                    maxLength={255}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-task-description">Description</Label>
                  <Textarea
                    id="edit-task-description"
                    name="description"
                    defaultValue={selectedTask.description || ""}
                    rows={3}
                    maxLength={10000}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-task-status">Status</Label>
                    <Select
                      id="edit-task-status"
                      name="status"
                      defaultValue={mapStatusToColumn(selectedTask.status)}
                    >
                      {COLUMNS.map((c) => (
                        <SelectOption key={c.key} value={c.key}>
                          {c.label}
                        </SelectOption>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-task-priority">Priority</Label>
                    <Select
                      id="edit-task-priority"
                      name="priority"
                      defaultValue={selectedTask.priority}
                    >
                      <SelectOption value="LOW">Low</SelectOption>
                      <SelectOption value="MEDIUM">Medium</SelectOption>
                      <SelectOption value="HIGH">High</SelectOption>
                      <SelectOption value="URGENT">Urgent</SelectOption>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-task-assignee">Assignee</Label>
                  <select
                    id="edit-task-assignee"
                    name="assigneeId"
                    defaultValue={selectedTask.assigneeId || ""}
                    className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name ? `${m.name} (${m.email})` : m.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-task-start">Start Date</Label>
                    <Input
                      id="edit-task-start"
                      name="startDate"
                      type="date"
                      defaultValue={
                        selectedTask.startDate
                          ? selectedTask.startDate.slice(0, 10)
                          : ""
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-task-due">Due Date</Label>
                    <Input
                      id="edit-task-due"
                      name="dueDate"
                      type="date"
                      defaultValue={
                        selectedTask.dueDate
                          ? selectedTask.dueDate.slice(0, 10)
                          : ""
                      }
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => setIsEditingTask(false)}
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
            </>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(confirmDeleteTaskId)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteTaskId(null);
        }}
        title="Delete Task?"
        description="Permanently delete this task, its comments, and attached files? This cannot be undone."
        confirmLabel="Delete Task"
        loading={isPending}
        onConfirm={confirmDeleteTask}
      />
    </div>
  );
}
