import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { voidSalesInvoice } from "@/lib/invoices";
import { requireWorkspaceRole } from "@/lib/rbac";

const voidInvoiceSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
  })
  .optional();

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, invoiceId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "transactions:void"
    );

    let reason: string | undefined;
    try {
      const text = await req.text();
      if (text.trim()) {
        const parsed = voidInvoiceSchema.parse(JSON.parse(text));
        reason = parsed?.reason;
      }
    } catch {
      // Ignore empty body
    }

    const voided = await voidSalesInvoice(access, invoiceId, reason);
    return apiSuccess(voided, { voided: true });
  } catch (error) {
    return handleApiError(error);
  }
}
