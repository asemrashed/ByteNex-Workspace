"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckSquare, Flame, FolderKanban } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScratchpadBoard } from "@/components/ui/scratchpad-board";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export type PriorityTaskItem = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  project: { id: string; name: string };
};

export type AssignedProjectItem = {
  id: string;
  name: string;
  status: string;
  totalTasks: number;
  doneTasks: number;
  isLead: boolean;
};

export function PersonalWorkspaceClient({
  userId,
  priorityTasks,
  assignedProjects,
  children,
}: {
  userId: string;
  priorityTasks: PriorityTaskItem[];
  assignedProjects: AssignedProjectItem[];
  children: React.ReactNode;
}) {
  const [selectedTask, setSelectedTask] = useState<PriorityTaskItem | null>(null);

  return (
    <div className="space-y-6">
      {/* Top 50/50 row: Urgent Tasks + Assigned Projects (left) | Digital Board (right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
        {/* Urgent & High Tasks (max 5, BEFORE Projects) */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Flame className="h-4 w-4 text-rose-500" />
              Urgent &amp; High Priority Tasks ({priorityTasks.length})
            </h2>
            <Link
              href={`/tasks?assignee=${userId}`}
              className="text-xs font-medium text-primary hover:underline"
            >
              View All
            </Link>
          </div>

          {priorityTasks.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No urgent or high priority tasks right now.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {priorityTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedTask(task)}
                      className="block max-w-full truncate text-left text-sm font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {task.title}
                    </button>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {task.project.name} · {task.status.replace("_", " ")}
                      {task.dueDate
                        ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant={task.priority === "URGENT" ? "destructive" : "default"}
                      className="text-[10px]"
                    >
                      {task.priority}
                    </Badge>
                    <Link
                      href={`/projects/${task.project.id}`}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      View
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Projects Assigned to Me (progress bar at the bottom border of each card) */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <FolderKanban className="h-4 w-4 text-primary" />
              My Assigned Projects ({assignedProjects.length})
            </h2>
            <Link href="/projects" className="text-xs font-medium text-primary hover:underline">
              All Projects
            </Link>
          </div>

          {assignedProjects.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No projects assigned to you yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {assignedProjects.map((project) => {
                const pct =
                  project.totalTasks > 0
                    ? Math.round((project.doneTasks / project.totalTasks) * 100)
                    : 0;
                return (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-muted/30 p-4 pb-5 shadow-sm transition-all hover:border-primary/60 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 text-sm font-semibold text-foreground group-hover:text-primary">
                        {project.name}
                      </h3>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {project.isLead ? "Lead" : project.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckSquare className="h-3.5 w-3.5 text-primary" />
                        {project.doneTasks}/{project.totalTasks} tasks done
                      </span>
                      <span className="font-bold text-foreground tabular-nums">{pct}%</span>
                    </div>

                    {/* Progress bar built directly into the card bottom border */}
                    <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-muted">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right sticky Digital Board (50% width on desktop, synced with floating pen!) */}
      <div className="lg:col-span-6">
        <div className="flex h-full min-h-[520px] flex-col rounded-xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 shrink-0 text-sm font-semibold text-foreground">
            My Digital Board
          </h2>
          <div className="min-h-0 flex-1">
            <ScratchpadBoard userId={userId} />
          </div>
        </div>
      </div>
      </div>

      {/* Full-width sections below (NO blank space under notepad!) */}
      <div className="space-y-6">{children}</div>

      {/* Task Preview Modal on clicking task title */}
      <Dialog
        open={Boolean(selectedTask)}
        onOpenChange={(next) => !next && setSelectedTask(null)}
      >
        <DialogContent onClose={() => setSelectedTask(null)} className="sm:max-w-lg">
          {selectedTask && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-2 pr-4">
                  <DialogTitle>{selectedTask.title}</DialogTitle>
                  <Badge
                    variant={
                      selectedTask.priority === "URGENT" ? "destructive" : "default"
                    }
                  >
                    {selectedTask.priority}
                  </Badge>
                </div>
                <DialogDescription>
                  {selectedTask.project.name} · {selectedTask.status.replace("_", " ")}
                  {selectedTask.dueDate
                    ? ` · Due ${new Date(selectedTask.dueDate).toLocaleDateString()}`
                    : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="py-2">
                {selectedTask.description ? (
                  <div
                    className="tiptap-content rounded-lg bg-muted/40 p-3.5 text-sm text-foreground"
                    dangerouslySetInnerHTML={{ __html: selectedTask.description }}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">No description provided.</p>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="outline" onClick={() => setSelectedTask(null)}>
                  Close
                </Button>
                <Link
                  href={`/projects/${selectedTask.project.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Open Project
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
