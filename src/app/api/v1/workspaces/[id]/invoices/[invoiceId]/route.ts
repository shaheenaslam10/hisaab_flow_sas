import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getSalesInvoiceById } from "@/lib/invoices";
import { requireWorkspaceRole } from "@/lib/rbac";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, invoiceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    if (access.isContributorScoped || access.isCustodianScoped) {
      throw new ApiError(403, "FORBIDDEN", "Your role cannot access sales invoices");
    }

    const invoice = await getSalesInvoiceById(access, invoiceId);
    return apiSuccess(invoice);
  } catch (error) {
    return handleApiError(error);
  }
}
