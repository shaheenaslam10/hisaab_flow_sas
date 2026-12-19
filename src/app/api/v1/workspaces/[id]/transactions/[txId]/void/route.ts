import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { voidAndReverseTransaction } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const voidSchema = z
  .object({
    reason: z.string().trim().max(240).optional(),
  })
  .optional();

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
      "transactions:void"
    );

    let reason: string | undefined;
    const rawText = await req.text();
    if (rawText.trim().length > 0) {
      const parsed = voidSchema.parse(JSON.parse(rawText));
      reason = parsed?.reason;
    }

    const result = await voidAndReverseTransaction(access, txId, reason);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
