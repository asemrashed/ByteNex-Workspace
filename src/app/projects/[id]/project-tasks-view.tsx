"use client";

import { useState, useTransition, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  LayoutGrid,
  List,
  GripVertical,
  Trash2,
  Edit3,
  Copy,
  Check,
} from "lucide-react";
import { createTask, createTasksBulk, updateTask, deleteTask } from "@/app/actions/tasks";
import { TiptapEditor } from "@/components/ui/tiptap-editor";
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
import { CardActionMenu } from "@/components/ui/card-action-menu";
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

type BoardSortFilter = "recent" | "urgent" | "high";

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

// Simplified 4-column board with tinted task card backgrounds (no top border strip)
const COLUMNS: { key: TaskStatusKey; label: string; cardBg: string }[] = [
  {
    key: "TO_DO",
    label: "To Do",
    cardBg:
      "bg-blue-50/75 border-blue-200/70 hover:border-blue-300 dark:bg-blue-950/35 dark:border-blue-800/50",
  },
  {
    key: "IN_PROGRESS",
    label: "In Progress",
    cardBg:
      "bg-amber-50/75 border-amber-200/70 hover:border-amber-300 dark:bg-amber-950/35 dark:border-amber-800/50",
  },
  {
    key: "TESTING",
    label: "In Testing",
    cardBg:
      "bg-cyan-50/75 border-cyan-200/70 hover:border-cyan-300 dark:bg-cyan-950/35 dark:border-cyan-800/50",
  },
  {
    key: "DONE",
    label: "Completed",
    cardBg:
      "bg-emerald-50/75 border-emerald-200/70 hover:border-emerald-300 dark:bg-emerald-950/35 dark:border-emerald-800/50",
  },
];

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

/**
 * Sync the HTML `checked` attribute on each <input type="checkbox"> with its
 * parent <li data-type="taskItem" data-checked="true|false"> so view mode
 * always renders and toggles checkboxes accurately.
 */
function hydrateChecklistHtml(html: string): string {
  return html.replace(
    /(<li[^>]*data-type=["']taskItem["'][^>]*data-checked=["'](true|false)["'][^>]*>[\s\S]*?<input\b[^>]*type=["']checkbox["'])([^>]*>)/gi,
    (_full, before, checkedVal, after) => {
      const cleanedAfter = after.replace(/\s*checked(?:=["'][^"']*["'])?/gi, "");
      const checkedAttr = checkedVal === "true" ? ' checked=""' : "";
      return `${before}${checkedAttr}${cleanedAfter}`;
    }
  );
}

/** Extract checklist count from Tiptap HTML */
function getChecklistStats(html: string | null): { total: number; done: number } {
  if (!html) return { total: 0, done: 0 };
  const matches = html.match(/<li[^>]*data-type=["']taskItem["'][^>]*>/gi) || [];
  let done = 0;
  for (const tag of matches) {
    if (/data-checked=["']true["']/i.test(tag)) done += 1;
  }
  return { total: matches.length, done };
}

/** Strip HTML tags into clean plain lines for copy */
function htmlToPlainLines(html: string): string[] {
  const withBreaks = html
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
  return withBreaks
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•]\s+/, ""))
    .filter(Boolean);
}

/** Format a task as a numbered title with indented description/sub-task lines ONLY. */
function formatTaskForCopy(task: TaskItem, index: number): string {
  const lines: string[] = [`${index}. ${task.title}`];
  if (task.description?.trim()) {
    for (const cleaned of htmlToPlainLines(task.description)) {
      lines.push(`    - ${cleaned}`);
    }
  }
  return lines.join("\n");
}

function getStartTimestamp(task: TaskItem): number {
  return new Date(task.startDate || task.createdAt).getTime();
}

export function ProjectTasksView({
  projectId,
  projectAssigneeId = null,
  members,
  tasks,
}: {
  projectId: string;
  projectAssigneeId?: string | null;
  members: Member[];
  tasks: TaskItem[];
}) {
  const storageKey = `bytenex-board-order:${projectId}`;

  const [localTasks, setLocalTasks] = useState<TaskItem[]>(tasks);
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [colFilters, setColFilters] = useState<Record<string, BoardSortFilter>>({
    TO_DO: "recent",
    IN_PROGRESS: "recent",
    TESTING: "recent",
    DONE: "recent",
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<"single" | "bulk">("single");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newEditorKey, setNewEditorKey] = useState(0);
  const [editTaskDesc, setEditTaskDesc] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [isEditingTask, setIsEditingTask] = useState(false);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatusKey | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // Load any saved manual drag order for this project
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCustomOrder(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  function saveOrder(ids: string[]) {
    setCustomOrder(ids);
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
    } catch {
      // ignore storage errors
    }
  }

  function flashCopied(key: string) {
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1500);
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      flashCopied(key);
    } catch {
      setError("Failed to copy to clipboard.");
    }
  }

  function handleCopySingle(task: TaskItem) {
    copyText(formatTaskForCopy(task, 1), `task:${task.id}`);
  }

  function handleCopyColumn(colKey: TaskStatusKey, _colLabel: string, colTasks: TaskItem[]) {
    if (colTasks.length === 0) return;
    const body = colTasks.map((t, i) => formatTaskForCopy(t, i + 1)).join("\n");
    copyText(body, `col:${colKey}`);
  }

  // Sort default: most recent starting time at top, respecting manual drag order when set
  const sortedTasks = useMemo(() => {
    const orderIndex = new Map<string, number>();
    if (customOrder) {
      customOrder.forEach((id, idx) => orderIndex.set(id, idx));
    }

    return [...localTasks].sort((a, b) => {
      if (customOrder) {
        const ai = orderIndex.has(a.id) ? orderIndex.get(a.id)! : -1;
        const bi = orderIndex.has(b.id) ? orderIndex.get(b.id)! : -1;
        // Brand-new tasks not yet in customOrder appear at the top (most recent first)
        if (ai === -1 && bi === -1) return getStartTimestamp(b) - getStartTimestamp(a);
        if (ai === -1) return -1;
        if (bi === -1) return 1;
        return ai - bi;
      }
      return getStartTimestamp(b) - getStartTimestamp(a);
    });
  }, [localTasks, customOrder]);

  function getColumnTasks(colKey: TaskStatusKey): TaskItem[] {
    const filter = colFilters[colKey] || "recent";
    const inCol = sortedTasks.filter((t) => mapStatusToColumn(t.status) === colKey);
    if (filter === "urgent") {
      return inCol.filter((t) => t.priority === "URGENT");
    }
    if (filter === "high") {
      return inCol.filter((t) => t.priority === "HIGH");
    }
    return inCol;
  }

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

    if (createMode === "bulk") {
      const status = String(formData.get("status") || "TO_DO") as TaskStatusKey;
      const priority = String(formData.get("priority") || "MEDIUM") as TaskItem["priority"];
      const assigneeId = String(formData.get("assigneeId") || "") || null;
      const startDate = String(formData.get("startDate") || "") || null;
      const dueDate = String(formData.get("dueDate") || "") || null;

      startTransition(async () => {
        try {
          await createTasksBulk(projectId, {
            bulkText,
            status,
            priority,
            assigneeId,
            startDate,
            dueDate,
          });
          setBulkText("");
          form.reset();
          setIsCreateOpen(false);
          router.refresh();
        } catch (err: any) {
          setError(err.message || "Failed to create bulk tasks");
        }
      });
      return;
    }

    formData.set("description", newTaskDesc);

    startTransition(async () => {
      try {
        await createTask(projectId, formData);
        form.reset();
        setNewTaskDesc("");
        setNewEditorKey((k) => k + 1);
        setIsCreateOpen(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to create task");
      }
    });
  }

  /** Toggle the nth taskItem checkbox directly inside Task Details modal and save. */
  function handleToggleChecklistItem(task: TaskItem, itemIndex: number) {
    if (!task.description || isPending) return;
    let current = 0;
    const updatedHtml = task.description.replace(
      /(<li[^>]*data-type=["']taskItem["'][^>]*data-checked=["'])(true|false)(["'][^>]*>)/gi,
      (full, prefix, val, suffix) => {
        if (current++ === itemIndex) {
          const nextVal = val === "true" ? "false" : "true";
          return `${prefix}${nextVal}${suffix}`;
        }
        return full;
      }
    );

    const prevTasks = localTasks;
    const updatedTask = { ...task, description: updatedHtml };
    setSelectedTask(updatedTask);
    setLocalTasks((prev) => prev.map((t) => (t.id === task.id ? updatedTask : t)));

    const fd = new FormData();
    fd.append("description", updatedHtml);
    startTransition(async () => {
      try {
        await updateTask(task.id, fd);
        router.refresh();
      } catch (err: any) {
        setLocalTasks(prevTasks);
        setSelectedTask(task);
        setError(err?.message || "Failed to update checklist");
      }
    });
  }

  function reorderAndMove(
    taskId: string,
    targetCol: TaskStatusKey,
    beforeTaskId?: string | null
  ) {
    const dragged = localTasks.find((t) => t.id === taskId);
    if (!dragged) return;

    const currentIds = sortedTasks.map((t) => t.id).filter((id) => id !== taskId);
    if (beforeTaskId && beforeTaskId !== taskId) {
      const targetIdx = currentIds.indexOf(beforeTaskId);
      if (targetIdx >= 0) {
        currentIds.splice(targetIdx, 0, taskId);
      } else {
        currentIds.unshift(taskId);
      }
    } else {
      // Dropped into empty area of column → put at bottom of current order
      currentIds.push(taskId);
    }
    saveOrder(currentIds);

    const statusChanged = mapStatusToColumn(dragged.status) !== targetCol;
    if (!statusChanged) return;

    const prevTasks = localTasks;
    setError(null);
    setLocalTasks((curr) =>
      curr.map((t) => (t.id === taskId ? { ...t, status: targetCol } : t))
    );
    if (selectedTask?.id === taskId) {
      setSelectedTask({ ...selectedTask, status: targetCol });
    }

    const formData = new FormData();
    formData.append("status", targetCol);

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

  function handleMoveTask(taskId: string, newStatus: TaskStatusKey) {
    reorderAndMove(taskId, newStatus, null);
  }

  function handleEditTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending || !selectedTask) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("description", editTaskDesc);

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
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Project Tasks
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Drag tasks within or across boards. Click a card for details, comments, or files.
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

      {/* Board — 2 per row on mobile, 4 on desktop, fixed height + slim scrollbar */}
      {viewMode === "board" ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTasks = getColumnTasks(col.key);
            const isOverCol = dragOverColumn === col.key;
            const colCopied = copiedKey === `col:${col.key}`;

            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverColumn !== col.key) setDragOverColumn(col.key);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverColumn(null);
                    setDragOverTaskId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId =
                    e.dataTransfer.getData("text/plain") || draggingTaskId;
                  const targetTaskId = dragOverTaskId;
                  setDragOverColumn(null);
                  setDragOverTaskId(null);
                  setDraggingTaskId(null);
                  if (taskId) reorderAndMove(taskId, col.key, targetTaskId);
                }}
                className={cn(
                  "flex h-[480px] min-w-0 flex-col rounded-xl border border-border bg-card shadow-sm transition-colors",
                  isOverCol && "border-primary ring-2 ring-primary/25"
                )}
              >
                {/* Header: Name + Count + Filter + Copy All (no colored top strip) */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-border px-2.5 py-2 sm:px-3">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h3 className="truncate text-[11px] font-semibold uppercase tracking-wide text-foreground sm:text-xs">
                      {col.label}
                    </h3>
                    <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <select
                      aria-label={`Filter ${col.label}`}
                      value={colFilters[col.key] || "recent"}
                      onChange={(e) =>
                        setColFilters((prev) => ({
                          ...prev,
                          [col.key]: e.target.value as BoardSortFilter,
                        }))
                      }
                      className="h-6 rounded-md border border-border bg-background px-1 text-[10px] text-foreground sm:px-1.5 sm:text-[11px]"
                    >
                      <option value="recent">Recent</option>
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                    </select>

                    <button
                      type="button"
                      disabled={colTasks.length === 0}
                      onClick={() => handleCopyColumn(col.key, col.label, colTasks)}
                      title={`Copy all ${col.label} tasks`}
                      className="flex h-6 items-center gap-0.5 rounded-md border border-border bg-background px-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                    >
                      {colCopied ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span className="hidden sm:inline">
                        {colCopied ? "Copied" : "Copy"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Scrollable Body (fixed height with slim scrollbar) */}
                <div className="slim-scroll flex flex-1 flex-col gap-2 overflow-y-auto p-2 sm:p-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const isTarget =
                        dragOverTaskId === task.id && draggingTaskId !== task.id;
                      const isTaskCopied = copiedKey === `task:${task.id}`;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingTaskId(task.id);
                            e.dataTransfer.setData("text/plain", task.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragOverColumn !== col.key) setDragOverColumn(col.key);
                            if (dragOverTaskId !== task.id) setDragOverTaskId(task.id);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const taskId =
                              e.dataTransfer.getData("text/plain") || draggingTaskId;
                            setDragOverColumn(null);
                            setDragOverTaskId(null);
                            setDraggingTaskId(null);
                            if (taskId) reorderAndMove(taskId, col.key, task.id);
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverColumn(null);
                            setDragOverTaskId(null);
                          }}
                          onClick={() => {
                            setIsEditingTask(false);
                            setSelectedTask(task);
                          }}
                          className={cn(
                            "cursor-grab rounded-lg border p-2.5 shadow-sm transition-all active:cursor-grabbing",
                            col.cardBg,
                            draggingTaskId === task.id && "opacity-40",
                            isTarget && "border-t-2 border-t-primary ring-1 ring-primary/40"
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex min-w-0 items-start gap-1">
                              <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                              <p className="text-xs font-semibold leading-snug text-foreground sm:text-sm">
                                {task.title}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                title="Copy task"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleCopySingle(task);
                                }}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                              >
                                {isTaskCopied ? (
                                  <Check className="h-3 w-3 text-primary" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                              <CardActionMenu
                                onEdit={() => {
                                  setEditTaskDesc(task.description || "");
                                  setSelectedTask(task);
                                  setIsEditingTask(true);
                                }}
                                onDelete={() => handleDeleteTask(task.id)}
                              />
                            </div>
                          </div>

                          {task.description && (() => {
                            const stats = getChecklistStats(task.description);
                            if (stats.total > 0) {
                              const pct = Math.round((stats.done / stats.total) * 100);
                              return (
                                <div className="mt-1.5 space-y-1 pl-4">
                                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                    <span>
                                      {stats.done}/{stats.total} done
                                    </span>
                                    <span>{pct}%</span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-background/70">
                                    <div
                                      className="h-full rounded-full bg-primary transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            }
                            const snippet = htmlToPlainLines(task.description)[0];
                            return snippet ? (
                              <p className="mt-1 line-clamp-2 pl-4 text-[11px] text-muted-foreground">
                                {snippet}
                              </p>
                            ) : null;
                          })()}

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 pl-4">
                            <Badge
                              variant={(PRIORITY_COLORS[task.priority] as any) || "outline"}
                              className="text-[10px]"
                            >
                              {task.priority}
                            </Badge>
                            <span className="truncate text-[10px] text-muted-foreground">
                              {task.assignee
                                ? task.assignee.name || task.assignee.email
                                : "Unassigned"}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : sortedTasks.length === 0 ? (
        <Card className="border-border shadow-sm">
          <CardContent className="p-12 text-center text-sm text-muted-foreground">
            No tasks created yet.
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="p-3.5">Task</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Due</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedTasks.map((task) => {
                const isTaskCopied = copiedKey === `task:${task.id}`;
                return (
                  <tr
                    key={task.id}
                    className="border-b border-border last:border-0 hover:bg-muted/30"
                  >
                    <td className="p-3.5 font-medium text-foreground">{task.title}</td>
                    <td className="p-3.5">
                      <select
                        className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => handleCopySingle(task)}
                        >
                          {isTaskCopied ? (
                            <Check className="mr-1 h-3.5 w-3.5 text-primary" />
                          ) : (
                            <Copy className="mr-1 h-3.5 w-3.5" />
                          )}
                          {isTaskCopied ? "Copied" : "Copy"}
                        </Button>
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Dialog (Single or Bulk) */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(next) => (next ? setIsCreateOpen(true) : handleCloseCreate())}
      >
        <DialogContent onClose={handleCloseCreate} className="sm:max-w-2xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
              <DialogTitle>Create Task</DialogTitle>
              <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCreateMode("single")}
                  className={cn(
                    "rounded-md px-3 py-1 font-medium transition-colors",
                    createMode === "single"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode("bulk")}
                  className={cn(
                    "rounded-md px-3 py-1 font-medium transition-colors",
                    createMode === "bulk"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Bulk
                </button>
              </div>
            </div>
            <DialogDescription>
              {createMode === "single"
                ? "Add a task with rich text and interactive checkboxes."
                : "Paste multiple tasks using the numbered list format. Status, priority, assignee, and dates apply to all."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-4 py-2">
            {createMode === "single" ? (
              <>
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
                  <Label>Description / Checklist</Label>
                  <TiptapEditor
                    key={newEditorKey}
                    content={newTaskDesc}
                    onChange={setNewTaskDesc}
                    placeholder="Write details or click the checkbox icon for sub-tasks..."
                    minHeightClass="min-h-[150px]"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="bulkText">Bulk Tasks Input</Label>
                <Textarea
                  id="bulkText"
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  required
                  rows={8}
                  className="font-mono text-xs"
                  placeholder={`1. Build homepage hero\n    - Design layout\n    - Add CTA button\n2. Connect contact form\n    - Validate email\n    - Send SMTP notification`}
                />
                <p className="text-[11px] text-muted-foreground">
                  Numbered lines become tasks; indented <code>- </code> lines become checkable sub-tasks inside each task.
                </p>
              </div>
            )}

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
              <Label htmlFor="assigneeId">Assignee (defaults to Project Lead)</Label>
              <select
                id="assigneeId"
                name="assigneeId"
                defaultValue={projectAssigneeId || ""}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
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
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Creating..."
                  : createMode === "bulk"
                    ? "Create Bulk Tasks"
                    : "Create Task"}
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
                {selectedTask.description && (() => {
                  const stats = getChecklistStats(selectedTask.description);
                  const pct =
                    stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
                  return (
                    <div className="space-y-2">
                      {stats.total > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>Sub-task Progress</span>
                            <span className="font-semibold text-foreground">
                              {stats.done}/{stats.total} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <div
                        className="tiptap-content rounded-lg bg-muted/50 p-3.5 text-sm text-foreground"
                        onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (
                            target.tagName === "INPUT" &&
                            (target as HTMLInputElement).type === "checkbox"
                          ) {
                            const container = e.currentTarget;
                            const boxes = Array.from(
                              container.querySelectorAll('input[type="checkbox"]')
                            );
                            const idx = boxes.indexOf(target as HTMLInputElement);
                            if (idx >= 0) handleToggleChecklistItem(selectedTask, idx);
                          }
                        }}
                        dangerouslySetInnerHTML={{
                          __html: hydrateChecklistHtml(selectedTask.description),
                        }}
                      />
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="detail-status" className="text-xs text-muted-foreground">
                      Status
                    </Label>
                    <select
                      id="detail-status"
                      className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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
                      onClick={() => handleCopySingle(selectedTask)}
                    >
                      {copiedKey === `task:${selectedTask.id}` ? (
                        <Check className="mr-1 h-3.5 w-3.5 text-primary" />
                      ) : (
                        <Copy className="mr-1 h-3.5 w-3.5" />
                      )}
                      {copiedKey === `task:${selectedTask.id}` ? "Copied" : "Copy Task"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditTaskDesc(selectedTask.description || "");
                        setIsEditingTask(true);
                      }}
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

                <div className="border-t border-border pt-4">
                  <TaskAttachmentsSection taskId={selectedTask.id} />
                </div>

                <div className="border-t border-border pt-4">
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
                  <Label>Description / Checklist</Label>
                  <TiptapEditor
                    content={editTaskDesc}
                    onChange={setEditTaskDesc}
                    placeholder="Write details or click the checkbox icon for sub-tasks..."
                    minHeightClass="min-h-[160px]"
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
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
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
