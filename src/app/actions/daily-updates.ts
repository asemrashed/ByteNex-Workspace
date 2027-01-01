"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";

const dailyUpdateSchema = z.object({
  completed: z.string().trim().min(1, "Completed tasks description is required"),
  workingOn: z.string().trim().min(1, "What you are working on is required"),
  blockers: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v)),
  visibility: z.enum(["PUBLIC", "ADMINS_ONLY"]).default("PUBLIC"),
  date: z.string().optional(),
});

export type DailyUpdateDTO = {
  id: string;
  userId: string;
  date: string;
  completed: string;
  workingOn: string;
  blockers: string | null;
  visibility: "PUBLIC" | "ADMINS_ONLY";
  createdAt: string;
  updatedAt: string;
  user?: { name: string | null; email: string };
};

export type AutoUserDailySummary = {
  userId: string;
  name: string;
  role: string;
  date: string;
  projectsCreated: { id: string; name: string }[];
  tasksCreated: { id: string; title: string; projectId: string; status: string }[];
  tasksCompleted: { id: string; title: string; projectId: string }[];
  tasksInProgress: { id: string; title: string; projectId: string; status: string }[];
  totalAssignedOpen: number;
  targetCount: number;
  achievedCount: number;
  reactions: { emoji: string; count: number; reactedByMe: boolean }[];
};

const ALLOWED_EMOJIS = ["👍", "🔥", "🎉", "👏", "❤️"];

function getNormalizedTodayUTC(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function submitDailyUpdate(
  data: z.infer<typeof dailyUpdateSchema> | FormData
): Promise<DailyUpdateDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const parsedData =
    data instanceof FormData
      ? dailyUpdateSchema.safeParse(Object.fromEntries(data))
      : dailyUpdateSchema.safeParse(data);

  if (!parsedData.success) {
    throw new AppError("VALIDATION_ERROR", parsedData.error.errors[0].message, 400);
  }

  const { completed, workingOn, blockers, visibility, date: inputDate } = parsedData.data;
  const targetDate = inputDate ? new Date(inputDate) : getNormalizedTodayUTC();
  if (isNaN(targetDate.getTime())) {
    throw new AppError("VALIDATION_ERROR", "Invalid date format", 400);
  }

  const update = await prisma.dailyUpdate.upsert({
    where: { userId_date: { userId: actor.id, date: targetDate } },
    update: { completed, workingOn, blockers, visibility },
    create: { userId: actor.id, date: targetDate, completed, workingOn, blockers, visibility },
    include: { user: { select: { name: true, email: true } } },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "DAILY_UPDATE_SUBMITTED",
      entityType: "USER",
      entityId: actor.id,
      details: { date: targetDate.toISOString().split("T")[0], visibility },
    },
    actor
  );

  return {
    id: update.id,
    userId: update.userId,
    date: update.date.toISOString().split("T")[0],
    completed: update.completed,
    workingOn: update.workingOn,
    blockers: update.blockers,
    visibility: update.visibility,
    createdAt: update.createdAt.toISOString(),
    updatedAt: update.updatedAt.toISOString(),
    user: update.user,
  };
}

export async function getDailyUpdates(dateStr?: string): Promise<DailyUpdateDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const targetDate = dateStr ? new Date(dateStr) : getNormalizedTodayUTC();
  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";

  const updates = await prisma.dailyUpdate.findMany({
    where: {
      date: targetDate,
      ...(isAdmin ? {} : { OR: [{ visibility: "PUBLIC" }, { userId: actor.id }] }),
    },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });

  return updates.map((update) => ({
    id: update.id,
    userId: update.userId,
    date: update.date.toISOString().split("T")[0],
    completed: update.completed,
    workingOn: update.workingOn,
    blockers: update.blockers,
    visibility: update.visibility,
    createdAt: update.createdAt.toISOString(),
    updatedAt: update.updatedAt.toISOString(),
    user: update.user,
  }));
}

export async function getUserDailyUpdate(
  userId: string,
  dateStr?: string
): Promise<DailyUpdateDTO | null> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const targetDate = dateStr ? new Date(dateStr) : getNormalizedTodayUTC();
  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";

  const update = await prisma.dailyUpdate.findUnique({
    where: { userId_date: { userId, date: targetDate } },
    include: { user: { select: { name: true, email: true } } },
  });

  if (!update) return null;
  if (update.visibility === "ADMINS_ONLY" && !isAdmin && update.userId !== actor.id) {
    return null;
  }

  return {
    id: update.id,
    userId: update.userId,
    date: update.date.toISOString().split("T")[0],
    completed: update.completed,
    workingOn: update.workingOn,
    blockers: update.blockers,
    visibility: update.visibility,
    createdAt: update.createdAt.toISOString(),
    updatedAt: update.updatedAt.toISOString(),
    user: update.user,
  };
}

/**
 * Automatically builds today's progress summary for ALL active users
 * from real Projects, Tasks, and ActivityLog entries (no manual entry needed).
 * Reactions are persisted in ActivityLog (action: "DAILY_REACTION") — zero migration needed.
 */
export async function getAutoDailyUpdates(
  dateStr?: string
): Promise<AutoUserDailySummary[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const dayStart = dateStr ? new Date(dateStr) : getNormalizedTodayUTC();
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const isoDate = dayStart.toISOString().split("T")[0];

  const [users, projectsToday, tasksCreatedToday, tasksUpdatedToday, allOpenAssigned, reactionLogs] =
    await Promise.all([
      prisma.user.findMany({
        where: { isActive: true },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
      }),
      prisma.project.findMany({
        where: { createdAt: { gte: dayStart, lt: dayEnd } },
        select: { id: true, name: true, createdById: true },
      }),
      prisma.task.findMany({
        where: { createdAt: { gte: dayStart, lt: dayEnd } },
        select: { id: true, title: true, projectId: true, status: true, creatorId: true },
      }),
      prisma.task.findMany({
        where: { updatedAt: { gte: dayStart, lt: dayEnd } },
        select: {
          id: true,
          title: true,
          projectId: true,
          status: true,
          assigneeId: true,
          creatorId: true,
        },
      }),
      prisma.task.groupBy({
        by: ["assigneeId"],
        where: { assigneeId: { not: null }, status: { not: "DONE" } },
        _count: { _all: true },
      }),
      prisma.activityLog.findMany({
        where: { action: "DAILY_REACTION", entityType: "USER" },
        select: { id: true, actorId: true, entityId: true, details: true },
        orderBy: { createdAt: "desc" },
        take: 1000,
      }),
    ]);

  const openMap = new Map<string, number>();
  for (const row of allOpenAssigned) {
    if (row.assigneeId) openMap.set(row.assigneeId, row._count._all);
  }

  const reactionMap = new Map<string, Map<string, Set<string>>>();
  for (const log of reactionLogs) {
    if (!log.details) continue;
    try {
      const parsed = JSON.parse(log.details) as { date?: string; emoji?: string };
      if (parsed.date !== isoDate || !parsed.emoji) continue;
      if (!reactionMap.has(log.entityId)) reactionMap.set(log.entityId, new Map());
      const emojiMap = reactionMap.get(log.entityId)!;
      if (!emojiMap.has(parsed.emoji)) emojiMap.set(parsed.emoji, new Set());
      emojiMap.get(parsed.emoji)!.add(log.actorId);
    } catch {
      // ignore malformed log details
    }
  }

  return users.map((u) => {
    const pCreated = projectsToday
      .filter((p) => p.createdById === u.id)
      .map((p) => ({ id: p.id, name: p.name }));
    const tCreated = tasksCreatedToday
      .filter((t) => t.creatorId === u.id)
      .map((t) => ({ id: t.id, title: t.title, projectId: t.projectId, status: t.status }));
    const tCompleted = tasksUpdatedToday
      .filter((t) => (t.assigneeId === u.id || t.creatorId === u.id) && t.status === "DONE")
      .map((t) => ({ id: t.id, title: t.title, projectId: t.projectId }));
    const tInProgress = tasksUpdatedToday
      .filter(
        (t) =>
          (t.assigneeId === u.id || t.creatorId === u.id) &&
          (t.status === "IN_PROGRESS" || t.status === "TESTING" || t.status === "REVIEW")
      )
      .map((t) => ({ id: t.id, title: t.title, projectId: t.projectId, status: t.status }));

    const totalAssignedOpen = openMap.get(u.id) ?? 0;
    const achievedCount = tCompleted.length;
    const targetCount = Math.max(
      achievedCount + tInProgress.length,
      achievedCount + totalAssignedOpen,
      1
    );

    const emojiMap = reactionMap.get(u.id);
    const reactions = ALLOWED_EMOJIS.map((emoji) => {
      const voters = emojiMap?.get(emoji);
      return {
        emoji,
        count: voters?.size ?? 0,
        reactedByMe: voters ? voters.has(actor.id) : false,
      };
    });

    return {
      userId: u.id,
      name: u.name || "Team Member",
      role: u.role,
      date: isoDate,
      projectsCreated: pCreated,
      tasksCreated: tCreated,
      tasksCompleted: tCompleted,
      tasksInProgress: tInProgress,
      totalAssignedOpen,
      targetCount,
      achievedCount,
      reactions,
    };
  });
}

export async function toggleDailyReaction(
  targetUserId: string,
  dateStr: string,
  emoji: string
): Promise<{ success: boolean }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  if (!ALLOWED_EMOJIS.includes(emoji)) {
    throw new AppError("VALIDATION_ERROR", "Unsupported reaction", 400);
  }

  const existing = await prisma.activityLog.findMany({
    where: {
      actorId: actor.id,
      action: "DAILY_REACTION",
      entityType: "USER",
      entityId: targetUserId,
    },
    select: { id: true, details: true },
  });

  const match = existing.find((row) => {
    if (!row.details) return false;
    try {
      const d = JSON.parse(row.details) as { date?: string; emoji?: string };
      return d.date === dateStr && d.emoji === emoji;
    } catch {
      return false;
    }
  });

  if (match) {
    await prisma.activityLog.delete({ where: { id: match.id } });
  } else {
    await prisma.activityLog.create({
      data: {
        actorId: actor.id,
        action: "DAILY_REACTION",
        entityType: "USER",
        entityId: targetUserId,
        details: JSON.stringify({ date: dateStr, emoji }),
      },
    });
  }

  return { success: true };
}
