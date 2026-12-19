import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { executeCrossWorkspaceTransfer } from "@/lib/cross-workspace";
import { toDecimal } from "@/lib/ledger";

const crossWorkspaceTransferSchema = z.object({
  fromWorkspaceId: z.string().trim().min(1),
  fromWalletId: z.string().trim().min(1),
  toWorkspaceId: z.string().trim().min(1),
  toWalletId: z.string().trim().min(1),
  amount: z.union([z.string(), z.number()]),
  title: z.string().trim().max(110).optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth(req);
    const rawBody: unknown = await req.json();
    const input = crossWorkspaceTransferSchema.parse(rawBody);

    const result = await executeCrossWorkspaceTransfer(user.id, {
      fromWorkspaceId: input.fromWorkspaceId,
      fromWalletId: input.fromWalletId,
      toWorkspaceId: input.toWorkspaceId,
      toWalletId: input.toWalletId,
      amount: toDecimal(input.amount),
      title: input.title,
      notes: input.notes ?? null,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
    });

    return apiSuccess(result, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
