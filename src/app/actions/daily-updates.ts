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

function getNormalizedTodayUTC(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function submitDailyUpdate(
  data: z.infer<typeof dailyUpdateSchema> | FormData
): Promise<DailyUpdateDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const parsedData =
    data instanceof FormData
      ? dailyUpdateSchema.safeParse(Object.fromEntries(data))
      : dailyUpdateSchema.safeParse(data);

  if (!parsedData.success) {
    throw new AppError("VALIDATION_ERROR", parsedData.error.errors[0].message, 400);
  }

  const { completed, workingOn, blockers, visibility, date: inputDate } =
    parsedData.data;

  const targetDate = inputDate ? new Date(inputDate) : getNormalizedTodayUTC();
  if (isNaN(targetDate.getTime())) {
    throw new AppError("VALIDATION_ERROR", "Invalid date format", 400);
  }

  const update = await prisma.dailyUpdate.upsert({
    where: {
      userId_date: {
        userId: actor.id,
        date: targetDate,
      },
    },
    update: {
      completed,
      workingOn,
      blockers,
      visibility,
    },
    create: {
      userId: actor.id,
      date: targetDate,
      completed,
      workingOn,
      blockers,
      visibility,
    },
    include: {
      user: { select: { name: true, email: true } },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "DAILY_UPDATE_SUBMITTED",
      entityType: "USER",
      entityId: actor.id,
      details: {
        date: targetDate.toISOString().split("T")[0],
        visibility,
      },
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

/**
 * Returns daily updates the acting user is permitted to view:
 * - SUPER_ADMIN & CO_FOUNDER: all updates (PUBLIC + ADMINS_ONLY)
 * - MEMBER: PUBLIC updates + their own updates
 */
export async function getDailyUpdates(dateStr?: string): Promise<DailyUpdateDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const targetDate = dateStr ? new Date(dateStr) : getNormalizedTodayUTC();
  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";

  const updates = await prisma.dailyUpdate.findMany({
    where: {
      date: targetDate,
      ...(isAdmin
        ? {}
        : {
            OR: [{ visibility: "PUBLIC" }, { userId: actor.id }],
          }),
    },
    include: {
      user: { select: { name: true, email: true } },
    },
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
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const targetDate = dateStr ? new Date(dateStr) : getNormalizedTodayUTC();
  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";

  const update = await prisma.dailyUpdate.findUnique({
    where: {
      userId_date: {
        userId,
        date: targetDate,
      },
    },
    include: {
      user: { select: { name: true, email: true } },
    },
  });

  if (!update) return null;

  // Enforce visibility check
  if (
    update.visibility === "ADMINS_ONLY" &&
    !isAdmin &&
    update.userId !== actor.id
  ) {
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
