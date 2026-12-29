import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  notification: {
    create: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
  },
  activityLog: {
    create: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("server-only", () => ({ default: () => {} }));

import {
  createNotification,
  getNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
  countUnreadNotifications,
  parseMentions,
  resolveMentions,
} from "@/lib/notifications";

describe("notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createNotification", () => {
    it("creates a notification and audit log entry", async () => {
      mockPrisma.notification.create.mockResolvedValue({ id: "n1" });
      mockPrisma.activityLog.create.mockResolvedValue({ id: "a1" });

      await createNotification({
        userId: "u1",
        title: "Test",
        message: "Hello",
        type: "TEST",
        link: "/test",
        actorId: "actor1",
        entityType: "TASK",
        entityId: "task1",
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: "u1",
          title: "Test",
          message: "Hello",
          type: "TEST",
          link: "/test",
          isRead: false,
        },
      });
      expect(mockPrisma.activityLog.create).toHaveBeenCalled();
    });

    it("handles missing optional fields", async () => {
      mockPrisma.notification.create.mockResolvedValue({ id: "n1" });
      mockPrisma.activityLog.create.mockResolvedValue({ id: "a1" });

      await createNotification({
        userId: "u1",
        title: "Test",
        message: "Hello",
        type: "TEST",
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: "u1",
          title: "Test",
          message: "Hello",
          type: "TEST",
          link: null,
          isRead: false,
        },
      });
    });
  });

  describe("getNotificationsForUser", () => {
    it("returns notifications for a user", async () => {
      const rows = [{ id: "n1", userId: "u1", title: "Test", message: "Hi", type: "TEST", link: null, isRead: false, createdAt: new Date() }];
      mockPrisma.notification.findMany.mockResolvedValue(rows);

      const result = await getNotificationsForUser("u1");

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: "u1" },
        orderBy: { createdAt: "desc" },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe("markNotificationRead", () => {
    it("marks a notification as read when owned by user", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({ id: "n1", userId: "u1" });
      mockPrisma.notification.update.mockResolvedValue({ id: "n1" });

      const result = await markNotificationRead("n1", "u1");

      expect(result.success).toBe(true);
      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: "n1" },
        data: { isRead: true },
      });
    });

    it("returns failure when notification does not belong to user", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({ id: "n1", userId: "other" });

      const result = await markNotificationRead("n1", "u1");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Notification not found");
    });
  });

  describe("markAllNotificationsRead", () => {
    it("marks all unread notifications as read", async () => {
      mockPrisma.notification.updateMany.mockResolvedValue({ count: 3 });

      await markAllNotificationsRead("u1");

      expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: "u1", isRead: false },
        data: { isRead: true },
      });
    });
  });

  describe("countUnreadNotifications", () => {
    it("returns count of unread notifications", async () => {
      mockPrisma.notification.count.mockResolvedValue(2);

      const result = await countUnreadNotifications("u1");

      expect(result).toBe(2);
      expect(mockPrisma.notification.count).toHaveBeenCalledWith({
        where: { userId: "u1", isRead: false },
      });
    });
  });

  describe("parseMentions", () => {
    it("parses @username mentions", () => {
      const result = parseMentions("Hello @alice and @bob");
      expect(result).toEqual(expect.arrayContaining(["alice", "bob"]));
      expect(result).toHaveLength(2);
    });

    it("returns empty array when no mentions", () => {
      expect(parseMentions("Hello world")).toEqual([]);
    });

    it("deduplicates mentions", () => {
      const result = parseMentions("@alice @alice @bob");
      expect(result).toHaveLength(2);
    });
  });

  describe("resolveMentions", () => {
    it("resolves mentions to active user IDs", async () => {
      (mockPrisma as any).user = {
        findMany: vi.fn().mockResolvedValue([
          { id: "u1", name: "Alice" },
          { id: "u2", name: "Bob" },
        ]),
      } as unknown as any;

      const result = await resolveMentions(["alice", "bob"]);

      expect(result).toEqual(["u1", "u2"]);
    });
  });
});
