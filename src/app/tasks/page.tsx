import { redirect } from "next/navigation";
import { getSessionUserWithRole, listAccessibleProjectIds } from "@/lib/project-access";
import { prisma } from "@/lib/db";
import { TasksClient } from "./tasks-client";

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ assignee?: string }>;
}) {
  const user = await getSessionUserWithRole();
  if (!user) redirect("/login");

  const resolvedParams = await searchParams;
  const projectIds = await listAccessibleProjectIds(user.id, user.role);

  const tasks = await prisma.task.findMany({
    where: { projectId: { in: projectIds } },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Tasks</h1>
        <p className="text-sm text-muted-foreground">
          Group and filter tasks across projects you can access.
        </p>
      </div>

      <TasksClient
        initialAssigneeFilter={resolvedParams.assignee || "all"}
        tasks={tasks.map((t) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          createdAt: t.createdAt.toISOString(),
          project: t.project,
          assignee: t.assignee,
        }))}
      />
    </div>
  );
}
