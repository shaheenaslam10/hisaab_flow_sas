import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { viewerScopeFromAccess } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { previewSettlement } from "@/lib/agreements";

export async function GET(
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

    const preview = await previewSettlement(
      workspaceId,
      agreementId,
      viewerScopeFromAccess(access)
    );

    return apiSuccess(preview);
  } catch (error) {
    return handleApiError(error);
  }
}
