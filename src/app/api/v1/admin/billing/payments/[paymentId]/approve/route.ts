import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { approveSubscriptionPayment } from "@/lib/billing";
import { requireSuperAdmin } from "@/lib/super-admin";

const approveSchema = z.object({
  reviewNote: z.string().trim().max(300).nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const { user: admin } = await requireSuperAdmin(req);
    const { paymentId } = await context.params;

    let rawBody: unknown = {};
    try {
      rawBody = await req.json();
    } catch {
      rawBody = {};
    }
    const input = approveSchema.parse(rawBody ?? {});

    const approved = await approveSubscriptionPayment({
      paymentId,
      adminId: admin.id,
      reviewNote: input.reviewNote ?? null,
    });

    return apiSuccess(approved);
  } catch (error) {
    return handleApiError(error);
  }
}
