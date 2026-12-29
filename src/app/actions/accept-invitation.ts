"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/auth-utils";
import { checkRateLimit } from "@/lib/rate-limit";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),
});

export async function acceptInvitation(formData: FormData) {
  const token = formData.get("token");
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new AppError("INVALID_TOKEN", "Invalid invitation token", 400);
  }
  const cleanToken = token.trim();

  const rl = await checkRateLimit(`accept-invite:${cleanToken.slice(0, 16)}`, 10, 15 * 60 * 1000);
  if (!rl.success) {
    throw new AppError("RATE_LIMITED", "Too many attempts. Try again later.", 429);
  }

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", parsed.error.errors[0]?.message || "Please fix the highlighted fields", 400);
  }

  const invitation = await prisma.invitation.findUnique({ where: { token: cleanToken } });
  if (!invitation) {
    throw new AppError("INVALID_TOKEN", "This invitation is invalid", 400);
  }
  if (invitation.expiresAt < new Date()) {
    throw new AppError("EXPIRED_TOKEN", "This invitation has expired", 400);
  }

  const { name, email, password } = parsed.data;
  if (email !== invitation.email.toLowerCase()) {
    throw new AppError("VALIDATION_ERROR", "Email does not match the invitation", 400);
  }

  const existing = await prisma.user.findUnique({ where: { email: invitation.email.toLowerCase() } });
  if (existing) {
    throw new AppError("CONFLICT", "This email is already registered", 409);
  }

  const { hash } = await import("bcryptjs");
  const passwordHash = await hash(password, 12);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: invitation.email.toLowerCase(),
        name,
        passwordHash,
        role: invitation.role,
        isActive: true,
        emailVerified: new Date(),
      },
    });
    await tx.invitation.delete({ where: { token: cleanToken } });
    return user;
  });

  return { success: true, userId: createdUser.id };
}
