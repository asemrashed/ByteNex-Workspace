"use server";

import { prisma } from "@/lib/db";
import {
  getSessionUserWithRole,
  listAccessibleProjectIds,
  requireProjectAccess,
} from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { getStorageProvider } from "@/lib/storage/factory";
import { validateUploadFile } from "@/lib/upload-validation";

export type AssetEntityType = "PROJECT" | "TASK" | "TICKET" | "NOTE" | "GENERAL";

export type AssetDTO = {
  id: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  projectId: string | null;
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
  previewUrl: string | null;
  uploadedById: string;
  uploaderName: string;
  createdAt: string;
};

/**
 * Authorize access to an entity for reading/uploading/deleting assets.
 */
async function authorizeEntity(
  actor: { id: string; role: string },
  entityType: string,
  entityId: string
) {
  if (entityType === "PROJECT") {
    await requireProjectAccess(actor.id, actor.role, entityId);
    return;
  }
  if (entityType === "TASK") {
    const task = await prisma.task.findUnique({
      where: { id: entityId },
      select: { projectId: true },
    });
    if (!task) throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
    await requireProjectAccess(actor.id, actor.role, task.projectId);
    return;
  }
  if (entityType === "NOTE") {
    const note = await prisma.note.findUnique({
      where: { id: entityId },
      include: { recipients: { select: { userId: true } } },
    });
    if (!note) throw new AppError("NOTE_NOT_FOUND", "Note not found", 404);
    const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
    const isAllowed =
      isAdmin ||
      note.creatorId === actor.id ||
      note.recipients.some((r) => r.userId === actor.id) ||
      (note.projectId && !note.isPrivate);
    if (!isAllowed) throw new AppError("FORBIDDEN", "Access denied", 403);
    return;
  }
  // TICKET or GENERAL: any authenticated active user
}

export async function listEntityAssets(
  entityType: AssetEntityType,
  entityId: string
): Promise<AssetDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  await authorizeEntity(actor, entityType, entityId);

  const rows = await prisma.attachment.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
  });

  const uploaderIds = [...new Set(rows.map((r) => r.uploadedById))];
  const uploaders = uploaderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: uploaderIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const uploaderMap = new Map(uploaders.map((u) => [u.id, u.name || u.email]));

  const provider = getStorageProvider();

  return Promise.all(
    rows.map(async (r) => {
      let previewUrl: string | null = null;
      if (r.fileType.startsWith("image/")) {
        try {
          previewUrl = await provider.getUrl({ storageKey: r.fileUrl });
        } catch {
          previewUrl = null;
        }
      }
      return {
        id: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        entityLabel: entityType,
        projectId: entityType === "PROJECT" ? entityId : null,
        fileName: r.fileName,
        fileSize: r.fileSize,
        fileType: r.fileType,
        storageKey: r.fileUrl,
        previewUrl,
        uploadedById: r.uploadedById,
        uploaderName: uploaderMap.get(r.uploadedById) || "Team member",
        createdAt: r.createdAt.toISOString(),
      };
    })
  );
}

export async function listAllAssets(filters?: {
  entityType?: string;
  fileCategory?: "image" | "document" | "";
  search?: string;
}): Promise<AssetDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const isCompanyAdmin =
    actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
  const accessibleProjectIds = await listAccessibleProjectIds(
    actor.id,
    actor.role
  );

  const [rows, accessibleTasks, accessibleProjects] = await Promise.all([
    prisma.attachment.findMany({
      where: {
        ...(filters?.entityType ? { entityType: filters.entityType } : {}),
        ...(filters?.fileCategory === "image"
          ? { fileType: { startsWith: "image/" } }
          : filters?.fileCategory === "document"
            ? { NOT: { fileType: { startsWith: "image/" } } }
            : {}),
        ...(filters?.search
          ? { fileName: { contains: filters.search, mode: "insensitive" } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.task.findMany({
      where: { projectId: { in: accessibleProjectIds } },
      select: { id: true, title: true, projectId: true },
    }),
    prisma.project.findMany({
      where: { id: { in: accessibleProjectIds } },
      select: { id: true, name: true },
    }),
  ]);

  const projectMap = new Map(accessibleProjects.map((p) => [p.id, p.name]));
  const taskMap = new Map(
    accessibleTasks.map((t) => [t.id, { title: t.title, projectId: t.projectId }])
  );

  // Filter out private project/task assets for non-admin members
  const visibleRows = isCompanyAdmin
    ? rows
    : rows.filter((r) => {
        if (r.entityType === "PROJECT") return projectMap.has(r.entityId);
        if (r.entityType === "TASK") return taskMap.has(r.entityId);
        return true;
      });

  const uploaderIds = [...new Set(visibleRows.map((r) => r.uploadedById))];
  const uploaders = uploaderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: uploaderIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const uploaderMap = new Map(uploaders.map((u) => [u.id, u.name || u.email]));

  const provider = getStorageProvider();

  return Promise.all(
    visibleRows.map(async (r) => {
      let entityLabel = "General";
      let projectId: string | null = null;
      if (r.entityType === "PROJECT") {
        entityLabel = projectMap.get(r.entityId) || "Project";
        projectId = r.entityId;
      } else if (r.entityType === "TASK") {
        const t = taskMap.get(r.entityId);
        entityLabel = t ? `Task: ${t.title}` : "Task";
        projectId = t?.projectId ?? null;
      } else if (r.entityType === "TICKET") {
        entityLabel = "Ticket";
      } else if (r.entityType === "NOTE") {
        entityLabel = "Note";
      }

      let previewUrl: string | null = null;
      if (r.fileType.startsWith("image/")) {
        try {
          previewUrl = await provider.getUrl({ storageKey: r.fileUrl });
        } catch {
          previewUrl = null;
        }
      }

      return {
        id: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        entityLabel,
        projectId,
        fileName: r.fileName,
        fileSize: r.fileSize,
        fileType: r.fileType,
        storageKey: r.fileUrl,
        previewUrl,
        uploadedById: r.uploadedById,
        uploaderName: uploaderMap.get(r.uploadedById) || "Team member",
        createdAt: r.createdAt.toISOString(),
      };
    })
  );
}

export async function uploadAsset(
  formData: FormData
): Promise<{ success: true; asset: AssetDTO } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const entityType = String(formData.get("entityType") || "GENERAL").toUpperCase();
  const entityId = String(formData.get("entityId") || "workspace");
  const file = formData.get("file") as File | null;

  if (!file || file.size === 0) {
    return { success: false, error: "Please select a file to upload." };
  }

  if (!["PROJECT", "TASK", "TICKET", "NOTE", "GENERAL"].includes(entityType)) {
    return { success: false, error: "Invalid asset category." };
  }

  await authorizeEntity(actor, entityType, entityId);

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const validation = validateUploadFile(buffer, file.type, file.name);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const provider = getStorageProvider();
  let storageKey: string;
  let previewUrl: string | null = null;
  try {
    const result = await provider.upload({
      buffer,
      mimeType: file.type,
      fileName: file.name,
    });
    storageKey = result.storageKey;
    if (file.type.startsWith("image/")) {
      previewUrl = await provider.getUrl({ storageKey });
    }
  } catch (err: any) {
    return { success: false, error: err?.message || "Upload failed. Check Cloudinary configuration." };
  }

  const record = await prisma.attachment.create({
    data: {
      entityType,
      entityId,
      fileUrl: storageKey,
      publicId: storageKey,
      fileName: file.name,
      fileSize: buffer.length,
      fileType: file.type,
      uploadedById: actor.id,
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "ASSET_UPLOADED",
      entityType: entityType === "GENERAL" ? "USER" : (entityType as any),
      entityId: entityType === "GENERAL" ? actor.id : entityId,
      details: { fileName: file.name, fileSize: buffer.length, entityType },
    },
    actor
  );

  return {
    success: true,
    asset: {
      id: record.id,
      entityType: record.entityType,
      entityId: record.entityId,
      entityLabel: entityType,
      projectId: entityType === "PROJECT" ? entityId : null,
      fileName: record.fileName,
      fileSize: record.fileSize,
      fileType: record.fileType,
      storageKey: record.fileUrl,
      previewUrl,
      uploadedById: actor.id,
      uploaderName: actor.email,
      createdAt: record.createdAt.toISOString(),
    },
  };
}

/**
 * Attach an external Video / Image / PDF link (no size limit, zero migration needed).
 */
export async function addLinkAsset(input: {
  entityType: AssetEntityType;
  entityId: string;
  url: string;
  fileName: string;
  kind: "video" | "image" | "pdf";
}): Promise<{ success: true; asset: AssetDTO } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const trimmed = input.url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return { success: false, error: "Please enter a valid http(s) URL." };
  }

  await authorizeEntity(actor, input.entityType, input.entityId);

  const fileType =
    input.kind === "video"
      ? "video/mp4"
      : input.kind === "image"
        ? "image/png"
        : "application/pdf";

  const record = await prisma.attachment.create({
    data: {
      entityType: input.entityType,
      entityId: input.entityId,
      fileUrl: `link:${trimmed}`,
      publicId: `link:${trimmed}`,
      fileName: input.fileName.trim() || `${input.kind.toUpperCase()} Link`,
      fileSize: 0,
      fileType,
      uploadedById: actor.id,
    },
  });

  return {
    success: true,
    asset: {
      id: record.id,
      entityType: record.entityType,
      entityId: record.entityId,
      entityLabel: input.entityType,
      projectId: input.entityType === "PROJECT" ? input.entityId : null,
      fileName: record.fileName,
      fileSize: 0,
      fileType: record.fileType,
      storageKey: record.fileUrl,
      previewUrl: trimmed,
      uploadedById: actor.id,
      uploaderName: actor.email,
      createdAt: record.createdAt.toISOString(),
    },
  };
}

export async function getAssetDownloadUrl(
  assetId: string
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const asset = await prisma.attachment.findUnique({ where: { id: assetId } });
  if (!asset) return { success: false, error: "File not found" };

  await authorizeEntity(actor, asset.entityType, asset.entityId);

  try {
    const url = await getStorageProvider().getUrl({ storageKey: asset.fileUrl });
    return { success: true, url };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to generate download URL" };
  }
}

export async function deleteAsset(
  assetId: string
): Promise<{ success: true } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) throw new AppError("UNAUTHORIZED", "You must be signed in", 401);

  const asset = await prisma.attachment.findUnique({ where: { id: assetId } });
  if (!asset) return { success: false, error: "File not found" };

  await authorizeEntity(actor, asset.entityType, asset.entityId);

  const isCompanyAdmin =
    actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
  if (!isCompanyAdmin && asset.uploadedById !== actor.id) {
    return { success: false, error: "You can only delete files you uploaded." };
  }

  try {
    await getStorageProvider().delete({ storageKey: asset.fileUrl });
  } catch (err) {
    console.warn("[assets] Storage delete warning:", err);
  }

  await prisma.attachment.delete({ where: { id: assetId } });

  await recordAudit(
    {
      actorId: actor.id,
      action: "ASSET_DELETED",
      entityType: asset.entityType === "GENERAL" ? "USER" : (asset.entityType as any),
      entityId: asset.entityType === "GENERAL" ? actor.id : asset.entityId,
      details: { fileName: asset.fileName },
    },
    actor
  );

  return { success: true };
}
