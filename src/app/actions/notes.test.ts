import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  project: {
    findUnique: vi.fn(),
  },
  projectMember: {
    findUnique: vi.fn(),
  },
  note: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
  },
  activityLog: {
    create: vi.fn(),
  },
  notification: {
    create: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/project-access", () => ({
  getSessionUserWithRole: vi.fn(),
  getProjectAccess: vi.fn(),
}));

vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn(),
}));

vi.mock("@/lib/notifications", () => ({
  createNotification: vi.fn(),
}));

import {
  createNote,
  updateNote,
  deleteNote,
  getNotes,
  getNote,
} from "@/app/actions/notes";
import { getSessionUserWithRole, getProjectAccess } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";

describe("notes actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getSessionUserWithRole as any).mockResolvedValue({
      id: "actor1",
      email: "actor@test.com",
      role: "MEMBER",
    });
  });

  describe("createNote", () => {
    it("creates a note with recipients", async () => {
      mockPrisma.note.create.mockResolvedValue({
        id: "note1",
        title: "Test Note",
        content: "Content",
        isPrivate: false,
        creatorId: "actor1",
        projectId: null,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        createdBy: { name: "Actor", email: "actor@test.com" },
        project: null,
        recipients: [{ userId: "u1", user: { name: "User1", email: "u1@test.com" } }],
      });
      mockPrisma.activityLog.create.mockResolvedValue({});
      mockPrisma.notification.create.mockResolvedValue({});

      const result = await createNote({
        title: "Test Note",
        content: "Content",
        isPrivate: false,
        projectId: null,
        recipientIds: ["u1"],
      });

      expect(mockPrisma.note.create).toHaveBeenCalledWith({
        data: {
          title: "Test Note",
          content: "Content",
          isPrivate: false,
          creatorId: "actor1",
          projectId: null,
          recipients: { create: [{ userId: "u1" }] },
        },
        include: expect.any(Object),
      });
      expect(result.title).toBe("Test Note");
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "u1" })
      );
    });

    it("rejects unauthenticated users", async () => {
      (getSessionUserWithRole as any).mockResolvedValue(null);

      await expect(
        createNote({ title: "T", content: "C", recipientIds: [], isPrivate: false })
      ).rejects.toThrow(/must be signed in/);
    });

    it("validates required fields", async () => {
      await expect(
        createNote({ title: "", content: "C", recipientIds: [], isPrivate: false })
      ).rejects.toThrow(/Title is required/);
    });
  });

  describe("getNotes", () => {
    it("returns notes for the user", async () => {
      mockPrisma.note.findMany.mockResolvedValue([
        {
          id: "note1",
          title: "Note 1",
          content: "C",
          isPrivate: false,
          creatorId: "actor1",
          projectId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: { name: "Actor", email: "actor@test.com" },
          project: null,
          recipients: [],
        },
      ]);

      const result = await getNotes();

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe("Note 1");
    });
  });

  describe("getNote access control", () => {
    it("allows creator to read their own note", async () => {
      mockPrisma.note.findUnique.mockResolvedValue({
        id: "note1",
        title: "Test",
        content: "C",
        isPrivate: false,
        creatorId: "actor1",
        projectId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: { name: "Actor", email: "actor@test.com" },
        project: null,
        recipients: [],
      });

      const result = await getNote("note1");
      expect(result.title).toBe("Test");
    });

    it("rejects unauthorized access to private notes", async () => {
      mockPrisma.note.findUnique.mockResolvedValue({
        id: "note1",
        title: "Test",
        content: "C",
        isPrivate: true,
        creatorId: "other",
        projectId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: { name: "Other", email: "other@test.com" },
        project: null,
        recipients: [],
      });

      await expect(getNote("note1")).rejects.toThrow(/do not have access/);
    });
  });

  describe("deleteNote", () => {
    it("allows creator to delete their note", async () => {
      mockPrisma.note.findUnique.mockResolvedValue({
        id: "note1",
        title: "Test",
        creatorId: "actor1",
      });
      mockPrisma.note.delete.mockResolvedValue({});
      mockPrisma.activityLog.create.mockResolvedValue({});

      await deleteNote("note1");
      expect(mockPrisma.note.delete).toHaveBeenCalledWith({ where: { id: "note1" } });
    });

    it("rejects non-creator non-admin from deleting", async () => {
      mockPrisma.note.findUnique.mockResolvedValue({
        id: "note1",
        title: "Test",
        creatorId: "other",
      });

      await expect(deleteNote("note1")).rejects.toThrow(/do not have permission/);
    });
  });
});
