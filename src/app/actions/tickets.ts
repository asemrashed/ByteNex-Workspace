"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import type { TicketStatus, Priority } from "@prisma/client";
import { createNotification } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";

const ticketSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  description: z.string().trim().max(10000).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  assigneeId: z.string().optional().nullable().transform(v => v === "" ? null : v),
});

const ticketUpdateSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(10000).optional(),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assigneeId: z.string().optional().nullable().transform(v => v === "" ? null : v),
}).refine(data => Object.keys(data).length > 0, { message: "No changes supplied" });

export type TicketDTO = {
  id: string;
  title: string;
  description: string | null;
  status: TicketStatus;
  priority: Priority;
  creatorId: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  creator?: { name: string | null; email: string };
  assignee?: { name: string | null; email: string } | null;
};

export async function createTicket(formData: FormData): Promise<TicketDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const rawData = Object.fromEntries(formData);
  const parsed = ticketSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  const ticket = await prisma.ticket.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description || null,
      priority: parsed.data.priority,
      creatorId: actor.id,
      assigneeId: parsed.data.assigneeId || null,
    },
    include: {
      createdBy: { select: { name: true, email: true } },
      assignee: { select: { name: true, email: true } },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TICKET_CREATED",
      entityType: "TICKET",
      entityId: ticket.id,
      details: { title: ticket.title, assigneeId: ticket.assigneeId },
    },
    actor
  );

  if (ticket.assigneeId && ticket.assigneeId !== actor.id) {
    await createNotification({
      userId: ticket.assigneeId,
      title: "New Ticket Assigned",
      message: `You have been assigned a new ticket: ${ticket.title}`,
      type: "TICKET_ASSIGNED",
      link: `/tickets/${ticket.id}`,
      actorId: actor.id,
      entityType: "TICKET",
      entityId: ticket.id,
    });
    if (ticket.assignee?.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
      const emailRes = await sendEmail({
        to: ticket.assignee.email,
        subject: `New Ticket Assigned: ${ticket.title}`,
        text: `You have been assigned a ticket: "${ticket.title}".\nView it here: ${appUrl}/tickets/${ticket.id}`,
      });
      if (!emailRes.success) {
        console.error("[tickets] Assignment email failed:", emailRes.error);
      }
    }
  }

  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    status: ticket.status,
    priority: ticket.priority,
    creatorId: ticket.creatorId,
    assigneeId: ticket.assigneeId,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    creator: ticket.createdBy,
    assignee: ticket.assignee,
  };
}

export async function updateTicket(ticketId: string, formData: FormData): Promise<TicketDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const ticketBefore = await prisma.ticket.findUnique({
    where: { id: ticketId },
  });

  if (!ticketBefore) {
    throw new AppError("TICKET_NOT_FOUND", "Ticket not found", 404);
  }

  // Permissions: Super Admin, Co-founder, or Creator/Assignee
  const isCompanyAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";
  const canManage = isCompanyAdmin || ticketBefore.creatorId === actor.id || ticketBefore.assigneeId === actor.id;

  if (!canManage) {
    throw new AppError("FORBIDDEN", "You do not have permission to update this ticket", 403);
  }

  const rawData = Object.fromEntries(formData);
  const parsed = ticketUpdateSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Please fix the highlighted fields", 400);
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: parsed.data,
    include: {
      createdBy: { select: { name: true, email: true } },
      assignee: { select: { name: true, email: true } },
    },
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TICKET_UPDATED",
      entityType: "TICKET",
      entityId: ticketId,
      details: { changes: Object.keys(parsed.data) },
    },
    actor
  );

  // Notify new assignee if changed
  if (parsed.data.assigneeId && parsed.data.assigneeId !== ticketBefore.assigneeId && parsed.data.assigneeId !== actor.id) {
    await createNotification({
      userId: parsed.data.assigneeId,
      title: "Ticket Assigned",
      message: `You have been assigned a ticket: ${updated.title}`,
      type: "TICKET_ASSIGNED",
      link: `/tickets/${updated.id}`,
      actorId: actor.id,
      entityType: "TICKET",
      entityId: ticketId,
    });
  }

  return {
    id: updated.id,
    title: updated.title,
    description: updated.description,
    status: updated.status,
    priority: updated.priority,
    creatorId: updated.creatorId,
    assigneeId: updated.assigneeId,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    creator: updated.createdBy,
    assignee: updated.assignee,
  };
}

export async function getTickets(): Promise<TicketDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const tickets = await prisma.ticket.findMany({
    include: {
      createdBy: { select: { name: true, email: true } },
      assignee: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return tickets.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    creatorId: t.creatorId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    creator: t.createdBy,
    assignee: t.assignee,
  }));
}

export async function getTicket(ticketId: string): Promise<TicketDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      createdBy: { select: { name: true, email: true } },
      assignee: { select: { name: true, email: true } },
    },
  });

  if (!ticket) {
    throw new AppError("TICKET_NOT_FOUND", "Ticket not found", 404);
  }

  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    status: ticket.status,
    priority: ticket.priority,
    creatorId: ticket.creatorId,
    assigneeId: ticket.assigneeId,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    creator: ticket.createdBy,
    assignee: ticket.assignee,
  };
}

export async function deleteTicket(ticketId: string): Promise<void> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { id: true, title: true, creatorId: true },
  });
  if (!ticket) {
    throw new AppError("TICKET_NOT_FOUND", "Ticket not found", 404);
  }

  const isCompanyAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";
  if (!isCompanyAdmin && ticket.creatorId !== actor.id) {
    throw new AppError("FORBIDDEN", "You do not have permission to delete this ticket", 403);
  }

  await prisma.$transaction(async (tx) => {
    await tx.attachment.deleteMany({
      where: { entityType: "TICKET", entityId: ticketId },
    });
    await tx.ticket.delete({ where: { id: ticketId } });
  });

  await recordAudit(
    {
      actorId: actor.id,
      action: "TICKET_DELETED",
      entityType: "TICKET",
      entityId: ticketId,
      details: { title: ticket.title },
    },
    actor
  );
}
