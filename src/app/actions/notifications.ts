"use server";

import { getSessionUserWithRole } from "@/lib/project-access";
import { AppError } from "@/lib/auth-utils";
import {
  getNotificationsForUser,
  markNotificationRead as markReadHelper,
  markAllNotificationsRead as markAllReadHelper,
  countUnreadNotifications as countUnreadHelper,
  NotificationDTO
} from "@/lib/notifications";

export async function fetchMyNotifications(): Promise<NotificationDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  return getNotificationsForUser(actor.id);
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    return 0;
  }
  return countUnreadHelper(actor.id);
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  const result = await markReadHelper(notificationId, actor.id);
  if (!result.success) {
    throw new AppError("NOTIFICATION_ERROR", result.error || "Failed to mark as read", 400);
  }
}

export async function markAllNotificationsAsRead(): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  await markAllReadHelper(actor.id);
}
