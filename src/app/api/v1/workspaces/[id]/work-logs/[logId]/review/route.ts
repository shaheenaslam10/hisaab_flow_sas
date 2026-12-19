import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import { reviewWorkLog } from "@/lib/agreements";

const reviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(240).optional(),
  addCostToUnit: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; logId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, logId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "approvals:review"
    );

    const rawBody: unknown = await req.json();
    const input = reviewSchema.parse(rawBody);

    const updated = await reviewWorkLog(access, logId, {
      action: input.action,
      rejectionReason: input.rejectionReason,
      addCostToUnit: input.addCostToUnit,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
