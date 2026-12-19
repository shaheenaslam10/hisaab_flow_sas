import { z } from "zod";
import { UnitCostType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDecimal, toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { addUnitCostInTx } from "@/lib/units";

const addCostSchema = z
  .object({
    costType: z.nativeEnum(UnitCostType),
    label: z.string().trim().min(2, "Add a short label for this cost").max(120),
    amount: z.union([z.string(), z.number()]),
    occurredAt: z.string().datetime().optional(),
    paidByWalletId: z.string().trim().min(1).nullable().optional(),
    partyId: z.string().trim().min(1).nullable().optional(),
    attachmentId: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.paidByWalletId || data.partyId), {
    message: "Select either a wallet that paid or a credit supplier/party",
    path: ["paidByWalletId"],
  });

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, unitId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const unit = await db.unit.findFirst({
      where: { id: unitId, workspaceId, deletedAt: null },
      select: { id: true, code: true, title: true },
    });

    if (!unit) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Unit not found");
    }

    const rawBody: unknown = await req.json();
    const input = addCostSchema.parse(rawBody);
    const amount = toDecimal(input.amount);

    const cost = await db.$transaction(async (tx) => {
      const created = await addUnitCostInTx(tx, access, {
        unitId: unit.id,
        unitCode: unit.code,
        unitTitle: unit.title,
        costType: input.costType,
        label: input.label,
        amount,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
        paidByWalletId: input.paidByWalletId ?? null,
        partyId: input.partyId ?? null,
      });

      if (input.attachmentId) {
        await tx.attachment.updateMany({
          where: { id: input.attachmentId, workspaceId },
          data: { entityType: "UNIT_COST", entityId: created.id },
        });
      }

      return created;
    });

    return apiSuccess(
      {
        id: cost.id,
        unitId: cost.unitId,
        costType: cost.costType,
        label: cost.label,
        amount: formatDecimal(cost.amount),
        occurredAt: cost.occurredAt.toISOString(),
        paidByWalletId: cost.paidByWalletId,
        paidByWalletName: cost.paidByWallet?.name ?? null,
        partyId: cost.partyId,
        partyName: cost.party?.name ?? null,
        transactionId: cost.transactionId,
        createdByName: cost.createdBy.name,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
