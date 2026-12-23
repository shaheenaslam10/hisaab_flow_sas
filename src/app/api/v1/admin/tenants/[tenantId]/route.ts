import { z } from "zod";
import { SubscriptionStatus, TenantPlan } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { writePlatformAudit } from "@/lib/platform-auth";
import { requireSuperAdmin } from "@/lib/super-admin";

const updateTenantSchema = z
  .object({
    plan: z.nativeEnum(TenantPlan).optional(),
    subscriptionStatus: z.nativeEnum(SubscriptionStatus).optional(),
    currentPeriodEnd: z.string().datetime().nullable().optional(),
    isCompFree: z.boolean().optional(),
    compPlan: z.enum(["PRO", "ENTERPRISE"] as const).nullable().optional(),
    compNote: z.string().trim().max(200).nullable().optional(),
    compExpiresAt: z.string().datetime().nullable().optional(),
    aiMonthlyQuota: z.number().int().min(0).max(100_000).optional(),
    resetAiUsage: z.boolean().optional(),
    isSuspended: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.plan !== undefined ||
      d.subscriptionStatus !== undefined ||
      d.currentPeriodEnd !== undefined ||
      d.isCompFree !== undefined ||
      d.compPlan !== undefined ||
      d.compNote !== undefined ||
      d.compExpiresAt !== undefined ||
      d.aiMonthlyQuota !== undefined ||
      d.resetAiUsage === true ||
      d.isSuspended !== undefined,
    { message: "Provide at least one tenant field to update" }
  );

const DEFAULT_QUOTA_BY_PLAN: Record<TenantPlan, number> = {
  FREE: 100,
  PRO: 1000,
  ENTERPRISE: 10000,
};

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
        subscriptionStatus: true,
        isCompFree: true,
        compPlan: true,
        compNote: true,
        compExpiresAt: true,
        isSuspended: true,
        aiMonthlyQuota: true,
        aiCallsUsed: true,
      },
    });

    if (!existing) {
      throw new ApiError(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    const resolvedQuota =
      input.aiMonthlyQuota !== undefined
        ? input.aiMonthlyQuota
        : input.plan !== undefined && input.plan !== existing.plan
          ? DEFAULT_QUOTA_BY_PLAN[input.plan]
          : undefined;

    const nextIsCompFree =
      input.isCompFree !== undefined ? input.isCompFree : existing.isCompFree;
    const nextCompPlan = nextIsCompFree
      ? (input.compPlan ?? existing.compPlan ?? "PRO")
      : null;
    const nextCompNote = nextIsCompFree
      ? input.compNote !== undefined
        ? input.compNote?.trim() || null
        : existing.compNote
      : null;
    const nextCompExpiresAt = nextIsCompFree
      ? input.compExpiresAt !== undefined
        ? input.compExpiresAt
          ? new Date(input.compExpiresAt)
          : null
        : existing.compExpiresAt
      : null;

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          ...(input.plan !== undefined ? { plan: input.plan } : {}),
          ...(input.subscriptionStatus !== undefined
            ? { subscriptionStatus: input.subscriptionStatus }
            : {}),
          ...(input.currentPeriodEnd !== undefined
            ? {
                currentPeriodEnd: input.currentPeriodEnd
                  ? new Date(input.currentPeriodEnd)
                  : null,
              }
            : {}),
          ...(input.isCompFree !== undefined ||
          input.compPlan !== undefined ||
          input.compNote !== undefined ||
          input.compExpiresAt !== undefined
            ? {
                isCompFree: nextIsCompFree,
                compPlan: nextCompPlan,
                compNote: nextCompNote,
                compExpiresAt: nextCompExpiresAt,
              }
            : {}),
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
          subscriptionStatus: true,
          currentPeriodEnd: true,
          isCompFree: true,
          compPlan: true,
          compNote: true,
          compExpiresAt: true,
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
            previousCompFree: existing.isCompFree,
            newCompFree: row.isCompFree,
            compPlan: row.compPlan,
            compNote: row.compNote,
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
      currentPeriodEnd: updated.currentPeriodEnd
        ? updated.currentPeriodEnd.toISOString()
        : null,
      compExpiresAt: updated.compExpiresAt
        ? updated.compExpiresAt.toISOString()
        : null,
      aiQuotaResetAt: updated.aiQuotaResetAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
