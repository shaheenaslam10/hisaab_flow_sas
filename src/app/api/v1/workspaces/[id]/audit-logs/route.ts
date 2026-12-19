import { Prisma } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";
import type { AuditLogItemDTO } from "@/lib/khatta-types";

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
      "workspace:manage"
    );

    if (
      access.memberRole !== "PRIMARY_OWNER" &&
      access.memberRole !== "CO_OWNER"
    ) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Only Primary Owners and Co-Owners can view workspace audit logs"
      );
    }

    const url = new URL(req.url);
    const actionFilter = url.searchParams.get("action")?.trim();
    const limit = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50)
    );

    const where: Prisma.AuditLogWhereInput = {
      workspaceId,
      ...(actionFilter
        ? { action: { contains: actionFilter, mode: "insensitive" } }
        : {}),
    };

    const rows = await db.auditLog.findMany({
      where,
      include: {
        actor: {
          select: { name: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    const items: AuditLogItemDTO[] = rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorName: row.actor.name,
      actorEmail: row.actor.email,
      metadata:
        row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : {},
      createdAt: row.createdAt.toISOString(),
    }));

    return apiSuccess(items, { count: items.length });
  } catch (error) {
    return handleApiError(error);
  }
}
