import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  projectMember: {
    findUnique: vi.fn(),
  },
  project: {
    findUnique: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("next-auth", () => ({}));
vi.mock("@/lib/session", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("server-only", () => ({ default: () => {} }));

import { getProjectAccess } from "@/lib/project-access";

describe("project-access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null when project does not exist", async () => {
    mockPrisma.project.findUnique.mockResolvedValue(null);
    const result = await getProjectAccess("user1", "MEMBER", "proj1");
    expect(result).toBeNull();
  });

  it("returns null for non-company admin when project is private and user is not a member", async () => {
    mockPrisma.project.findUnique.mockResolvedValue({ id: "proj1", isPrivate: true, status: "ACTIVE" });
    mockPrisma.projectMember.findUnique.mockResolvedValue(null);
    const result = await getProjectAccess("user1", "MEMBER", "proj1");
    expect(result).toBeNull();
  });

  it("returns access for company admin on private project", async () => {
    mockPrisma.project.findUnique.mockResolvedValue({ id: "proj1", isPrivate: true, status: "ACTIVE" });
    mockPrisma.projectMember.findUnique.mockResolvedValue(null);
    const result = await getProjectAccess("user1", "SUPER_ADMIN", "proj1");
    expect(result).toBeDefined();
    expect(result?.canManage).toBe(true);
  });

  it("returns access for company-wide project membership", async () => {
    mockPrisma.project.findUnique.mockResolvedValue({ id: "proj1", isPrivate: false, status: "ACTIVE" });
    mockPrisma.projectMember.findUnique.mockResolvedValue({ role: "MEMBER" });
    const result = await getProjectAccess("user1", "MEMBER", "proj1");
    expect(result?.projectRole).toBe("MEMBER");
    expect(result?.canManage).toBe(false);
  });
});
