import { SubscriptionPaymentStatus } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import type { SubscriptionPaymentDTO } from "@/lib/billing";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/super-admin";

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);

    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status")?.trim();
    const statusFilter =
      statusParam &&
      Object.values(SubscriptionPaymentStatus).includes(
        statusParam as SubscriptionPaymentStatus
      )
        ? (statusParam as SubscriptionPaymentStatus)
        : undefined;

    const rows = await db.subscriptionPayment.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            owner: { select: { name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    });

    const payments: SubscriptionPaymentDTO[] = rows.map((p) => ({
      id: p.id,
      tenantId: p.tenantId,
      tenantName: p.tenant.name,
      ownerName: p.tenant.owner.name,
      ownerContact: p.tenant.owner.phone ?? p.tenant.owner.email ?? "No contact",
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
    }));

    return apiSuccess(payments, { count: payments.length });
  } catch (error) {
    return handleApiError(error);
  }
}
