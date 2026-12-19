import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  getWorkspaceReportSummary,
  parseDateRangeParam,
} from "@/lib/reports";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const url = new URL(req.url);
    const from = parseDateRangeParam(url.searchParams.get("from"), false);
    const to = parseDateRangeParam(url.searchParams.get("to"), true);

    const summary = await getWorkspaceReportSummary(access, { from, to });
    return apiSuccess(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
