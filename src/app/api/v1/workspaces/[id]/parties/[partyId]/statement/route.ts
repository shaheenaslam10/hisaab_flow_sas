import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getPartyStatement } from "@/lib/khatta";
import { requireWorkspaceRole } from "@/lib/rbac";
import { parseDateRangeParam } from "@/lib/reports";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; partyId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, partyId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const url = new URL(req.url);
    const from = parseDateRangeParam(url.searchParams.get("from"), false);
    const to = parseDateRangeParam(url.searchParams.get("to"), true);

    const statement = await getPartyStatement(access, partyId, { from, to });
    return apiSuccess(statement);
  } catch (error) {
    return handleApiError(error);
  }
}
