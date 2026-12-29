"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { AppError } from "@/lib/auth-utils";
import { createNotification, resolveMentions } from "@/lib/notifications";

const commentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(5000),
});

export type TicketCommentDTO = {
  id: string;
  ticketId: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    name: string | null;
    email: string;
  };
};

export async function getTicketComments(ticketId: string): Promise<TicketCommentDTO[]> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const comments = await prisma.ticketComment.findMany({
    where: { ticketId },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return comments.map((c) => ({
    id: c.id,
    ticketId: c.ticketId,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: c.author,
  }));
}

export async function addTicketComment(ticketId: string, formData: FormData): Promise<TicketCommentDTO> {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { title: true, creatorId: true, assigneeId: true },
  });

  if (!ticket) {
    throw new AppError("TICKET_NOT_FOUND", "Ticket not found", 404);
  }

  const raw = Object.fromEntries(formData);
  const parsed = commentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Comment cannot be empty", 400);
  }

  const comment = await prisma.ticketComment.create({
    data: {
      ticketId,
      authorId: actor.id,
      content: parsed.data.content,
    },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
  });

  // Handle mentions
  const mentionRegex = /@([\w\s]+)/g;
  const mentions: string[] = [];
  let match;
  while ((match = mentionRegex.exec(parsed.data.content)) !== null) {
    mentions.push(match[1].trim());
  }

  if (mentions.length > 0) {
    const mentionedUserIds = await resolveMentions(mentions);
    for (const userId of mentionedUserIds) {
      if (userId !== actor.id) {
        await createNotification({
          userId,
          title: "New Mention in Ticket",
          message: `You were mentioned in a ticket: ${ticket.title}`,
          type: "MENTION",
          link: `/tickets/${ticketId}`,
          actorId: actor.id,
          entityType: "TICKET",
          entityId: ticketId,
        });
      }
    }
  }

  // Also notify assignee/creator if they are not the author and not already mentioned
  const participants = new Set<string>();
  if (ticket.assigneeId) participants.add(ticket.assigneeId);
  if (ticket.creatorId) participants.add(ticket.creatorId);

  for (const userId of participants) {
    if (userId !== actor.id) {
      // Best effort notification for comment
      await createNotification({
        userId,
        title: "New Ticket Comment",
        message: `New comment on ticket: ${ticket.title}`,
        type: "TICKET_COMMENT",
        link: `/tickets/${ticketId}`,
        actorId: actor.id,
        entityType: "TICKET",
        entityId: ticketId,
      });
    }
  }

  await recordAudit(
    {
      actorId: actor.id,
      action: "TICKET_COMMENT_ADDED",
      entityType: "TICKET",
      entityId: ticketId,
      details: { ticketTitle: ticket.title },
    },
    actor
  );

  return {
    id: comment.id,
    ticketId: comment.ticketId,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: comment.author,
  };
}
