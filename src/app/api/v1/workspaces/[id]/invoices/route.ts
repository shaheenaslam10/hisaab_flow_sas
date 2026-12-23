import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { createSalesInvoice, listSalesInvoices } from "@/lib/invoices";
import { toDecimal, toQuantityDecimal } from "@/lib/ledger";
import { assertTenantFeature } from "@/lib/plan-limits";
import { requireWorkspaceRole } from "@/lib/rbac";

const numericInput = z.union([z.string(), z.number()]);

const createInvoiceSchema = z.object({
  partyId: z.string().trim().min(1).nullable().optional(),
  customerName: z.string().trim().max(120).nullable().optional(),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  discountAmount: numericInput.optional(),
  notes: z.string().trim().max(600).nullable().optional(),
  issuedAt: z.string().datetime().optional(),
  items: z
    .array(
      z.object({
        unitId: z.string().trim().min(1).nullable().optional(),
        description: z.string().trim().min(1).max(200),
        quantity: numericInput,
        unitPrice: numericInput,
      })
    )
    .min(1, "Add at least one line item")
    .max(30, "Maximum 30 items per invoice"),
  walletSplits: z
    .array(
      z.object({
        walletId: z.string().trim().min(1),
        amount: numericInput,
        lineNote: z.string().trim().max(140).nullable().optional(),
      })
    )
    .default([]),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    if (access.isContributorScoped || access.isCustodianScoped) {
      return apiSuccess([], { count: 0 });
    }

    const url = new URL(req.url);
    const limit = Number(url.searchParams.get("limit")) || 30;
    const invoices = await listSalesInvoices(access, limit);
    return apiSuccess(invoices, { count: invoices.length });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");
    await assertTenantFeature(access.workspace.tenantId, "multiItemInvoices");

    const rawBody: unknown = await req.json();
    const input = createInvoiceSchema.parse(rawBody);

    const invoice = await createSalesInvoice(access, {
      partyId: input.partyId ?? null,
      customerName: input.customerName ?? null,
      customerPhone: input.customerPhone ?? null,
      discountAmount:
        input.discountAmount !== undefined
          ? toDecimal(input.discountAmount)
          : toDecimal(0),
      notes: input.notes ?? null,
      issuedAt: input.issuedAt ? new Date(input.issuedAt) : undefined,
      items: input.items.map((item) => ({
        unitId: item.unitId ?? null,
        description: item.description,
        quantity: toQuantityDecimal(item.quantity),
        unitPrice: toDecimal(item.unitPrice),
      })),
      walletSplits: input.walletSplits.map((s) => ({
        walletId: s.walletId,
        amount: toDecimal(s.amount),
        lineNote: s.lineNote ?? null,
      })),
    });

    return apiSuccess(invoice, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
