import { z } from "zod";
import { WorkspaceRole } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTargetRole, requireWorkspaceRole } from "@/lib/rbac";

const updateMemberSchema = z
  .object({
    role: z.nativeEnum(WorkspaceRole).optional(),
    canViewProfit: z.boolean().optional(),
    scopeNote: z.string().trim().max(140).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.role !== undefined ||
      data.canViewProfit !== undefined ||
      data.scopeNote !== undefined ||
      data.isActive !== undefined,
    { message: "Provide at least one field to update" }
  );

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { user: actor } = await requireAuth(req);
    const { id: workspaceId, memberId } = await context.params;
    const access = await requireWorkspaceRole(
      actor.id,
      workspaceId,
      "members:manage"
    );

    const rawBody: unknown = await req.json();
    const input = updateMemberSchema.parse(rawBody);

    const target = await db.workspaceMember.findFirst({
      where: {
        id: memberId,
        workspaceId,
        deletedAt: null,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isSuperAdmin: true,
            isActive: true,
          },
        },
      },
    });

    if (!target) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", "Workspace member not found");
    }

    if (!canManageTargetRole(access.effectiveRole, target.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only a Primary Owner can modify a Primary Owner membership"
      );
    }

    const nextRole = input.role ?? target.role;
    if (input.role && !canManageTargetRole(access.effectiveRole, input.role)) {
      throw new ApiError(
        403,
        "ROLE_ESCALATION_DENIED",
        "Only a Primary Owner can assign the Primary Owner role"
      );
    }

    const nextIsActive = input.isActive ?? target.isActive;
    const removingPrimaryOwner =
      target.role === "PRIMARY_OWNER" &&
      target.isActive &&
      (nextRole !== "PRIMARY_OWNER" || !nextIsActive);

    if (removingPrimaryOwner) {
      const primaryOwnerCount = await db.workspaceMember.count({
        where: {
          workspaceId,
          role: "PRIMARY_OWNER",
          isActive: true,
          deletedAt: null,
        },
      });
      if (primaryOwnerCount <= 1) {
        throw new ApiError(
          400,
          "LAST_PRIMARY_OWNER",
          "A workspace must keep at least one active Primary Owner"
        );
      }
    }

    const nextCanViewProfit =
      nextRole === "PRIMARY_OWNER"
        ? true
        : nextRole === "CO_OWNER" || nextRole === "PARTNER"
          ? input.canViewProfit ?? target.canViewProfit
          : false;

    const updated = await db.$transaction(async (tx) => {
      const member = await tx.workspaceMember.update({
        where: { id: target.id },
        data: {
          role: nextRole,
          canViewProfit: nextCanViewProfit,
          scopeNote:
            input.scopeNote !== undefined ? input.scopeNote : target.scopeNote,
          isActive: nextIsActive,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isSuperAdmin: true,
              isActive: true,
            },
          },
        },
      });

      const action =
        input.isActive === false
          ? "MEMBER_DEACTIVATED"
          : input.role && input.role !== target.role
            ? "MEMBER_ROLE_CHANGED"
            : "MEMBER_UPDATED";

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: actor.id,
          action,
          entityType: "WorkspaceMember",
          entityId: member.id,
          metadata: {
            targetUserId: target.userId,
            previousRole: target.role,
            nextRole: member.role,
            previousCanViewProfit: target.canViewProfit,
            nextCanViewProfit: member.canViewProfit,
            previousIsActive: target.isActive,
            nextIsActive: member.isActive,
          },
        },
        tx
      );

      return member;
    });

    return apiSuccess({
      id: updated.id,
      workspaceId: updated.workspaceId,
      userId: updated.userId,
      role: updated.role,
      scopeNote: updated.scopeNote,
      canViewProfit: updated.canViewProfit,
      isActive: updated.isActive,
      createdAt: updated.createdAt,
      user: updated.user,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
