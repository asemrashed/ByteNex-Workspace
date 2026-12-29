import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/auth-utils";
import { checkRateLimit } from "@/lib/rate-limit";

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(100),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: "Invalid request" },
        { status: 400 }
      );
    }

    const rateLimit = await checkRateLimit(
      `reset-submit:${parsed.data.token.slice(0, 16)}`,
      5,
      15 * 60 * 1000
    );
    if (!rateLimit.success) {
      return NextResponse.json(
        { code: "RATE_LIMITED", message: "Too many attempts. Try again later." },
        { status: 429 }
      );
    }

    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { token: parsed.data.token },
    });

    if (!resetToken) {
      throw new AppError("INVALID_TOKEN", "This reset link is invalid", 400);
    }
    if (resetToken.expiresAt < new Date()) {
      throw new AppError("EXPIRED_TOKEN", "This reset link has expired", 400);
    }

    const user = await prisma.user.findUnique({
      where: { email: resetToken.email.toLowerCase() },
    });
    if (!user || !user.isActive) {
      throw new AppError("INVALID_TOKEN", "This reset link is invalid", 400);
    }

    const { hash } = await import("bcryptjs");
    const passwordHash = await hash(parsed.data.password, 12);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, emailVerified: user.emailVerified ?? new Date() },
      }),
      prisma.passwordResetToken.deleteMany({ where: { email: resetToken.email } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status }
      );
    }
    console.error("[reset-password] Unexpected error:", error);
    return NextResponse.json(
      { code: "INTERNAL_ERROR", message: "Something went wrong" },
      { status: 500 }
    );
  }
}
