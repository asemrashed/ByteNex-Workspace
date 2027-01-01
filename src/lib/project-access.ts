import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { AppError } from "@/lib/auth-utils";
import { hasPermission, type Permission } from "@/lib/rbac";

export type SessionUser = {
  id: string;
  email: string;
  role:
    | "SUPER_ADMIN"
    | "ADMIN"
    | "DEVELOPER"
    | "SEO_STRATEGIST"
    | "SALES_MARKETING"
    | "CREATIVE"
    | "PRODUCT_SPECIALIST"
    | "MEMBER";
};

export type ProjectRole = "ADMIN" | "MEMBER" | null;

export type ProjectAccess = {
  projectId: string;
  projectRole: ProjectRole;
  /** True for company-wide projects (visible/readable to every active member). */
  isPrivate: boolean;
  /** True when the acting user may manage this project (admin or company admin). */
  canManage: boolean;
};

/**
 * Deduplicated per-request user lookup using React cache().
 * Prevents AppShell, Navbar, and Page from querying DB multiple times in one render.
 */
export const getSessionUserWithRole = cache(async (): Promise<SessionUser | null> => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;

  return { id: user.id, email: user.email, role: user.role };
});

/**
 * Resolve the acting user for a server action/route handler.
 * Throws 401 when there is no active session.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUserWithRole();
  if (!user) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  return user;
}

/** Require a permission on the acting user's role (company-wide). */
export async function requirePermission(
  permission: Permission
): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasPermission(user.role, permission)) {
    throw new AppError(
      "FORBIDDEN",
      "You do not have permission to perform this action",
      403
    );
  }
  return user;
}

export async function getMembership(
  userId: string,
  projectId: string
): Promise<ProjectRole> {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  return membership?.role ?? null;
}

export async function getProjectAccess(
  userId: string,
  role: string,
  projectId: string
): Promise<ProjectAccess | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, isPrivate: true, status: true },
  });
  if (!project) return null;

  const membership = await getMembership(userId, projectId);
  const isCompanyAdmin = role === "SUPER_ADMIN" || role === "ADMIN";

  if (!isCompanyAdmin && project.isPrivate && !membership) {
    // Do not leak the existence of private projects to non-members.
    return null;
  }

  const canManage =
    isCompanyAdmin || membership === "ADMIN";

  return {
    projectId,
    projectRole: membership,
    isPrivate: project.isPrivate,
    canManage,
  };
}

export async function requireProjectAccess(
  userId: string,
  role: string,
  projectId: string
): Promise<ProjectAccess> {
  const access = await getProjectAccess(userId, role, projectId);
  if (!access) {
    throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
  }
  return access;
}

export async function requireProjectManager(
  userId: string,
  role: string,
  projectId: string
): Promise<ProjectAccess> {
  const access = await requireProjectAccess(userId, role, projectId);
  if (!access.canManage) {
    throw new AppError(
      "FORBIDDEN",
      "You do not have permission to manage this project",
      403
    );
  }
  return access;
}

/** Projects this user can list. Company-wide projects plus private memberships. */
export async function listAccessibleProjectIds(userId: string, role: string) {
  if (role === "SUPER_ADMIN" || role === "ADMIN") {
    const rows = await prisma.project.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => row.id);
  }

  // Company-wide projects are readable by every active member;
  // private projects are only readable when the user is an explicit member.
  const [memberships, allProjects] = await Promise.all([
    prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    }),
    prisma.project.findMany({
      where: { isPrivate: false },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const ids = new Set<string>();
  for (const row of memberships) ids.add(row.projectId);
  for (const row of allProjects) ids.add(row.id);
  return [...ids];
}

export async function listProjectMembers(projectId: string) {
  return prisma.projectMember.findMany({
    where: { projectId },
    include: {
      user: {
        select: { id: true, name: true, email: true, role: true, image: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function listUserOptions() {
  return prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
}