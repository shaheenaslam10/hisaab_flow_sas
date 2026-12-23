import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { rejectSubscriptionPayment } from "@/lib/billing";
import { requireSuperAdmin } from "@/lib/super-admin";

const rejectSchema = z.object({
  reviewNote: z
    .string()
    .trim()
    .min(2, "Provide a short rejection reason")
    .max(300),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const { user: admin } = await requireSuperAdmin(req);
    const { paymentId } = await context.params;

    const rawBody: unknown = await req.json();
    const input = rejectSchema.parse(rawBody);

    const rejected = await rejectSubscriptionPayment({
      paymentId,
      adminId: admin.id,
      reviewNote: input.reviewNote,
    });

    return apiSuccess(rejected);
  } catch (error) {
    return handleApiError(error);
  }
}
