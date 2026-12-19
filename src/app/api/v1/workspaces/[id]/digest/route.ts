import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { buildWorkspaceDailyDigest } from "@/lib/digest";
import { normalizeLocale } from "@/lib/i18n";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "approvals:review"
    );

    if (access.isCustodianScoped || access.isContributorScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Morning digests are available to workspace owners and managers"
      );
    }

    const url = new URL(req.url);
    const requestedLocale = url.searchParams.get("locale");
    const locale = normalizeLocale(requestedLocale ?? user.preferredLocale);

    const digest = await buildWorkspaceDailyDigest({
      workspaceId: access.workspace.id,
      workspaceName: access.workspace.name,
      currency: access.workspace.currency,
      locale,
    });

    return apiSuccess(digest);
  } catch (error) {
    return handleApiError(error);
  }
}
