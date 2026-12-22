import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { normalizeLocale } from "@/lib/i18n";
import { getWorkspaceSmartNudges } from "@/lib/nudges";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    const locale = normalizeLocale(
      new URL(req.url).searchParams.get("locale") ?? user.preferredLocale
    );

    const result = await getWorkspaceSmartNudges(access, locale);
    return apiSuccess(result.nudges, {
      count: result.nudges.length,
      upcomingSchedulesCount: result.upcomingSchedulesCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
