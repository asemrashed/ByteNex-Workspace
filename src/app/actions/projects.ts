"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import type { ProjectStatus } from "@prisma/client";
import {
  getSessionUserWithRole,
  requireProjectManager,
  requireProjectAccess,
} from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { sanitizeRichHtml } from "@/lib/sanitize";

const projectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(120),
  description: z.string().trim().max(2000).optional(),
  status: z
    .enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"])
    .default("PLANNING"),
  isPrivate: z.preprocess((val) => val === "true" || val === true, z.boolean()),
  assigneeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v)),
});

const projectUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    status: z
      .enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"])
      .optional(),
    assigneeId: z
      .string()
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "No changes supplied",
  });

export type ProjectInput = z.infer<typeof projectSchema>;

export type ProjectDTO = {
  id: string;
  name: string;
  description: string | null;
  status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
  isPrivate: boolean;
  assigneeId: string | null;
  assignee: { id: string; name: string | null; email: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type ProjectMemberDTO = {
  userId: string;
  name: string | null;
  email: string;
  role: "ADMIN" | "MEMBER";
  joinedAt: string;
};

export type ProjectWithMembersDTO = ProjectDTO & {
  memberCount: number;
  members: ProjectMemberDTO[];
};

export async function createProject(formData: FormData): Promise<ProjectDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  const project = await prisma.project.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description
        ? sanitizeRichHtml(parsed.data.description)
        : null,
      status: parsed.data.status,
      isPrivate: parsed.data.isPrivate,
      createdById: actor.id,
      assigneeId: parsed.data.assigneeId || null,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  // The creator always becomes a project administrator.
  await prisma.projectMember.create({
    data: { projectId: project.id, userId: actor.id, role: "ADMIN" },
  });

  // Ensure the assignee is also a member of the project.
  if (parsed.data.assigneeId && parsed.data.assigneeId !== actor.id) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: { projectId: project.id, userId: parsed.data.assigneeId },
      },
      update: {},
      create: { projectId: project.id, userId: parsed.data.assigneeId, role: "MEMBER" },
    });
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_CREATED",
      entityType: "PROJECT",
      entityId: project.id,
      details: {
        name: project.name,
        status: project.status,
        isPrivate: project.isPrivate,
      },
    },
    actor
  );

  return toProjectDTO(project);
}

export async function updateProject(
  projectId: string,
  formData: FormData
): Promise<ProjectDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const parsed = projectUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  // Company admins manage any project; otherwise only project ADMINs.
  const access = await requireProjectManager(actor.id, actor.role, projectId);

  const before = await prisma.project.findUnique({
    where: { id: projectId },
    select: { name: true, description: true, status: true },
  });
  if (!before) {
    throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined
        ? {
            description: parsed.data.description
              ? sanitizeRichHtml(parsed.data.description)
              : null,
          }
        : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.assigneeId !== undefined
        ? { assigneeId: parsed.data.assigneeId || null }
        : {}),
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  if (parsed.data.assigneeId) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: { projectId, userId: parsed.data.assigneeId },
      },
      update: {},
      create: { projectId, userId: parsed.data.assigneeId, role: "MEMBER" },
    });
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_UPDATED",
      entityType: "PROJECT",
      entityId: projectId,
      details: {
        changedFields: Object.keys(parsed.data),
        before: {
          name: before.name,
          description: before.description,
          status: before.status,
        },
        after: {
          name: updated.name,
          description: updated.description,
          status: updated.status,
        },
      },
    },
    actor
  );

  return toProjectDTO(updated);
}

export async function listProjects(
  page: number = 1,
  pageSize: number = 20,
  search?: string,
  status?: string
): Promise<{
  items: ProjectDTO[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const user = await getSessionUserWithRole();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)));

  const searchFilter = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" as const } },
          { description: { contains: search, mode: "insensitive" as const } },
        ],
      }
    : {};

  const statusFilter = status ? { status: status as ProjectStatus } : {};

  // Members: company-wide projects only. Company admins: every project.
  // Private projects require an explicit membership (enforced on detail reads).
  const where =
    user.role === "MEMBER"
      ? { isPrivate: false, ...statusFilter, ...searchFilter }
      : { ...statusFilter, ...searchFilter };

  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        isPrivate: true,
        assigneeId: true,
        assignee: { select: { id: true, name: true, email: true } },
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.project.count({ where }),
  ]);

  return {
    items: items.map(toProjectDTO),
    total,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function getProject(projectId: string): Promise<ProjectWithMembersDTO> {
  const user = await getSessionUserWithRole();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      isPrivate: true,
      assigneeId: true,
      assignee: { select: { id: true, name: true, email: true } },
      createdAt: true,
      updatedAt: true,
      members: {
        select: {
          id: true,
          role: true,
          createdAt: true,
          user: {
            select: { id: true, name: true, email: true, role: true, image: true },
          },
        },
      },
    },
  });

  if (!project) {
    throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
  }

  // Members of private projects and all company admins may read details.
  if (user.role === "MEMBER" && project.isPrivate) {
    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { id: true },
    });
    if (!membership) {
      // Consistent 404 so private project existence is not leaked.
      throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
    }
  }

  return {
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    isPrivate: project.isPrivate,
    assigneeId: project.assigneeId,
    assignee: project.assignee,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    memberCount: project.members.length,
    members: project.members.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt.toISOString(),
    })),
  };
}

export async function listUsersForAssignment() {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  return prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
}

export async function addProjectMember(
  projectId: string,
  userId: string
): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  await requireProjectManager(actor.id, actor.role, projectId);

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!target || !target.isActive) {
    throw new AppError("VALIDATION_ERROR", "Selected user is not available", 400);
  }

  try {
    await prisma.projectMember.create({
      data: { projectId, userId, role: "MEMBER" },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("CONFLICT", "User is already a member", 409);
    }
    throw error;
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_MEMBER_ADDED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { userId },
    },
    actor
  );
}

export async function removeProjectMember(
  projectId: string,
  userId: string
): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  const access = await requireProjectManager(actor.id, actor.role, projectId);

  const targetMembership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  if (!targetMembership) {
    throw new AppError("PROJECT_NOT_FOUND", "Project member not found", 404);
  }

  if (targetMembership.role === "ADMIN") {
    // Do not let the last project admin be removed.
    const admins = await prisma.projectMember.count({
      where: { projectId, role: "ADMIN" },
    });
    if (admins <= 1) {
      throw new AppError(
        "CONFLICT",
        "Cannot remove the last project administrator",
        409
      );
    }
  }

  try {
    await prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId } },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("PROJECT_NOT_FOUND", "Project member not found", 404);
    }
    throw error;
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_MEMBER_REMOVED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { userId },
    },
    actor
  );
}

export async function setProjectStatus(
  projectId: string,
  status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED"
): Promise<ProjectDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  await requireProjectManager(actor.id, actor.role, projectId);

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { status },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_STATUS_CHANGED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { status },
    },
    actor
  );

  return toProjectDTO(updated);
}

export async function archiveProject(projectId: string): Promise<ProjectDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  await requireProjectManager(actor.id, actor.role, projectId);

  const before = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true },
  });
  if (!before) {
    throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { status: "CANCELLED" },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_ARCHIVED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { previousStatus: before.status, status: updated.status },
    },
    actor
  );

  return toProjectDTO(updated);
}

export async function deleteProject(projectId: string): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }
  await requireProjectManager(actor.id, actor.role, projectId);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true },
  });
  if (!project) {
    throw new AppError("PROJECT_NOT_FOUND", "Project not found", 404);
  }

  // Delete project (cascades to members, tasks, task comments; notes set null)
  await prisma.$transaction(async (tx) => {
    // Also clean up attachment records linked to this project
    await tx.attachment.deleteMany({
      where: { entityType: "PROJECT", entityId: projectId },
    });
    await tx.project.delete({ where: { id: projectId } });
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "PROJECT_DELETED",
      entityType: "PROJECT",
      entityId: projectId,
      details: { name: project.name },
    },
    actor
  );
}

function toProjectDTO(project: {
  id: string;
  name: string;
  description: string | null;
  status:
    | "PLANNING"
    | "ACTIVE"
    | "ON_HOLD"
    | "COMPLETED"
    | "CANCELLED";
  isPrivate: boolean;
  assigneeId?: string | null;
  assignee?: { id: string; name: string | null; email: string } | null;
  createdAt: Date;
  updatedAt: Date;
}): ProjectDTO {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    isPrivate: project.isPrivate,
    assigneeId: project.assigneeId ?? null,
    assignee: project.assignee ?? null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "P2002"
  );
}