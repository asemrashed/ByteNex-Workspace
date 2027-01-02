import "server-only";

import { prisma } from "@/lib/db";

export type AuditActor =
  | string
  | { id: string; role?: string | null };

export type AuditDetails = Record<string, string | number | boolean | null | Record<string, any> | any[]>;

export type AuditEntry = {
  actorId: string;
  action: string;
  entityType: "PROJECT" | "TASK" | "TICKET" | "NOTE" | "USER" | "INVITATION" | "INVESTMENT" | "EXPENSE";
  entityId: string;
  details?: AuditDetails;
};

/**
 * Append-only activity record for important business actions.
 * Stored in the same logical write path as the change it describes.
 * Never store secrets, tokens or password hashes in details.
 */
export async function recordAudit(entry: AuditEntry, actorId?: AuditActor) {
  const resolvedActor = typeof actorId === "string" ? actorId : actorId?.id;
  if (!resolvedActor) {
    throw new Error("recordAudit: actorId is required");
  }

  const details = entry.details
    ? JSON.stringify(entry.details).slice(0, 2000)
    : undefined;

  return prisma.activityLog.create({
    data: {
      actorId: resolvedActor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details,
    },
  });
}

/** Best-effort audit for failures that must not block the response. */
export async function recordAuditSafe(
  entry: AuditEntry,
  actorId?: AuditActor
): Promise<void> {
  try {
    await recordAudit(entry, actorId);
  } catch (error) {
    // Audit failure must never crash a non-critical write path.
    console.error("[audit] Failed to record activity", entry.action, error);
  }
}