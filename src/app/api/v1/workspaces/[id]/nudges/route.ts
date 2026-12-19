import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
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

    const result = await getWorkspaceSmartNudges(access);
    return apiSuccess(result.nudges, {
      count: result.nudges.length,
      upcomingSchedulesCount: result.upcomingSchedulesCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
