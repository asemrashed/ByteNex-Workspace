"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getSessionUserWithRole,
  requireProjectAccess,
  requireProjectManager,
} from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { createNotification } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";
import { sanitizeRichHtml } from "@/lib/sanitize";
import type { TaskStatus, Priority } from "@prisma/client";

const taskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  description: z.string().trim().max(10000).optional(),
  status: z
    .enum(["BACKLOG", "TO_DO", "IN_PROGRESS", "REVIEW", "TESTING", "DONE", "BLOCKED"])
    .default("BACKLOG"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  startDate: z.string().optional().nullable().transform(v => v === "" ? null : v),
  dueDate: z.string().optional().nullable().transform(v => v === "" ? null : v),
  assigneeId: z.string().optional().nullable().transform(v => v === "" ? null : v),
});

const taskUpdateSchema = taskSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "No changes supplied" }
);

// Task DTO definition
export type TaskDTO = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  projectId: string;
  creatorId: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
};

// TaskWithDetailsDTO kept inline since it includes non-DTO fields (creator/assignee/project)
export type TaskWithDetailsDTO = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  projectId: string;
  creatorId: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  creator: { name: string | null; email: string };
  assignee: { name: string | null; email: string } | null;
  project: { name: string };
};
export async function createTask(
  projectId: string,
  formData: FormData
): Promise<TaskDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  // Ensure the user is a member of the project
  await requireProjectAccess(actor.id, actor.role, projectId);

  const rawData = Object.fromEntries(formData);
  const parsed = taskSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  // Verify assignee is a project member if provided
  if (parsed.data.assigneeId) {
    const isMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: parsed.data.assigneeId } },
    });
    if (!isMember) {
      throw new AppError("VALIDATION_ERROR", "Assignee must be a project member", 400);
    }
  }

  const task = await prisma.task.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description
        ? sanitizeRichHtml(parsed.data.description)
        : null,
      status: parsed.data.status,
      priority: parsed.data.priority,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      projectId,
      creatorId: actor.id,
      assigneeId: parsed.data.assigneeId || null,
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TASK_CREATED",
      entityType: "TASK",
      entityId: task.id,
      details: { projectId, title: task.title, assigneeId: task.assigneeId },
    },
    actor
  );

  // Notify assignee (in-app + best-effort email)
  if (task.assigneeId && task.assigneeId !== actor.id) {
    await createNotification({
      userId: task.assigneeId,
      title: "New Task Assigned",
      message: `You were assigned a new task: ${task.title}`,
      type: "TASK_ASSIGNED",
      link: `/projects/${projectId}`,
      actorId: actor.id,
      entityType: "TASK",
      entityId: task.id,
    });
    const assignee = await prisma.user.findUnique({
      where: { id: task.assigneeId },
      select: { email: true },
    });
    if (assignee?.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
      const emailRes = await sendEmail({
        to: assignee.email,
        subject: `New Task Assigned: ${task.title}`,
        text: `You have been assigned a new task: "${task.title}".\nView it in ByteNex Workspace: ${appUrl}/projects/${projectId}`,
      });
      if (!emailRes.success) {
        console.error("[tasks] Assignment email failed:", emailRes.error);
      }
    }
  }

  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    startDate: task.startDate?.toISOString() || null,
    dueDate: task.dueDate?.toISOString() || null,
    projectId: task.projectId,
    creatorId: actor.id,
    assigneeId: task.assigneeId,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export async function updateTask(
  taskId: string,
  formData: FormData
): Promise<TaskDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const taskBefore = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, projectId: true, status: true, assigneeId: true, creatorId: true },
  });

  if (!taskBefore) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  // Permissions: Company admins OR Project admins OR Creator OR Assignee
  const access = await requireProjectAccess(actor.id, actor.role, taskBefore.projectId);
  const canManage = access.canManage || taskBefore.creatorId === actor.id || taskBefore.assigneeId === actor.id;

  if (!canManage) {
    throw new AppError("FORBIDDEN", "You do not have permission to update this task", 403);
  }

  const rawData = Object.fromEntries(formData);
  const parsed = taskUpdateSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  // Verify new assignee if provided
  if (parsed.data.assigneeId) {
    const isMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: taskBefore.projectId, userId: parsed.data.assigneeId } },
    });
    if (!isMember) {
      throw new AppError("VALIDATION_ERROR", "Assignee must be a project member", 400);
    }
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...parsed.data,
      description:
        parsed.data.description !== undefined
          ? parsed.data.description
            ? sanitizeRichHtml(parsed.data.description)
            : null
          : undefined,
      startDate: parsed.data.startDate !== undefined ? (parsed.data.startDate ? new Date(parsed.data.startDate) : null) : undefined,
      dueDate: parsed.data.dueDate !== undefined ? (parsed.data.dueDate ? new Date(parsed.data.dueDate) : null) : undefined,
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TASK_UPDATED",
      entityType: "TASK",
      entityId: taskId,
      details: {
        changes: Object.keys(parsed.data),
        projectId: taskBefore.projectId,
        ...(parsed.data.status && parsed.data.status !== taskBefore.status
          ? { statusFrom: taskBefore.status, statusTo: parsed.data.status }
          : {}),
      },
    },
    actor
  );

  // Notify new assignee on reassignment
  if (
    parsed.data.assigneeId &&
    parsed.data.assigneeId !== taskBefore.assigneeId &&
    parsed.data.assigneeId !== actor.id
  ) {
    await createNotification({
      userId: parsed.data.assigneeId,
      title: "Task Assigned",
      message: `You were assigned the task: ${updated.title}`,
      type: "TASK_ASSIGNED",
      link: `/projects/${taskBefore.projectId}`,
      actorId: actor.id,
      entityType: "TASK",
      entityId: taskId,
    });
    const assignee = await prisma.user.findUnique({
      where: { id: parsed.data.assigneeId },
      select: { email: true },
    });
    if (assignee?.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
      const emailRes = await sendEmail({
        to: assignee.email,
        subject: `Task Assigned: ${updated.title}`,
        text: `You have been assigned the task "${updated.title}".\nView it here: ${appUrl}/projects/${taskBefore.projectId}`,
      });
      if (!emailRes.success) {
        console.error("[tasks] Reassignment email failed:", emailRes.error);
      }
    }
  }

  // Notify creator/assignee on status change
  if (parsed.data.status && parsed.data.status !== taskBefore.status) {
    const targets = new Set<string>();
    if (taskBefore.creatorId !== actor.id) targets.add(taskBefore.creatorId);
    if (updated.assigneeId && updated.assigneeId !== actor.id) {
      targets.add(updated.assigneeId);
    }
    for (const targetId of targets) {
      await createNotification({
        userId: targetId,
        title: "Task Status Updated",
        message: `"${updated.title}" moved to ${parsed.data.status.replace("_", " ")}`,
        type: "TASK_STATUS",
        link: `/projects/${taskBefore.projectId}`,
        actorId: actor.id,
        entityType: "TASK",
        entityId: taskId,
      });
    }
  }

  return {
    id: updated.id,
    title: updated.title,
    description: updated.description,
    status: updated.status,
    priority: updated.priority,
    startDate: updated.startDate?.toISOString() || null,
    dueDate: updated.dueDate?.toISOString() || null,
    projectId: updated.projectId,
    creatorId: updated.creatorId,
    assigneeId: updated.assigneeId,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function getTasks(
  projectId: string,
  options: {
    status?: TaskStatus;
    assigneeId?: string;
    search?: string;
  } = {}
): Promise<TaskDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  await requireProjectAccess(actor.id, actor.role, projectId);

  const tasks = await prisma.task.findMany({
    where: {
      projectId,
      status: options.status,
      assigneeId: options.assigneeId,
      OR: options.search ? [
        { title: { contains: options.search, mode: "insensitive" } },
        { description: { contains: options.search, mode: "insensitive" } },
      ] : undefined,
    },
    orderBy: { createdAt: "desc" },
  });

  return tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    startDate: task.startDate?.toISOString() || null,
    dueDate: task.dueDate?.toISOString() || null,
    projectId: task.projectId,
    creatorId: task.creatorId,
    assigneeId: task.assigneeId,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  }));
}

export async function getTask(taskId: string): Promise<TaskWithDetailsDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      createdBy: { select: { name: true, email: true } },
      assignee: { select: { name: true, email: true } },
      project: { select: { name: true } },
    },
  });

  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  const dto: TaskDTO = {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    startDate: task.startDate?.toISOString() || null,
    dueDate: task.dueDate?.toISOString() || null,
    projectId: task.projectId,
    creatorId: task.creatorId,
    assigneeId: task.assigneeId,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };

  return {
    ...dto,
    creator: task.createdBy,
    assignee: task.assignee,
    project: task.project,
  };
}

export async function deleteTask(taskId: string): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, title: true, projectId: true, creatorId: true, assigneeId: true },
  });
  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  const access = await requireProjectAccess(actor.id, actor.role, task.projectId);
  const canDelete =
    access.canManage || task.creatorId === actor.id || task.assigneeId === actor.id;
  if (!canDelete) {
    throw new AppError("FORBIDDEN", "You do not have permission to delete this task", 403);
  }

  await prisma.$transaction(async (tx) => {
    await tx.attachment.deleteMany({
      where: { entityType: "TASK", entityId: taskId },
    });
    await tx.task.delete({ where: { id: taskId } });
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TASK_DELETED",
      entityType: "TASK",
      entityId: taskId,
      details: { projectId: task.projectId, title: task.title },
    },
    actor
  );
}

/**
 * Bulk-create tasks from numbered list input matching the copy format:
 *   1. Title one
 *       - Subtask A
 *       - Subtask B
 *   2. Title two
 * Subtasks are converted to Tiptap interactive checkboxes!
 */
export async function createTasksBulk(
  projectId: string,
  payload: {
    bulkText: string;
    status: TaskStatus;
    priority: Priority;
    assigneeId?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
  }
): Promise<{ count: number }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  await requireProjectAccess(actor.id, actor.role, projectId);

  if (payload.assigneeId) {
    const isMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: payload.assigneeId } },
    });
    if (!isMember) {
      throw new AppError("VALIDATION_ERROR", "Assignee must be a project member", 400);
    }
  }

  const lines = payload.bulkText.split(/\r?\n/);
  const items: { title: string; subtasks: string[] }[] = [];

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const isSub = /^\s+[-*•]/.test(rawLine) || /^[-*•]\s+/.test(rawLine);
    const numbered = rawLine.match(/^\s*\d+[.)]\s+(.*)$/);

    if (numbered && numbered[1].trim()) {
      items.push({ title: numbered[1].trim().slice(0, 255), subtasks: [] });
    } else if (isSub && items.length > 0) {
      const cleaned = rawLine.trim().replace(/^[-*•]\s+/, "").trim();
      if (cleaned) items[items.length - 1].subtasks.push(cleaned);
    } else if (!isSub && rawLine.trim()) {
      items.push({ title: rawLine.trim().slice(0, 255), subtasks: [] });
    }
  }

  if (items.length === 0) {
    throw new AppError("VALIDATION_ERROR", "No valid tasks found in bulk input", 400);
  }

  const startDate = payload.startDate ? new Date(payload.startDate) : null;
  const dueDate = payload.dueDate ? new Date(payload.dueDate) : null;

  await prisma.$transaction(
    items.map((item) => {
      const html =
        item.subtasks.length > 0
          ? `<ul data-type="taskList">${item.subtasks
              .map(
                (s) =>
                  `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${s
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")}</p></div></li>`
              )
              .join("")}</ul>`
          : null;

      return prisma.task.create({
        data: {
          title: item.title,
          description: html ? sanitizeRichHtml(html) : null,
          status: payload.status,
          priority: payload.priority,
          startDate,
          dueDate,
          projectId,
          creatorId: actor.id,
          assigneeId: payload.assigneeId || null,
        },
      });
    })
  );

  await recordAudit(
    {
      actorId: actor.id,
      action: "TASKS_BULK_CREATED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { count: items.length, status: payload.status },
    },
    actor
  );

  return { count: items.length };
}
