"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";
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

export type InviteUserResult =
  | { success: true; email: string }
  | { success: false; error: string; inviteUrl?: string };

export async function inviteUser(formData: FormData): Promise<InviteUserResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const inviter = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!inviter || !inviter.isActive) {
    return { success: false, error: "User not found or inactive." };
  }

  if (!hasPermission(inviter.role, "user:invite")) {
    return { success: false, error: "You are not allowed to invite users." };
  }

  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid email or role.",
    };
  }

  const { email, role } = parsed.data;

  // Prevent privilege escalation: only SUPER_ADMIN can invite another SUPER_ADMIN
  if (role === "SUPER_ADMIN" && inviter.role !== "SUPER_ADMIN") {
    return {
      success: false,
      error: "Only a Super Admin can invite another Super Admin.",
    };
  }

  const rateLimit = await checkRateLimit(
    `invite:${inviter.email.toLowerCase()}`,
    15,
    60 * 60 * 1000
  );
  if (!rateLimit.success) {
    return {
      success: false,
      error: "Too many invitations sent recently. Please try again later.",
    };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return {
      success: false,
      error: "A user with this email already exists in the workspace.",
    };
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // If already invited, refresh token & expiry so admins can resend cleanly.
  const invitation = await prisma.invitation.upsert({
    where: { email },
    update: { role, token, expiresAt, invitedById: inviter.id },
    create: { email, role, token, expiresAt, invitedById: inviter.id },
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
    const reason =
      emailResult.error instanceof Error
        ? emailResult.error.message
        : "SMTP delivery failed";
    console.error(`[auth] Failed to send invitation email to ${email}:`, emailResult.error);
    return {
      success: false,
      error: `Invitation saved, but email failed to send: ${reason}. You can copy the invite link below or check Vercel SMTP settings.`,
      inviteUrl,
    };
  }

  return { success: true, email };
}
