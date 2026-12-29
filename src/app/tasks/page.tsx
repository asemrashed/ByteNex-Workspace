import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUserWithRole } from "@/lib/project-access";
import { listAccessibleProjectIds } from "@/lib/project-access";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";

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

export default async function TasksPage() {
  const user = await getSessionUserWithRole();
  if (!user) redirect("/login");

  const projectIds = await listAccessibleProjectIds(user.id, user.role);

  // Lists tasks across all accessible projects
  const tasks = await prisma.task.findMany({
    where: { projectId: { in: projectIds } },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { name: true, email: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Tasks</h1>
        <p className="text-sm text-muted-foreground">
          {tasks.length} task{tasks.length === 1 ? "" : "s"} across accessible projects
        </p>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-xl border bg-white p-6 text-sm text-muted-foreground">
          No tasks found. Create one from a <Link href="/projects" className="underline font-medium text-primary">project page</Link>.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <li key={task.id} className="rounded-xl border bg-white p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-base leading-snug">{task.title}</h2>
                  <Badge variant={PRIORITY_COLORS[task.priority] as any || "outline"}>
                    {task.priority}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Project: <Link href={`/projects/${task.project.id}`} className="hover:underline font-medium text-foreground">{task.project.name}</Link>
                </p>
                {task.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {task.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-xs pt-3 border-t">
                <span className="font-medium text-muted-foreground">{STATUS_LABELS[task.status] || task.status}</span>
                <span>
                  {task.assignee ? `Assignee: ${task.assignee.name || task.assignee.email}` : "Unassigned"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}