import { z } from "zod";
import { WorkspaceRole } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import {
  hashPassword,
  normalizeIdentifier,
  normalizePhone,
  requireAuth,
} from "@/lib/auth";
import { db } from "@/lib/db";
import { assertTenantMemberLimit } from "@/lib/plan-limits";
import { canManageTargetRole, requireWorkspaceRole } from "@/lib/rbac";

const addMemberSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
    email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
    phone: z.string().trim().min(7, "Phone number is too short").max(20).optional().or(z.literal("")),
    password: z.string().min(6, "Temporary password must be at least 6 characters").max(128).optional().or(z.literal("")),
    role: z.nativeEnum(WorkspaceRole),
    scopeNote: z.string().trim().max(140).optional().or(z.literal("")),
    canViewProfit: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Provide an email or phone number for this team member",
    path: ["phone"],
  });

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "members:read");

    const members = await db.workspaceMember.findMany({
      where: {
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
            isActive: true,
          },
        },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    });

    const formatted = members.map((m) => ({
      id: m.id,
      workspaceId: m.workspaceId,
      userId: m.userId,
      role: m.role,
      scopeNote: m.scopeNote,
      canViewProfit: m.role === "PRIMARY_OWNER" || m.canViewProfit,
      isActive: m.isActive,
      createdAt: m.createdAt,
      user: m.user,
    }));

    return apiSuccess(formatted, {
      count: formatted.length,
      actorRole: access.effectiveRole,
      canManageMembers:
        access.effectiveRole === "PRIMARY_OWNER" ||
        access.effectiveRole === "CO_OWNER",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user: actor } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(
      actor.id,
      workspaceId,
      "members:manage"
    );

    const rawBody: unknown = await req.json();
    const input = addMemberSchema.parse(rawBody);

    if (!canManageTargetRole(access.effectiveRole, input.role)) {
      throw new ApiError(
        403,
        "ROLE_ESCALATION_DENIED",
        "Only a Primary Owner can assign the Primary Owner role"
      );
    }

    const email = input.email ? normalizeIdentifier(input.email) : null;
    const phone = input.phone ? normalizePhone(input.phone) : null;

    const matchedUsers = await db.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (matchedUsers.length > 1) {
      throw new ApiError(
        409,
        "IDENTIFIER_CONFLICT",
        "That email and phone number belong to two different existing accounts. Enter only one identifier to invite an existing user."
      );
    }

    const existingUser = matchedUsers[0] ?? null;

    await assertTenantMemberLimit(
      access.workspace.tenantId,
      existingUser?.id ?? null
    );

    if (!existingUser) {
      if (!input.name) {
        throw new ApiError(
          400,
          "NAME_REQUIRED",
          "Name is required when creating a new team login"
        );
      }
      if (!input.password) {
        throw new ApiError(
          400,
          "PASSWORD_REQUIRED",
          "Set a starter password (min 6 chars) for the new team login"
        );
      }
    }

    const canViewProfit =
      input.role === "PRIMARY_OWNER"
        ? true
        : input.role === "CO_OWNER" || input.role === "PARTNER"
          ? Boolean(input.canViewProfit)
          : false;

    const passwordHash =
      !existingUser && input.password
        ? await hashPassword(input.password)
        : null;

    const result = await db.$transaction(async (tx) => {
      const targetUser =
        existingUser ??
        (await tx.user.create({
          data: {
            name: input.name!,
            email,
            phone,
            passwordHash: passwordHash!,
          },
        }));

      const existingMembership = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: targetUser.id,
          },
        },
      });

      if (
        existingMembership &&
        existingMembership.isActive &&
        existingMembership.deletedAt === null
      ) {
        throw new ApiError(
          409,
          "ALREADY_MEMBER",
          "This person is already an active member of this workspace"
        );
      }

      const membership = existingMembership
        ? await tx.workspaceMember.update({
            where: { id: existingMembership.id },
            data: {
              role: input.role,
              scopeNote: input.scopeNote || null,
              canViewProfit,
              isActive: true,
              deletedAt: null,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  isActive: true,
                },
              },
            },
          })
        : await tx.workspaceMember.create({
            data: {
              workspaceId,
              userId: targetUser.id,
              role: input.role,
              scopeNote: input.scopeNote || null,
              canViewProfit,
              isActive: true,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  isActive: true,
                },
              },
            },
          });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: actor.id,
          action: "MEMBER_INVITED",
          entityType: "WorkspaceMember",
          entityId: membership.id,
          metadata: {
            targetUserId: targetUser.id,
            targetName: targetUser.name,
            role: membership.role,
            canViewProfit: membership.canViewProfit,
            createdNewUser: !existingUser,
          },
        },
        tx
      );

      return { membership, createdNewUser: !existingUser };
    });

    return apiSuccess(
      {
        id: result.membership.id,
        workspaceId: result.membership.workspaceId,
        userId: result.membership.userId,
        role: result.membership.role,
        scopeNote: result.membership.scopeNote,
        canViewProfit: result.membership.canViewProfit,
        isActive: result.membership.isActive,
        createdAt: result.membership.createdAt,
        user: result.membership.user,
      },
      { createdNewUser: result.createdNewUser },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
