import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";

const updateModulesSchema = z.object({
  units: z.boolean(),
  agreements: z.boolean(),
  schedules: z.boolean(),
  assets: z.boolean(),
});

export async function PATCH(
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

    const rawBody: unknown = await req.json();
    const input = updateModulesSchema.parse(rawBody);

    const updated = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          enabledModules: input,
        },
        select: {
          id: true,
          name: true,
          type: true,
          template: true,
          currency: true,
          enabledModules: true,
        },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "WORKSPACE_MODULES_UPDATED",
          entityType: "Workspace",
          entityId: workspaceId,
          metadata: input,
        },
        tx
      );

      return ws;
    });

    return apiSuccess({
      id: updated.id,
      name: updated.name,
      type: updated.type,
      template: updated.template,
      currency: updated.currency,
      enabledModules: input,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
