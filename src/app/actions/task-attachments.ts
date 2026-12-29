"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole, requireProjectAccess } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import type { TaskStatus, Priority } from "@prisma/client";
import { getStorageProvider } from "@/lib/storage/factory";
import type { StorageProvider } from "@/lib/storage/types";
import type { UploadedFile } from "@/components/ui/file-uploader";
import { validateUploadFile } from "@/lib/upload-validation";

// ---- Schemas ----

const attachmentUploadSchema = z.object({
  file: z.instanceof(File),
});

const attachmentDeleteSchema = z.object({
  attachmentId: z.string(),
});

/** DTO for attachment records */
export type AttachmentDTO = {
  id: string;
  storageKey: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileUrl: string;
  uploadedBy: { id: string; name: string | null; email: string | null };
  createdAt: string;
};

/** TaskAttachment model tied to the Prisma Attachment model */
export type TaskAttachment = {
  id: string;
  entityType: "TASK";
  entityId: string;
  fileUrl: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  uploadedById: string;
  createdAt: Date;
};

/** Get attachments for a task */
export async function getTaskAttachments(taskId: string): Promise<AttachmentDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  // Verify task access via project membership
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { projectId: true },
  });

  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  const attachments = await prisma.attachment.findMany({
    where: { entityType: "TASK", entityId: taskId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      entityType: true,
      entityId: true,
      fileUrl: true,
      publicId: true,
      fileName: true,
      fileSize: true,
      fileType: true,
      uploadedById: true,
    },
  });

  return attachments.map((a) => ({
    id: a.id,
    storageKey: a.fileUrl,
    fileName: a.fileName,
    fileSize: a.fileSize,
    mimeType: a.fileType,
    fileUrl: a.fileUrl,
    uploadedBy: { id: a.uploadedById, name: null, email: null },
    createdAt: a.createdAt.toISOString(),
  }));
}

/** Upload a task attachment */
export async function uploadTaskAttachment(
  taskId: string,
  formData: FormData
): Promise<{ success: true; attachment: AttachmentDTO } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  // Verify task access
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { projectId: true, title: true },
  });

  if (!task) {
    throw new AppError("TASK_NOT_FOUND", "Task not found", 404);
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  // Parse the file from formData
  const raw = Object.fromEntries(formData);
  const file = raw.file as File | undefined;

  if (!file) {
    return { success: false, error: "No file provided" };
  }

  // Read file as ArrayBuffer, then convert to Buffer
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // Validate the file
  const validation = validateUploadFile(buffer, file.type, file.name);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  // Upload to storage provider
  const provider = getStorageProvider();
  let storageKey: string;
  let fileUrl: string;

  try {
    const uploadResult = await provider.upload({
      buffer,
      mimeType: file.type,
      fileName: file.name,
    });

    storageKey = uploadResult.storageKey;
    fileUrl = await provider.getUrl({ storageKey });
  } catch (err: any) {
    return { success: false, error: err.message || "Upload failed" };
  }

  // Create attachment record in Prisma
  const attachment = await prisma.attachment.create({
    data: {
      entityType: "TASK" as const,
      entityId: taskId,
      fileUrl: storageKey, // Store the provider-agnostic key (public_id)
      publicId: storageKey, // Alias for convenience
      fileName: file.name,
      fileSize: buffer.length,
      fileType: file.type,
      uploadedById: actor.id,
    },
  });

  // Record audit log
  await recordAudit(
    {
      actorId: actor.id,
      action: "TASK_ATTACHMENT_ADDED",
      entityType: "TASK",
      entityId: taskId,
      details: { fileName: file.name, fileSize: buffer.length },
    },
    actor
  );

  // Return the DTO
  const dto: AttachmentDTO = {
    id: attachment.id,
    storageKey: attachment.fileUrl,
    fileName: attachment.fileName,
    fileSize: attachment.fileSize,
    mimeType: attachment.fileType,
    fileUrl: attachment.fileUrl,
    uploadedBy: { id: attachment.uploadedById, name: null, email: actor.email },
    createdAt: attachment.createdAt.toISOString(),
  };

  return { success: true, attachment: dto };
}

/** Delete a task attachment */
export async function deleteTaskAttachment(
  attachmentId: string
): Promise<{ success: true; attachmentId: string } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  // Find the attachment and verify task access
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    select: { entityType: true, entityId: true, fileUrl: true, fileName: true },
  });

  if (!attachment || attachment.entityType !== "TASK") {
    return { success: false, error: "Attachment not found" };
  }

  const task = await prisma.task.findUnique({
    where: { id: attachment.entityId },
    select: { projectId: true },
  });

  if (!task) {
    return { success: false, error: "Task not found" };
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  // Delete from storage provider
  const provider = getStorageProvider();
  try {
    await provider.delete({ storageKey: attachment.fileUrl });

    // Delete from Prisma
    await prisma.attachment.delete({
      where: { id: attachmentId },
    });

    return { success: true, attachmentId };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to delete attachment" };
  }
}

/** Get a signed download URL for an attachment */
export async function getAttachmentDownloadUrl(
  attachmentId: string
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    select: { entityType: true, entityId: true, fileUrl: true, fileName: true },
  });

  if (!attachment || attachment.entityType !== "TASK") {
    return { success: false, error: "Attachment not found" };
  }

  const task = await prisma.task.findUnique({
    where: { id: attachment.entityId },
    select: { projectId: true },
  });

  if (!task) {
    return { success: false, error: "Task not found" };
  }

  await requireProjectAccess(actor.id, actor.role, task.projectId);

  const provider = getStorageProvider();
  try {
    const url = await provider.getUrl({ storageKey: attachment.fileUrl });
    return { success: true, url };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to generate download URL" };
  }
}

/** Validate an uploaded file and return result */
export async function validateUploadedFile(
  file: File
): Promise<{ valid: true; extension: string } | { valid: false; error: string }> {
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  return validateUploadFile(buffer, file.type, file.name);
}

export type { UploadedFile } from "@/components/ui/file-uploader";