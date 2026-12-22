import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { revokeWorkspaceInvite } from "@/lib/invites";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; inviteId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, inviteId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "members:manage"
    );

    await revokeWorkspaceInvite(access, inviteId);
    return apiSuccess({ revoked: true, inviteId });
  } catch (error) {
    return handleApiError(error);
  }
}
