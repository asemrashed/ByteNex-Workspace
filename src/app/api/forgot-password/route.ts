import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError, AppErrorResponse } from "@/lib/auth-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { env } from "@/config/env";

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return AppErrorResponse("VALIDATION_ERROR", "A valid email is required", 400);
    }

    const email = parsed.data.email.toLowerCase();
    const rateLimit = await checkRateLimit(`reset:${email}`, 3, 15 * 60 * 1000);
    if (!rateLimit.success) {
      return AppErrorResponse("RATE_LIMITED", "Too many attempts. Try again later.", 429);
    }

    // Always return the same response whether or not the email exists,
    // to avoid leaking account existence.
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.isActive) {
      const token = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 1 * 60 * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: { email, token, expiresAt },
      });

      const resetUrl = `${env.NEXT_PUBLIC_APP_URL}/reset-password?token=${token}`;
      const emailResult = await sendEmail({
        to: email,
        subject: "Reset your ByteNex Workspace password",
        text: `Hello,\n\nYou requested a password reset for your ByteNex Workspace account.\n\nPlease click the link below to set a new password:\n${resetUrl}\n\nThis link expires in 1 hour.\n\nIf you did not request this, you can safely ignore this email.\n\nBest regards,\nByteNex Team`,
        html: `<p>Hello,</p><p>You requested a password reset for your ByteNex Workspace account.</p><p>Please click the link below to set a new password:</p><p><a href="${resetUrl}">Reset Password</a></p><p>This link expires in 1 hour.</p><p>If you did not request this, you can safely ignore this email.</p><p>Best regards,<br/>ByteNex Team</p>`,
      });

      if (!emailResult.success) {
        console.error(`[password-reset] Failed to send reset email to ${email}:`, emailResult.error);
        // Email delivery is required for password resets; do not claim success.
        return AppErrorResponse("EMAIL_FAILED", "Password reset token created but email delivery failed. Please try again.", 500);
      }

      // Email sending is wired in via lib/email in a later phase.
      console.info(`[password-reset] Token issued and email sent for ${email}`);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AppError) {
      return AppErrorResponse(error.code, error.message, error.status);
    }
    console.error("[forgot-password] Unexpected error:", error);
    return AppErrorResponse("INTERNAL_ERROR", "Something went wrong", 500);
  }
}
