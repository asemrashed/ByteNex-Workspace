"use server";

import { prisma } from "@/lib/db";
import { getSessionUserWithRole, requireProjectAccess } from "@/lib/project-access";
import { AppError } from "@/lib/auth-utils";
import type { TaskStatus, Priority } from "@prisma/client";
import type { TaskDTO } from "./tasks";

export type ProjectTaskWithAssignee = TaskDTO & {
  assignee: { name: string | null; email: string } | null;
  creator: { name: string | null; email: string };
};

export async function getProjectTasks(projectId: string): Promise<ProjectTaskWithAssignee[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  await requireProjectAccess(actor.id, actor.role, projectId);

  const tasks = await prisma.task.findMany({
    where: { projectId },
    include: {
      assignee: { select: { name: true, email: true } },
      createdBy: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return tasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    startDate: t.startDate?.toISOString() || null,
    dueDate: t.dueDate?.toISOString() || null,
    projectId: t.projectId,
    creatorId: t.creatorId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    assignee: t.assignee,
    creator: t.createdBy,
  }));
}
