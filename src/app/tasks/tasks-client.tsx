"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  project: { id: string; name: string };
  assignee: { name: string | null; email: string } | null;
};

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

export function TasksClient({ tasks }: { tasks: TaskRow[] }) {
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {tasks.length} task{tasks.length === 1 ? "" : "s"} across accessible projects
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

      {tasks.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No tasks found. Create one from a{" "}
          <Link href="/projects" className="font-medium text-primary hover:underline">
            project page
          </Link>
          .
        </div>
      ) : viewMode === "list" ? (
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
              {tasks.map((task) => (
                <tr key={task.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="p-3.5">
                    <Link
                      href={`/projects/${task.project.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {task.title}
                    </Link>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    <Link href={`/projects/${task.project.id}`} className="hover:underline">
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
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex flex-col justify-between space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm"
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
      )}
    </div>
  );
}
