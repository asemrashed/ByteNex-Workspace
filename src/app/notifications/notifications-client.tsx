"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/app/actions/notifications";
import type { NotificationDTO } from "@/lib/notifications";
import { Button } from "@/components/ui/button";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function NotificationsClient({
  initialNotifications,
}: {
  initialNotifications: NotificationDTO[];
}) {
  const [notifications, setNotifications] =
    useState<NotificationDTO[]>(initialNotifications);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  function handleMarkAsRead(notificationId: string) {
    setError(null);
    startTransition(async () => {
      try {
        await markNotificationAsRead(notificationId);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        );
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to mark notification as read");
      }
    });
  }

  function handleMarkAllAsRead() {
    setError(null);
    startTransition(async () => {
      try {
        await markAllNotificationsAsRead();
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to mark all as read");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
              : "You are all caught up."}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAllAsRead}
            disabled={isPending}
          >
            <CheckCheck className="mr-2 h-4 w-4" />
            Mark all as read
          </Button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="rounded-xl border bg-white p-12 text-center shadow-sm">
          <Bell className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-white shadow-sm">
          {notifications.map((notification) => {
            const inner = (
              <div
                className={cn(
                  "flex items-start justify-between gap-4 p-4 transition-colors",
                  !notification.isRead && "bg-emerald-50/40"
                )}
              >
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {!notification.isRead && (
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    )}
                    <h3 className="text-sm font-semibold text-slate-900">
                      {notification.title}
                    </h3>
                  </div>
                  <p className="text-sm text-slate-600">{notification.message}</p>
                  <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {notification.type.replace(/_/g, " ")}
                    </span>
                    <span>
                      {new Date(notification.createdAt).toLocaleString("en-US", {
                        timeZone: "Asia/Dhaka",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
                {!notification.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleMarkAsRead(notification.id);
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            );

            return notification.link ? (
              <Link
                key={notification.id}
                href={notification.link}
                className="block hover:bg-slate-50/80"
                onClick={() => {
                  if (!notification.isRead) handleMarkAsRead(notification.id);
                }}
              >
                {inner}
              </Link>
            ) : (
              <div key={notification.id}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
