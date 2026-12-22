import { z } from "zod";
import { TenantPlan } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writePlatformAudit } from "@/lib/platform-auth";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/super-admin";

const updateTenantSchema = z
  .object({
    plan: z.nativeEnum(TenantPlan).optional(),
    aiMonthlyQuota: z.number().int().min(0).max(100_000).optional(),
    resetAiUsage: z.boolean().optional(),
    isSuspended: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.plan !== undefined ||
      d.aiMonthlyQuota !== undefined ||
      d.resetAiUsage === true ||
      d.isSuspended !== undefined,
    { message: "Provide at least one tenant field to update" }
  );

export async function PATCH(
  req: Request,
  context: { params: Promise<{ tenantId: string }> }
) {
  try {
    const { user } = await requireSuperAdmin(req);
    const { tenantId } = await context.params;

    const rawBody: unknown = await req.json();
    const input = updateTenantSchema.parse(rawBody);

    const existing = await db.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: {
        id: true,
        name: true,
        plan: true,
        isSuspended: true,
        aiMonthlyQuota: true,
        aiCallsUsed: true,
      },
    });

    if (!existing) {
      throw new ApiError(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

const DEFAULT_QUOTA_BY_PLAN: Record<TenantPlan, number> = {
  FREE: 100,
  PRO: 1000,
  ENTERPRISE: 10000,
};

    const resolvedQuota =
      input.aiMonthlyQuota !== undefined
        ? input.aiMonthlyQuota
        : input.plan !== undefined && input.plan !== existing.plan
          ? DEFAULT_QUOTA_BY_PLAN[input.plan]
          : undefined;

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          ...(input.plan !== undefined ? { plan: input.plan } : {}),
          ...(resolvedQuota !== undefined
            ? { aiMonthlyQuota: resolvedQuota }
            : {}),
          ...(input.resetAiUsage
            ? { aiCallsUsed: 0, aiQuotaResetAt: new Date() }
            : {}),
          ...(input.isSuspended !== undefined
            ? { isSuspended: input.isSuspended }
            : {}),
        },
        select: {
          id: true,
          name: true,
          plan: true,
          isSuspended: true,
          aiMonthlyQuota: true,
          aiCallsUsed: true,
          aiQuotaResetAt: true,
        },
      });

      await writePlatformAudit(
        {
          adminId: user.id,
          action: "ADMIN_TENANT_UPDATED",
          entityType: "Tenant",
          entityId: existing.id,
          metadata: {
            previousPlan: existing.plan,
            newPlan: row.plan,
            previousSuspended: existing.isSuspended,
            newSuspended: row.isSuspended,
            aiMonthlyQuota: row.aiMonthlyQuota,
            resetAiUsage: Boolean(input.resetAiUsage),
          },
        },
        tx
      );

      return row;
    });

    return apiSuccess({
      ...updated,
      aiQuotaResetAt: updated.aiQuotaResetAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
