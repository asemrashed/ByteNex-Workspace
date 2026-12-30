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
import { getRoleLabel, isCompanyAdminRole } from "@/lib/roles";

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Full name is required (min 2 characters)").max(100),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  role: z.nativeEnum(Role).default("MEMBER"),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  role: z.nativeEnum(Role),
  isActive: z.preprocess((v) => v === "true" || v === true, z.boolean()),
});

export type ActionResult<T = object> =
  | ({ success: true } & T)
  | { success: false; error: string; inviteUrl?: string };

async function getActingAdmin() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || !user.isActive) return null;
  return user;
}

export async function inviteUser(
  formData: FormData
): Promise<ActionResult<{ email: string }>> {
  const inviter = await getActingAdmin();
  if (!inviter) {
    return { success: false, error: "You must be signed in." };
  }

  if (!hasPermission(inviter.role, "user:invite")) {
    return { success: false, error: "You are not allowed to invite users." };
  }

  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid name, email, or role.",
    };
  }

  const { name, email, role } = parsed.data;

  if (role === "SUPER_ADMIN" && inviter.role !== "SUPER_ADMIN") {
    return {
      success: false,
      error: "Only a Super Admin can invite another Super Admin.",
    };
  }

  const rateLimit = await checkRateLimit(
    `invite:${inviter.email.toLowerCase()}`,
    20,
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

  const invitation = await prisma.invitation.upsert({
    where: { email },
    update: { name, role, token, expiresAt, invitedById: inviter.id },
    create: { name, email, role, token, expiresAt, invitedById: inviter.id },
  });

  const inviteUrl = `${env.NEXT_PUBLIC_APP_URL}/accept-invitation?token=${token}`;
  const roleLabel = getRoleLabel(role);

  const emailResult = await sendEmail({
    to: email,
    subject: "You have been invited to ByteNex Workspace",
    text: `Hello ${name},\n\nYou have been invited to join ByteNex Workspace as ${roleLabel}.\n\nPlease accept your invitation by clicking the link below:\n${inviteUrl}\n\nThis link expires in 7 days.\n\nBest regards,\nByteNex Team`,
    html: `<p>Hello ${name},</p><p>You have been invited to join <strong>ByteNex Workspace</strong> as <strong>${roleLabel}</strong>.</p><p>Please accept your invitation by clicking the link below:</p><p><a href="${inviteUrl}">Accept Invitation</a></p><p>This link expires in 7 days.</p><p>Best regards,<br/>ByteNex Team</p>`,
  });

  await recordAuditSafe(
    {
      actorId: inviter.id,
      action: emailResult.success ? "INVITATION_SENT" : "INVITATION_EMAIL_FAILED",
      entityType: "INVITATION",
      entityId: invitation.id,
      details: { name, email, role, emailSent: emailResult.success },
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
      error: `Invitation saved for ${name}, but email failed to send: ${reason}. You can copy the invite link below.`,
      inviteUrl,
    };
  }

  return { success: true, email };
}

export async function deleteInvitation(
  invitationId: string
): Promise<ActionResult> {
  const actor = await getActingAdmin();
  if (!actor || !isCompanyAdminRole(actor.role)) {
    return { success: false, error: "You do not have permission to delete invitations." };
  }

  try {
    const existing = await prisma.invitation.findUnique({
      where: { id: invitationId },
      select: { id: true, email: true },
    });
    if (!existing) {
      return { success: false, error: "Invitation not found." };
    }

    await prisma.invitation.delete({ where: { id: invitationId } });

    await recordAuditSafe(
      {
        actorId: actor.id,
        action: "INVITATION_DELETED",
        entityType: "INVITATION",
        entityId: invitationId,
        details: { email: existing.email },
      },
      actor
    );

    return { success: true };
  } catch (err) {
    console.error("[auth] deleteInvitation failed:", err);
    return { success: false, error: "Failed to delete invitation." };
  }
}

export async function resendInvitation(
  invitationId: string
): Promise<ActionResult<{ email: string }>> {
  const actor = await getActingAdmin();
  if (!actor || !isCompanyAdminRole(actor.role)) {
    return { success: false, error: "You do not have permission to resend invitations." };
  }

  try {
    const existing = await prisma.invitation.findUnique({
      where: { id: invitationId },
    });
    if (!existing) {
      return { success: false, error: "Invitation not found." };
    }

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.invitation.update({
      where: { id: invitationId },
      data: { token, expiresAt },
    });

    const inviteUrl = `${env.NEXT_PUBLIC_APP_URL}/accept-invitation?token=${token}`;
    const roleLabel = getRoleLabel(existing.role);
    const greetingName = existing.name || "there";

    const emailResult = await sendEmail({
      to: existing.email,
      subject: "Reminder: You are invited to ByteNex Workspace",
      text: `Hello ${greetingName},\n\nHere is your invitation link to join ByteNex Workspace as ${roleLabel}:\n${inviteUrl}\n\nThis link expires in 7 days.`,
      html: `<p>Hello ${greetingName},</p><p>Here is your invitation link to join <strong>ByteNex Workspace</strong> as <strong>${roleLabel}</strong>:</p><p><a href="${inviteUrl}">Accept Invitation</a></p><p>This link expires in 7 days.</p>`,
    });

    if (!emailResult.success) {
      const reason =
        emailResult.error instanceof Error
          ? emailResult.error.message
          : "SMTP delivery failed";
      return {
        success: false,
        error: `Email failed to send: ${reason}. Copy the refreshed invite link below.`,
        inviteUrl,
      };
    }

    return { success: true, email: existing.email };
  } catch (err) {
    console.error("[auth] resendInvitation failed:", err);
    return { success: false, error: "Failed to resend invitation." };
  }
}

export async function updateUser(
  userId: string,
  formData: FormData
): Promise<ActionResult> {
  const actor = await getActingAdmin();
  if (!actor || !isCompanyAdminRole(actor.role)) {
    return { success: false, error: "You do not have permission to edit users." };
  }

  const parsed = updateUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid user details.",
    };
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return { success: false, error: "User not found." };
  }

  if (
    (target.role === "SUPER_ADMIN" || parsed.data.role === "SUPER_ADMIN") &&
    actor.role !== "SUPER_ADMIN"
  ) {
    return {
      success: false,
      error: "Only a Super Admin can modify Super Admin accounts.",
    };
  }

  if (userId === actor.id && !parsed.data.isActive) {
    return { success: false, error: "You cannot deactivate your own account." };
  }

  if (
    target.role === "SUPER_ADMIN" &&
    (parsed.data.role !== "SUPER_ADMIN" || !parsed.data.isActive)
  ) {
    const activeSuperAdmins = await prisma.user.count({
      where: { role: "SUPER_ADMIN", isActive: true },
    });
    if (activeSuperAdmins <= 1) {
      return {
        success: false,
        error: "Cannot demote or deactivate the last active Super Admin.",
      };
    }
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        name: parsed.data.name,
        role: parsed.data.role,
        isActive: parsed.data.isActive,
      },
    });

    await recordAuditSafe(
      {
        actorId: actor.id,
        action: "USER_UPDATED",
        entityType: "USER",
        entityId: userId,
        details: {
          name: parsed.data.name,
          role: parsed.data.role,
          isActive: parsed.data.isActive,
        },
      },
      actor
    );

    return { success: true };
  } catch (err) {
    console.error("[auth] updateUser failed:", err);
    return { success: false, error: "Failed to update user." };
  }
}

export async function deleteUser(userId: string): Promise<ActionResult> {
  const actor = await getActingAdmin();
  if (!actor || actor.role !== "SUPER_ADMIN") {
    return { success: false, error: "Only a Super Admin can delete users." };
  }

  if (userId === actor.id) {
    return { success: false, error: "You cannot delete your own account." };
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return { success: false, error: "User not found." };
  }

  if (target.role === "SUPER_ADMIN") {
    const superAdminCount = await prisma.user.count({
      where: { role: "SUPER_ADMIN" },
    });
    if (superAdminCount <= 1) {
      return { success: false, error: "Cannot delete the last Super Admin." };
    }
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
    await recordAuditSafe(
      {
        actorId: actor.id,
        action: "USER_DELETED",
        entityType: "USER",
        entityId: userId,
        details: { email: target.email },
      },
      actor
    );
    return { success: true };
  } catch (err) {
    console.error("[auth] deleteUser failed:", err);
    return {
      success: false,
      error:
        "Cannot permanently delete a user who owns projects, tasks, or tickets. Edit the user and set them to Inactive instead.",
    };
  }
}
