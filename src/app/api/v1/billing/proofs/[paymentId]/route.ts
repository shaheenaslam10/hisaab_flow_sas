import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { resolvePrivatePaymentProofFile } from "@/lib/billing";
import { db } from "@/lib/db";
import { platformSession } from "@/lib/platform-auth";

/**
 * Private payment proof viewer:
 * - Strictly accessible ONLY to Platform SUPER_ADMIN OR the tenant's PRIMARY_OWNER.
 * - Returns 401 when unauthenticated, 403 to CO_OWNER / CUSTODIAN / CONTRIBUTOR / other tenants.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const { paymentId } = await context.params;
    const adminSess = await platformSession(req.headers);

    let callerUserId: string | null = null;
    if (!adminSess) {
      const auth = await requireAuth(req);
      callerUserId = auth.user.id;
    }

    const payment = await db.subscriptionPayment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        tenantId: true,
        proofImagePath: true,
        tenant: { select: { ownerUserId: true } },
      },
    });

    if (!payment || !payment.proofImagePath) {
      throw new ApiError(404, "PROOF_NOT_FOUND", "Payment proof image not found");
    }

    if (!adminSess && callerUserId) {
      let authorized = payment.tenant.ownerUserId === callerUserId;
      if (!authorized) {
        const primaryMembership = await db.workspaceMember.findFirst({
          where: {
            userId: callerUserId,
            role: "PRIMARY_OWNER",
            isActive: true,
            deletedAt: null,
            workspace: {
              tenantId: payment.tenantId,
              isActive: true,
              deletedAt: null,
            },
          },
          select: { id: true },
        });
        authorized = Boolean(primaryMembership);
      }

      if (!authorized) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Only the account Primary Owner or Platform Admin can view payment proofs"
        );
      }
    }

    const resolved = await resolvePrivatePaymentProofFile(payment.proofImagePath);
    if (!resolved) {
      throw new ApiError(404, "PROOF_NOT_FOUND", "Payment proof image not found");
    }

    const bytes = await fs.readFile(resolved.filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": resolved.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
