import { prisma } from "@/lib/db";

/**
 * Atomic PostgreSQL-backed rate limiter via Prisma.
 * Resets expired windows and increments atomically inside a transaction.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ success: boolean; remaining: number }> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowMs);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.rateLimit.findUnique({ where: { key } });

    if (!existing || existing.expiresAt < now) {
      await tx.rateLimit.upsert({
        where: { key },
        update: { count: 1, expiresAt },
        create: { key, count: 1, expiresAt },
      });
      return { success: true, remaining: Math.max(0, limit - 1) };
    }

    if (existing.count >= limit) {
      return { success: false, remaining: 0 };
    }

    const updated = await tx.rateLimit.update({
      where: { key },
      data: { count: { increment: 1 } },
    });

    if (updated.count > limit) {
      return { success: false, remaining: 0 };
    }

    return { success: true, remaining: Math.max(0, limit - updated.count) };
  });
}
