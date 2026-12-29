import "server-only";

import { prisma } from "@/lib/db";
import { recordAuditSafe } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";

export type NotificationDTO = {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};

/** Create an in-app notification for a user. Best-effort: never blocks the caller. */
export async function createNotification({
  userId,
  title,
  message,
  type,
  link,
  actorId,
  entityType,
  entityId,
}: {
  userId: string;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  actorId?: string;
  entityType?: "PROJECT" | "TASK" | "TICKET" | "NOTE" | "USER" | "INVITATION" | "NOTIFICATION",
  entityId?: string;
}): Promise<void> {
  await prisma.notification.create({
    data: {
      userId,
      title,
      message,
      type,
      link: link ?? null,
      isRead: false,
    },
  });

  await recordAuditSafe(
    {
      actorId: actorId ?? userId,
      action: "NOTIFICATION_CREATED",
      entityType: (entityType ?? "NOTIFICATION") as any,
      entityId: entityId ?? userId,
      details: { title, type, targetUserId: userId },
    },
    actorId ?? userId
  );
}

/** Get notifications for a user, newest first. */
export async function getNotificationsForUser(userId: string): Promise<NotificationDTO[]> {
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    title: row.title,
    message: row.message,
    type: row.type,
    link: row.link,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Mark a notification as read. */
export async function markNotificationRead(
  notificationId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.userId !== userId) {
      return { success: false, error: "Notification not found" };
    }

    await prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to mark notification read" };
  }
}

/** Mark all notifications for a user as read. */
export async function markAllNotificationsRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
}

/** Count unread notifications for a user. */
export async function countUnreadNotifications(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}

/** Parse @username mentions from text content. Returns unique email-like mentions. */
export function parseMentions(content: string): string[] {
  const mentions = new Set<string>();
  const mentionRegex = /@([\w.]+)/g;
  let match: RegExpExecArray | null;
  while ((match = mentionRegex.exec(content)) !== null) {
    mentions.add(match[1]);
  }
  return Array.from(mentions);
}

/** Resolve mention handles to user IDs for active users. */
export async function resolveMentions(mentions: string[]): Promise<string[]> {
  if (mentions.length === 0) return [];
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: mentions.map((m) => ({ name: { contains: m, mode: "insensitive" } })),
    },
    select: { id: true, name: true },
  });
  return users.map((u) => u.id);
}
