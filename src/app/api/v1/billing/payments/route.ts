import { z } from "zod";
import {
  BillingCycle,
  PaymentMethod,
  Prisma,
  TenantPlan,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import {
  getPlanConfigsMap,
  savePrivatePaymentProof,
} from "@/lib/billing";
import { db } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

const submitPaymentSchema = z.object({
  tenantId: z.string().trim().min(1).optional(),
  requestedPlan: z.enum(["PRO", "ENTERPRISE"] as const),
  billingCycle: z.nativeEnum(BillingCycle),
  paymentMethod: z.enum([
    "JAZZCASH",
    "EASYPAISA",
    "BANK_TRANSFER",
    "CASH",
  ] as const),
  transactionRef: z
    .string()
    .trim()
    .min(3, "Enter the Transaction ID / TID (at least 3 characters)")
    .max(100),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth(req);

    const limit = checkRateLimit({
      key: `billing-pay:${getClientIp(req)}:${user.id}`,
      maxAttempts: 6,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitExceededResponse(limit.retryAfterSeconds);
    }

    const contentType = req.headers.get("content-type") ?? "";
    let rawInput: Record<string, unknown> = {};
    let proofFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      rawInput = {
        tenantId:
          typeof fd.get("tenantId") === "string"
            ? String(fd.get("tenantId")).trim() || undefined
            : undefined,
        requestedPlan: fd.get("requestedPlan"),
        billingCycle: fd.get("billingCycle"),
        paymentMethod: fd.get("paymentMethod"),
        transactionRef: fd.get("transactionRef"),
      };
      const fileEntry = fd.get("proof");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        proofFile = fileEntry;
      }
    } else {
      rawInput = (await req.json()) as Record<string, unknown>;
    }

    const input = submitPaymentSchema.parse(rawInput);

    // Enforce PRIMARY_OWNER / Tenant owner strictly
    const ownedTenants = await db.tenant.findMany({
      where: {
        deletedAt: null,
        OR: [
          { ownerUserId: user.id },
          {
            workspaces: {
              some: {
                isActive: true,
                deletedAt: null,
                members: {
                  some: {
                    userId: user.id,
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
      select: { id: true, name: true, isSuspended: true },
      orderBy: { createdAt: "asc" },
    });

    if (ownedTenants.length === 0) {
      throw new ApiError(
        403,
        "PRIMARY_OWNER_ONLY",
        "Only an account Primary Owner can submit subscription payments"
      );
    }

    const tenant = input.tenantId
      ? ownedTenants.find((t) => t.id === input.tenantId)
      : ownedTenants[0];

    if (!tenant) {
      throw new ApiError(
        403,
        "PRIMARY_OWNER_ONLY",
        "You are not the Primary Owner of this organization"
      );
    }

    if (tenant.isSuspended) {
      throw new ApiError(
        403,
        "TENANT_SUSPENDED",
        "This organization is suspended. Contact support."
      );
    }

    // Prevent duplicate pending payment OR duplicate transaction reference
    const [existingPending, existingRef] = await Promise.all([
      db.subscriptionPayment.findFirst({
        where: { tenantId: tenant.id, status: "PENDING" },
        select: { id: true },
      }),
      db.subscriptionPayment.findFirst({
        where: {
          transactionRef: input.transactionRef,
          status: { in: ["PENDING", "APPROVED"] },
        },
        select: { id: true },
      }),
    ]);

    if (existingPending) {
      throw new ApiError(
        409,
        "PENDING_PAYMENT_EXISTS",
        "You already have a pending payment proof under review. Wait for confirmation before submitting another."
      );
    }

    if (existingRef) {
      throw new ApiError(
        409,
        "DUPLICATE_TRANSACTION_REF",
        "This Transaction ID / TID has already been submitted."
      );
    }

    const plans = await getPlanConfigsMap();
    const targetPlan = plans[input.requestedPlan as TenantPlan];
    if (!targetPlan || !targetPlan.isActive) {
      throw new ApiError(400, "PLAN_UNAVAILABLE", "Selected plan is not currently active");
    }

    const expectedAmount = new Prisma.Decimal(
      input.billingCycle === "YEARLY"
        ? targetPlan.yearlyPricePkr
        : targetPlan.monthlyPricePkr
    );

    const proofImagePath = proofFile
      ? await savePrivatePaymentProof(tenant.id, proofFile)
      : null;

    const created = await db.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.create({
        data: {
          tenantId: tenant.id,
          requestedPlan: input.requestedPlan as TenantPlan,
          billingCycle: input.billingCycle,
          amountPkr: expectedAmount,
          paymentMethod: input.paymentMethod as PaymentMethod,
          transactionRef: input.transactionRef,
          proofImagePath,
          status: "PENDING",
          submittedByUserId: user.id,
        },
      });

      await writeAuditLog(
        {
          tenantId: tenant.id,
          workspaceId: null,
          actorUserId: user.id,
          action: "SUBSCRIPTION_PAYMENT_SUBMITTED",
          entityType: "SubscriptionPayment",
          entityId: payment.id,
          metadata: {
            requestedPlan: payment.requestedPlan,
            billingCycle: payment.billingCycle,
            amountPkr: payment.amountPkr.toFixed(2),
            paymentMethod: payment.paymentMethod,
            transactionRef: payment.transactionRef,
          },
        },
        tx
      );

      return payment;
    });

    return apiSuccess(
      {
        id: created.id,
        tenantId: created.tenantId,
        requestedPlan: created.requestedPlan,
        billingCycle: created.billingCycle,
        amountPkr: created.amountPkr.toFixed(2),
        paymentMethod: created.paymentMethod,
        transactionRef: created.transactionRef,
        proofUrl: created.proofImagePath
          ? `/api/v1/billing/proofs/${created.id}`
          : null,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
