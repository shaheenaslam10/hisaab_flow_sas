import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export interface AuditLogInput {
  tenantId: string;
  workspaceId?: string | null;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

export async function writeAuditLog(
  input: AuditLogInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? db;

  await client.auditLog.create({
    data: {
      tenantId: input.tenantId,
      workspaceId: input.workspaceId ?? null,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata ?? {},
    },
  });
}
