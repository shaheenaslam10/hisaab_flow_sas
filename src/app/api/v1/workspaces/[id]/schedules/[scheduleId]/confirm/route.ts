import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { confirmSchedule } from "@/lib/schedules";

const confirmSchema = z
  .object({
    actualAmount: z.union([z.string(), z.number()]).optional(),
    walletId: z.string().trim().min(1).nullable().optional(),
    toWalletId: z.string().trim().min(1).nullable().optional(),
    occurredAt: z.string().datetime().optional(),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .optional();

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, scheduleId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    let parsed: z.infer<typeof confirmSchema> = undefined;
    const rawText = await req.text();
    if (rawText.trim().length > 0) {
      parsed = confirmSchema.parse(JSON.parse(rawText));
    }

    const result = await confirmSchedule(access, scheduleId, {
      actualAmount:
        parsed?.actualAmount !== undefined
          ? toDecimal(parsed.actualAmount)
          : undefined,
      walletId: parsed?.walletId ?? undefined,
      toWalletId: parsed?.toWalletId ?? undefined,
      occurredAt: parsed?.occurredAt ? new Date(parsed.occurredAt) : undefined,
      notes: parsed?.notes ?? undefined,
    });

    return apiSuccess(result, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
