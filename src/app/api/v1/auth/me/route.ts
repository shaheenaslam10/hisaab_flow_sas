import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getUserWorkspaces } from "@/lib/workspace-queries";

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth(req);
    const workspaces = await getUserWorkspaces(user.id);

    return apiSuccess({
      user,
      workspaces,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
