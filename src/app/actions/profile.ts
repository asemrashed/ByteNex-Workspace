"use server";

import { z } from "zod";
import { compare, hash } from "bcryptjs";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";
import { recordAuditSafe } from "@/lib/audit";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
});

const passwordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
  confirmPassword: z.string(),
});

export type ProfileResult =
  | { success: true; message: string }
  | { success: false; error: string };

export async function updateMyProfile(formData: FormData): Promise<ProfileResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid name.",
    };
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name: parsed.data.name },
    });

    await recordAuditSafe(
      {
        actorId: session.user.id,
        action: "PROFILE_UPDATED",
        entityType: "USER",
        entityId: session.user.id,
        details: { name: parsed.data.name },
      },
      session.user.id
    );

    return { success: true, message: "Profile updated successfully." };
  } catch (err) {
    console.error("[profile] updateMyProfile failed:", err);
    return { success: false, error: "Failed to update profile." };
  }
}

export async function updateMyPassword(formData: FormData): Promise<ProfileResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid password input.",
    };
  }

  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { success: false, error: "New passwords do not match." };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    return { success: false, error: "User not found." };
  }

  if (user.passwordHash) {
    if (!parsed.data.currentPassword) {
      return { success: false, error: "Please enter your current password." };
    }
    const ok = await compare(parsed.data.currentPassword, user.passwordHash);
    if (!ok) {
      return { success: false, error: "Current password is incorrect." };
    }
  }

  try {
    const newHash = await hash(parsed.data.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    await recordAuditSafe(
      {
        actorId: user.id,
        action: "PASSWORD_CHANGED",
        entityType: "USER",
        entityId: user.id,
      },
      user.id
    );

    return { success: true, message: "Password updated successfully." };
  } catch (err) {
    console.error("[profile] updateMyPassword failed:", err);
    return { success: false, error: "Failed to update password." };
  }
}
