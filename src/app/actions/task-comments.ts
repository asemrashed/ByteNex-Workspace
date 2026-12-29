"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole, requireProjectAccess } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { createNotification, resolveMentions } from "@/lib/notifications";

const commentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(5000),
});

export type TaskCommentDTO = {
  id: string;
  taskId: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    name: string | null;
    email: string;
  };
};

export async function getTaskComments(taskId: string): Promise<TaskCommentDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { projectId: true },
  });

  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  const comments = await prisma.taskComment.findMany({
    where: { taskId },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return comments.map((c) => ({
    id: c.id,
    taskId: c.taskId,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: c.author,
  }));
}

export async function addTaskComment(taskId: string, formData: FormData): Promise<TaskCommentDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { projectId: true, title: true },
  });

  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  const raw = Object.fromEntries(formData);
  const parsed = commentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Comment cannot be empty", 400);
  }

  const comment = await prisma.taskComment.create({
    data: {
      taskId,
      authorId: actor.id,
      content: parsed.data.content,
    },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
  });

  // Handle mentions
  const mentionRegex = /@([\w\s]+)/g;
  const mentions: string[] = [];
  let match;
  while ((match = mentionRegex.exec(parsed.data.content)) !== null) {
    mentions.push(match[1].trim());
  }

  if (mentions.length > 0) {
    const mentionedUserIds = await resolveMentions(mentions);
    for (const userId of mentionedUserIds) {
      if (userId !== actor.id) {
        await createNotification({
          userId,
          title: "New Mention",
          message: `You were mentioned in a task: ${task.title}`,
          type: "MENTION",
          link: `/projects/${task.projectId}`,
          actorId: actor.id,
          entityType: "TASK",
          entityId: taskId,
        });
      }
    }
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "TASK_COMMENT_ADDED",
      entityType: "TASK",
      entityId: taskId,
      details: { taskTitle: task.title },
    },
    actor
  );

  return {
    id: comment.id,
    taskId: comment.taskId,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: comment.author,
  };
}
