import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal, toQuantityDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { sellUnit, serializeUnitDetail } from "@/lib/units";

const sellUnitSchema = z.object({
  salePrice: z.union([z.string(), z.number()]),
  quantitySold: z.union([z.string(), z.number()]).optional(),
  customerPartyId: z.string().trim().min(1).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  walletSplits: z
    .array(
      z.object({
        walletId: z.string().trim().min(1),
        amount: z.union([z.string(), z.number()]),
        lineNote: z.string().trim().max(140).nullable().optional(),
      })
    )
    .default([]),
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
    const input = sellUnitSchema.parse(rawBody);

    const { unit, transactionId } = await sellUnit(access, unitId, {
      salePrice: toDecimal(input.salePrice),
      quantitySold:
        input.quantitySold !== undefined
          ? toQuantityDecimal(input.quantitySold)
          : undefined,
      customerPartyId: input.customerPartyId ?? null,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
      notes: input.notes ?? null,
      walletSplits: input.walletSplits.map((s) => ({
        walletId: s.walletId,
        amount: toDecimal(s.amount),
        lineNote: s.lineNote ?? null,
      })),
    });

    const attachments = await db.attachment.findMany({
      where: { workspaceId, entityType: "UNIT", entityId: unit.id },
      orderBy: { createdAt: "desc" },
    });

    return apiSuccess(
      {
        unit: serializeUnitDetail(
          unit,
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
        ),
        transactionId,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
