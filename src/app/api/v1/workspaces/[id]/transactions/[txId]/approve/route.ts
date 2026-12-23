import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  formatDecimal,
  serializeTransaction,
  TRANSACTION_INCLUDE,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, txId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "approvals:review"
    );

    const updated = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`Transaction\` WHERE id = ${txId} FOR UPDATE`;

      const existing = await tx.transaction.findFirst({
        where: {
          id: txId,
          workspaceId,
        },
        select: { id: true, status: true, totalAmount: true, title: true },
      });

      if (!existing) {
        throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
      }

      if (existing.status !== "PENDING") {
        throw new ApiError(
          400,
          "NOT_PENDING",
          "Only pending transactions can be approved"
        );
      }

      const record = await tx.transaction.update({
        where: { id: existing.id },
        data: {
          status: "POSTED",
          approvedByUserId: user.id,
          approvedAt: new Date(),
        },
        include: TRANSACTION_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "TRANSACTION_APPROVED",
          entityType: "Transaction",
          entityId: record.id,
          metadata: {
            title: record.title,
            totalAmount: formatDecimal(record.totalAmount),
          },
        },
        tx
      );

      return record;
    });

    return apiSuccess(serializeTransaction(updated));
  } catch (error) {
    return handleApiError(error);
  }
}
