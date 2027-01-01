"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole, getProjectAccess } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { createNotification } from "@/lib/notifications";
import { sanitizeRichHtml } from "@/lib/sanitize";

const noteSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  content: z.string().trim().min(1, "Content is required"),
  isPrivate: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  projectId: z.string().optional().nullable().transform(v => v === "" ? null : v),
  recipientIds: z.array(z.string()).optional().default([]),
});

const noteUpdateSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  content: z.string().trim().min(1).optional(),
  isPrivate: z.boolean().optional(),
  projectId: z.string().optional().nullable().transform(v => v === "" ? null : v),
  recipientIds: z.array(z.string()).optional(),
});

export type NoteDTO = {
  id: string;
  title: string;
  content: string;
  isPrivate: boolean;
  creatorId: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
  creator?: { name: string | null; email: string };
  project?: { name: string } | null;
  recipients?: { userId: string; user: { name: string | null; email: string } }[];
};

export async function createNote(data: z.infer<typeof noteSchema> | FormData): Promise<NoteDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  let parsedData;
  if (data instanceof FormData) {
    const raw = Object.fromEntries(data);
    const recipientIdsRaw = data.getAll("recipientIds");
    const recipientIds = recipientIdsRaw.length > 0
      ? recipientIdsRaw.map(id => id.toString())
      : (raw.recipientIds ? raw.recipientIds.toString().split(",") : []);

    parsedData = noteSchema.safeParse({
      ...raw,
      recipientIds: recipientIds.filter(id => id !== ""),
    });
  } else {
    parsedData = noteSchema.safeParse(data);
  }

  if (!parsedData.success) {
    throw new AppError("VALIDATION_ERROR", parsedData.error.errors[0].message, 400);
  }

  const { title, content: rawContent, isPrivate, projectId, recipientIds } = parsedData.data;
  const content = sanitizeRichHtml(rawContent);

  // If projectId is provided, check access
  if (projectId) {
    const access = await getProjectAccess(actor.id, actor.role, projectId);
    if (!access) {
      throw new AppError("FORBIDDEN", "You do not have access to this project", 403);
    }
  }

  const note = await prisma.note.create({
    data: {
      title,
      content,
      isPrivate,
      creatorId: actor.id,
      projectId,
      recipients: {
        create: recipientIds.map(userId => ({ userId })),
      },
    },
    include: {
      createdBy: { select: { name: true, email: true } },
      project: { select: { name: true } },
      recipients: {
        include: {
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "NOTE_CREATED",
      entityType: "NOTE",
      entityId: note.id,
      details: { title: note.title, isPrivate: note.isPrivate, projectId: note.projectId },
    },
    actor
  );

  // Notify recipients
  for (const recipientId of recipientIds) {
    if (recipientId !== actor.id) {
      await createNotification({
        userId: recipientId,
        title: "Note Shared with You",
        message: `${actor.email} shared a note with you: ${note.title}`,
        type: "NOTE_SHARED",
        link: `/notes/${note.id}`,
        actorId: actor.id,
        entityType: "NOTE",
        entityId: note.id,
      });
    }
  }

  return {
    id: note.id,
    title: note.title,
    content: note.content,
    isPrivate: note.isPrivate,
    creatorId: note.creatorId,
    projectId: note.projectId,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    creator: note.createdBy,
    project: note.project,
    recipients: note.recipients,
  };
}

export async function updateNote(noteId: string, data: z.infer<typeof noteUpdateSchema> | FormData): Promise<NoteDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const noteBefore = await prisma.note.findUnique({
    where: { id: noteId },
    include: { recipients: true },
  });

  if (!noteBefore) {
    throw new AppError("NOTE_NOT_FOUND", "Note not found", 404);
  }

  const isCreator = noteBefore.creatorId === actor.id;
  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";

  if (!isCreator && !isAdmin) {
    throw new AppError("FORBIDDEN", "You do not have permission to update this note", 403);
  }

  let parsedData;
  if (data instanceof FormData) {
    const raw = Object.fromEntries(data);
    const recipientIdsRaw = data.getAll("recipientIds");
    const recipientIds = recipientIdsRaw.length > 0
      ? recipientIdsRaw.map(id => id.toString())
      : (raw.recipientIds ? raw.recipientIds.toString().split(",") : undefined);

    parsedData = noteUpdateSchema.safeParse({
      ...raw,
      ...(recipientIds !== undefined && { recipientIds: recipientIds.filter(id => id !== "") }),
      isPrivate: raw.isPrivate !== undefined ? raw.isPrivate === "true" : undefined,
    });
  } else {
    parsedData = noteUpdateSchema.safeParse(data);
  }

  if (!parsedData.success) {
    throw new AppError("VALIDATION_ERROR", parsedData.error.errors[0].message, 400);
  }

  const { recipientIds, ...otherData } = parsedData.data;

  const updatePayload: any = { ...otherData };
  if (typeof otherData.content === "string") {
    updatePayload.content = sanitizeRichHtml(otherData.content);
  }
  if (recipientIds) {
    updatePayload.recipients = {
      deleteMany: {},
      create: recipientIds.map(userId => ({ userId })),
    };
  }

  const updated = await prisma.note.update({
    where: { id: noteId },
    data: updatePayload,
    include: {
      createdBy: { select: { name: true, email: true } },
      project: { select: { name: true } },
      recipients: {
        include: {
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "NOTE_UPDATED",
      entityType: "NOTE",
      entityId: noteId,
      details: { changes: Object.keys(parsedData.data) },
    },
    actor
  );

  if (recipientIds) {
    const oldRecipientIds = noteBefore.recipients.map(r => r.userId);
    const newRecipientIds = recipientIds.filter(id => !oldRecipientIds.includes(id) && id !== actor.id);

    for (const recipientId of newRecipientIds) {
      await createNotification({
        userId: recipientId,
        title: "Note Shared with You",
        message: `${actor.email} shared a note with you: ${updated.title}`,
        type: "NOTE_SHARED",
        link: `/notes/${updated.id}`,
        actorId: actor.id,
        entityType: "NOTE",
        entityId: updated.id,
      });
    }
  }

  return {
    id: updated.id,
    title: updated.title,
    content: updated.content,
    isPrivate: updated.isPrivate,
    creatorId: updated.creatorId,
    projectId: updated.projectId,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    creator: updated.createdBy,
    project: updated.project,
    recipients: updated.recipients,
  };
}

export async function deleteNote(noteId: string): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const note = await prisma.note.findUnique({
    where: { id: noteId },
  });

  if (!note) {
    throw new AppError("NOTE_NOT_FOUND", "Note not found", 404);
  }

  const isCreator = note.creatorId === actor.id;
  const isAdmin = actor.role === "SUPER_ADMIN";

  if (!isCreator && !isAdmin) {
    throw new AppError("FORBIDDEN", "You do not have permission to delete this note", 403);
  }

  await prisma.note.delete({
    where: { id: noteId },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "NOTE_DELETED",
      entityType: "NOTE",
      entityId: noteId,
      details: { title: note.title },
    },
    actor
  );
}

export async function getNotes(): Promise<NoteDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";

  const notes = await prisma.note.findMany({
    where: isAdmin ? {} : {
      OR: [
        { creatorId: actor.id },
        { recipients: { some: { userId: actor.id } } },
        { isPrivate: false, projectId: { not: null } }
      ]
    },
    include: {
      createdBy: { select: { name: true, email: true } },
      project: { select: { name: true } },
      recipients: {
        include: {
          user: { select: { name: true, email: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return notes.map(note => ({
    id: note.id,
    title: note.title,
    content: note.content,
    isPrivate: note.isPrivate,
    creatorId: note.creatorId,
    projectId: note.projectId,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    creator: note.createdBy,
    project: note.project,
    recipients: note.recipients,
  }));
}

export async function getNote(noteId: string): Promise<NoteDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const note = await prisma.note.findUnique({
    where: { id: noteId },
    include: {
      createdBy: { select: { name: true, email: true } },
      project: { select: { name: true } },
      recipients: {
        include: {
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  if (!note) {
    throw new AppError("NOTE_NOT_FOUND", "Note not found", 404);
  }

  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
  const isCreator = note.creatorId === actor.id;
  const isRecipient = note.recipients.some(r => r.userId === actor.id);

  let hasProjectPermission = false;
  if (note.projectId && !note.isPrivate) {
    const access = await getProjectAccess(actor.id, actor.role, note.projectId);
    hasProjectPermission = access !== null;
  }

  if (!isAdmin && !isCreator && !isRecipient && !hasProjectPermission) {
    throw new AppError("FORBIDDEN", "You do not have access to this note", 403);
  }

  return {
    id: note.id,
    title: note.title,
    content: note.content,
    isPrivate: note.isPrivate,
    creatorId: note.creatorId,
    projectId: note.projectId,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    creator: note.createdBy,
    project: note.project,
    recipients: note.recipients,
  };
}
