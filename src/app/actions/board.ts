"use server";

import { prisma } from "@/lib/db";
import { getSessionUserWithRole } from "@/lib/project-access";

export async function getMyBoard(): Promise<{
  success: boolean;
  data: string | null;
}> {
  const actor = await getSessionUserWithRole();
  if (!actor) return { success: false, data: null };

  try {
    const row = await prisma.userBoard.findUnique({
      where: { userId: actor.id },
      select: { data: true },
    });
    return { success: true, data: row?.data ?? null };
  } catch (err) {
    console.error("[board] getMyBoard failed:", err);
    return { success: false, data: null };
  }
}

export async function saveMyBoard(
  data: string
): Promise<{ success: boolean }> {
  const actor = await getSessionUserWithRole();
  if (!actor) return { success: false };

  // Safety cap: 2 MB JSON payload
  if (typeof data !== "string" || data.length > 2 * 1024 * 1024) {
    return { success: false };
  }

  try {
    await prisma.userBoard.upsert({
      where: { userId: actor.id },
      update: { data },
      create: { userId: actor.id, data },
    });
    return { success: true };
  } catch (err) {
    console.error("[board] saveMyBoard failed:", err);
    return { success: false };
  }
}
