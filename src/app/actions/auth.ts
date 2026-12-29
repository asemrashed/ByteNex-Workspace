"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";
import { AppError } from "@/lib/auth-utils";
import { hasPermission } from "@/lib/rbac";
import { Role } from "@prisma/client";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { env } from "@/config/env";
import { recordAuditSafe } from "@/lib/audit";

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  role: z.nativeEnum(Role).default("MEMBER"),
});

export async function inviteUser(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("UNAUTHORIZED", "You must be signed in", 401);
  }

  const inviter = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!inviter || !inviter.isActive) {
    throw new AppError("UNAUTHORIZED", "User not found or inactive", 401);
  }

  if (!hasPermission(inviter.role, "user:invite")) {
    throw new AppError("FORBIDDEN", "You are not allowed to invite users", 403);
  }

  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", parsed.error.errors[0]?.message || "Invalid email or role", 400);
  }

  const { email, role } = parsed.data;

  // Prevent privilege escalation: only SUPER_ADMIN can invite another SUPER_ADMIN
  if (role === "SUPER_ADMIN" && inviter.role !== "SUPER_ADMIN") {
    throw new AppError("FORBIDDEN", "Only a Super Admin can invite another Super Admin", 403);
  }

  const rateLimit = await checkRateLimit(
    `invite:${inviter.email.toLowerCase()}`,
    15,
    60 * 60 * 1000
  );
  if (!rateLimit.success) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many invitations. Try again later.",
      429
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(
      "CONFLICT",
      "A user with this email already exists",
      409
    );
  }

  const existingInvite = await prisma.invitation.findUnique({ where: { email } });
  if (existingInvite) {
    throw new AppError(
      "CONFLICT",
      "An invitation has already been sent to this email",
      409
    );
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invitation = await prisma.invitation.create({
    data: { email, role, token, expiresAt, invitedById: inviter.id },
  });

  const inviteUrl = `${env.NEXT_PUBLIC_APP_URL}/accept-invitation?token=${token}`;
  const emailResult = await sendEmail({
    to: email,
    subject: "You have been invited to ByteNex Workspace",
    text: `Hello,\n\nYou have been invited to join ByteNex Workspace as a ${role}.\n\nPlease accept your invitation by clicking the link below:\n${inviteUrl}\n\nThis link expires in 7 days.\n\nBest regards,\nByteNex Team`,
    html: `<p>Hello,</p><p>You have been invited to join <strong>ByteNex Workspace</strong> as a <strong>${role}</strong>.</p><p>Please accept your invitation by clicking the link below:</p><p><a href="${inviteUrl}">Accept Invitation</a></p><p>This link expires in 7 days.</p><p>Best regards,<br/>ByteNex Team</p>`,
  });

  await recordAuditSafe(
    {
      actorId: inviter.id,
      action: emailResult.success ? "INVITATION_SENT" : "INVITATION_EMAIL_FAILED",
      entityType: "INVITATION",
      entityId: invitation.id,
      details: { email, role, emailSent: emailResult.success },
    },
    inviter
  );

  if (!emailResult.success) {
    console.error(`[auth] Failed to send invitation email to ${email}:`, emailResult.error);
    throw new AppError(
      "EMAIL_FAILED",
      "Invitation created, but email delivery failed. Check SMTP settings and retry.",
      500
    );
  }

  return { success: true, email };
}
