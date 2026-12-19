import { z } from "zod";
import {
  AgreementRateType,
  SettlementCycle,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal, viewerScopeFromAccess } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { listAgreementSummaries } from "@/lib/agreements";

const updateAgreementSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  scopeLabel: z.string().trim().max(120).nullable().optional(),
  settlementCycle: z.nativeEnum(SettlementCycle).optional(),
  hasKharchaAccount: z.boolean().optional(),
  rateType: z.nativeEnum(AgreementRateType).optional(),
  fixedAmount: z.union([z.string(), z.number()]).nullable().optional(),
  profitSharePct: z.union([z.string(), z.number()]).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; agreementId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, agreementId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "approvals:review"
    );

    const existing = await db.agreement.findFirst({
      where: { id: agreementId, workspaceId, deletedAt: null },
      select: { id: true, title: true, isActive: true },
    });
    if (!existing) {
      throw new ApiError(404, "AGREEMENT_NOT_FOUND", "Agreement not found");
    }

    const rawBody: unknown = await req.json();
    const input = updateAgreementSchema.parse(rawBody);

    await db.$transaction(async (tx) => {
      await tx.agreement.update({
        where: { id: agreementId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.scopeLabel !== undefined
            ? { scopeLabel: input.scopeLabel }
            : {}),
          ...(input.settlementCycle !== undefined
            ? { settlementCycle: input.settlementCycle }
            : {}),
          ...(input.hasKharchaAccount !== undefined
            ? { hasKharchaAccount: input.hasKharchaAccount }
            : {}),
          ...(input.rateType !== undefined ? { rateType: input.rateType } : {}),
          ...(input.fixedAmount !== undefined
            ? {
                fixedAmount:
                  input.fixedAmount === null || input.fixedAmount === ""
                    ? null
                    : toDecimal(input.fixedAmount),
              }
            : {}),
          ...(input.profitSharePct !== undefined
            ? {
                profitSharePct:
                  input.profitSharePct === null || input.profitSharePct === ""
                    ? null
                    : toDecimal(input.profitSharePct),
              }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "AGREEMENT_UPDATED",
          entityType: "Agreement",
          entityId: agreementId,
          metadata: {
            previousActive: existing.isActive,
            nextActive: input.isActive ?? existing.isActive,
          },
        },
        tx
      );
    });

    const summaries = await listAgreementSummaries(
      workspaceId,
      viewerScopeFromAccess(access)
    );
    const updated = summaries.find((a) => a.id === agreementId);
    return apiSuccess(updated ?? { id: agreementId });
  } catch (error) {
    return handleApiError(error);
  }
}
