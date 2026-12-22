import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getTenantPlanUsage } from "@/lib/plan-limits";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const usage = await getTenantPlanUsage(access.workspace.tenantId);
    return apiSuccess(usage);
  } catch (error) {
    return handleApiError(error);
  }
}
