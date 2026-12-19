import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import { getAssetDetail } from "@/lib/schedules";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, assetId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    if (access.isContributorScoped || access.isCustodianScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Your role in this workspace does not have access to workspace assets and leases"
      );
    }

    const detail = await getAssetDetail(workspaceId, assetId);
    return apiSuccess(detail, {
      canManageAssets:
        access.isSuperAdmin ||
        (!access.isCustodianScoped && !access.isContributorScoped),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
