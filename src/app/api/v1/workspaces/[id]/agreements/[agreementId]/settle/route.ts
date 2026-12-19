import { z } from "zod";
import { SettlementDirection } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { executeSettlement } from "@/lib/agreements";

const settleSchema = z.object({
  direction: z.nativeEnum(SettlementDirection),
  netPaidAmount: z.union([z.string(), z.number()]),
  notes: z.string().trim().max(300).nullable().optional(),
  walletSplits: z
    .array(
      z.object({
        walletId: z.string().trim().min(1),
        amount: z.union([z.string(), z.number()]),
        lineNote: z.string().trim().max(160).nullable().optional(),
      })
    )
    .default([]),
});

export async function POST(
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

    const rawBody: unknown = await req.json();
    const input = settleSchema.parse(rawBody);

    const settlement = await executeSettlement(access, agreementId, {
      direction: input.direction,
      netPaidAmount: toDecimal(input.netPaidAmount),
      notes: input.notes ?? null,
      walletSplits: input.walletSplits.map((s) => ({
        walletId: s.walletId,
        amount: toDecimal(s.amount),
        lineNote: s.lineNote ?? null,
      })),
    });

    return apiSuccess(settlement, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
