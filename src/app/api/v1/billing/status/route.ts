import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getBillingSnapshotForTenant } from "@/lib/billing";
import { db } from "@/lib/db";
import { getTenantPlanUsage } from "@/lib/plan-limits";

async function resolveOwnedTenantId(
  userId: string,
  requestedTenantId?: string | null
): Promise<string> {
  // Caller MUST be the Tenant owner or PRIMARY_OWNER of at least one active workspace in the tenant
  const ownedTenants = await db.tenant.findMany({
    where: {
      deletedAt: null,
      OR: [
        { ownerUserId: userId },
        {
          workspaces: {
            some: {
              isActive: true,
              deletedAt: null,
              members: {
                some: {
                  userId,
                  role: "PRIMARY_OWNER",
                  isActive: true,
                  deletedAt: null,
                },
              },
            },
          },
        },
      ],
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  if (ownedTenants.length === 0) {
    throw new ApiError(
      403,
      "PRIMARY_OWNER_ONLY",
      "Only an account Primary Owner can view or manage billing"
    );
  }

  if (requestedTenantId) {
    const match = ownedTenants.find((t) => t.id === requestedTenantId);
    if (!match) {
      throw new ApiError(
        403,
        "PRIMARY_OWNER_ONLY",
        "Only this account's Primary Owner can view or manage billing"
      );
    }
    return match.id;
  }

  return ownedTenants[0].id;
}

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth(req);
    const url = new URL(req.url);
    const requestedTenantId = url.searchParams.get("tenantId")?.trim() || null;

    const tenantId = await resolveOwnedTenantId(user.id, requestedTenantId);
    const [snapshot, usage, payments] = await Promise.all([
      getBillingSnapshotForTenant(tenantId),
      getTenantPlanUsage(tenantId),
      db.subscriptionPayment.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    if (!snapshot || !usage) {
      throw new ApiError(404, "TENANT_NOT_FOUND", "Organization not found");
    }

    return apiSuccess({
      tenantId,
      tenantName: snapshot.tenantName,
      monetizationMode: snapshot.config.monetizationMode,
      trialDays: snapshot.config.trialDays,
      graceDays: snapshot.config.graceDays,
      effective: snapshot.effective,
      usage,
      plans: (["FREE", "PRO", "ENTERPRISE"] as const)
        .map((code) => snapshot.plans[code])
        .filter((p) => p.isActive),
      paymentInstructions: {
        jazzcashTitle: snapshot.config.jazzcashTitle,
        jazzcashNumber: snapshot.config.jazzcashNumber,
        easypaisaTitle: snapshot.config.easypaisaTitle,
        easypaisaNumber: snapshot.config.easypaisaNumber,
        bankName: snapshot.config.bankName,
        bankTitle: snapshot.config.bankTitle,
        bankIban: snapshot.config.bankIban,
        supportWhatsapp: snapshot.config.supportWhatsapp,
      },
      payments: payments.map((p) => ({
        id: p.id,
        requestedPlan: p.requestedPlan,
        billingCycle: p.billingCycle,
        amountPkr: p.amountPkr.toFixed(2),
        paymentMethod: p.paymentMethod,
        transactionRef: p.transactionRef,
        proofUrl: p.proofImagePath ? `/api/v1/billing/proofs/${p.id}` : null,
        status: p.status,
        reviewNote: p.reviewNote,
        reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
        periodStart: p.periodStart ? p.periodStart.toISOString() : null,
        periodEnd: p.periodEnd ? p.periodEnd.toISOString() : null,
        receiptNumber: p.receiptNumber,
        createdAt: p.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
