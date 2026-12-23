import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { hashPassword, requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";

const resetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(6, "Temporary password must be at least 6 characters")
    .max(128),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, memberId } = await context.params;

    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "workspace:override"
    );

    const rawBody: unknown = await req.json();
    const input = resetPasswordSchema.parse(rawBody);

    const targetMember = await db.workspaceMember.findFirst({
      where: { id: memberId, workspaceId, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    if (!targetMember) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", "Workspace member not found");
    }

    // Prevent cross-tenant account takeover: only allow password reset for users belonging solely to this organization
    const [otherTenantMembershipCount, otherOwnedTenantCount] = await Promise.all([
      db.workspaceMember.count({
        where: {
          userId: targetMember.user.id,
          deletedAt: null,
          workspace: {
            deletedAt: null,
            tenantId: { not: access.workspace.tenantId },
          },
        },
      }),
      db.tenant.count({
        where: {
          ownerUserId: targetMember.user.id,
          deletedAt: null,
          id: { not: access.workspace.tenantId },
        },
      }),
    ]);

    if (otherTenantMembershipCount > 0 || otherOwnedTenantCount > 0) {
      throw new ApiError(
        403,
        "MULTI_TENANT_USER_PROTECTED",
        "This member also belongs to another organization and must change their own password from Settings."
      );
    }

    const passwordHash = await hashPassword(input.newPassword);

    const result = await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetMember.user.id },
        data: { passwordHash },
      });

      const revoked = await tx.session.deleteMany({
        where: { userId: targetMember.user.id },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "MEMBER_PASSWORD_RESET",
          entityType: "WorkspaceMember",
          entityId: targetMember.id,
          metadata: {
            targetUserId: targetMember.user.id,
            targetName: targetMember.user.name,
            targetRole: targetMember.role,
            revokedSessions: revoked.count,
          },
        },
        tx
      );

      return { revokedSessions: revoked.count };
    });

    return apiSuccess({
      memberId: targetMember.id,
      userName: targetMember.user.name,
      revokedSessions: result.revokedSessions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
