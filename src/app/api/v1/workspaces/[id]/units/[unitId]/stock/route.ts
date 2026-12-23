import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal, toQuantityDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { adjustUnitStock, serializeUnitDetail } from "@/lib/units";

const stockSchema = z.object({
  operation: z.enum(["RESTOCK", "CONSUME"]),
  quantity: z.union([z.string(), z.number()]),
  unitCostAmount: z.union([z.string(), z.number()]).nullable().optional(),
  paidByWalletId: z.string().trim().min(1).nullable().optional(),
  supplierPartyId: z.string().trim().min(1).nullable().optional(),
  targetUnitId: z.string().trim().min(1).nullable().optional(),
  note: z.string().trim().max(200).nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, unitId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const rawBody: unknown = await req.json();
    const input = stockSchema.parse(rawBody);

    const updated = await adjustUnitStock(access, unitId, {
      operation: input.operation,
      quantity: toQuantityDecimal(input.quantity),
      unitCostAmount:
        input.unitCostAmount !== undefined && input.unitCostAmount !== null
          ? toDecimal(input.unitCostAmount)
          : null,
      paidByWalletId: input.paidByWalletId ?? null,
      supplierPartyId: input.supplierPartyId ?? null,
      targetUnitId: input.targetUnitId ?? null,
      note: input.note ?? null,
    });

    const attachments = await db.attachment.findMany({
      where: { workspaceId, entityType: "UNIT", entityId: updated.id },
      orderBy: { createdAt: "desc" },
    });

    return apiSuccess(
      serializeUnitDetail(
        updated,
        attachments.map((a) => ({
          id: a.id,
          workspaceId: a.workspaceId,
          entityType: a.entityType,
          entityId: a.entityId,
          url: a.url,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          caption: a.caption,
          uploadedByUserId: a.uploadedByUserId,
          createdAt: a.createdAt.toISOString(),
        })),
        access.canViewProfit
      )
    );
  } catch (error) {
    return handleApiError(error);
  }
}
