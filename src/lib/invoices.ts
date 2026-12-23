import { Prisma, type UnitStatus } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatDecimal,
  validateTransactionLines,
  type TransactionLineInput,
} from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import { calculateProportionalBulkCogs } from "@/lib/units";

const ZERO = new Prisma.Decimal(0);

export interface InvoiceItemCalculationInput {
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
}

export interface CalculatedInvoiceTotals {
  lineTotals: Prisma.Decimal[];
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  dueAmount: Prisma.Decimal;
}

/**
 * Pure Decimal math helper for multi-item sales invoices (unit-testable without DB).
 */
export function calculateInvoiceTotals(
  items: InvoiceItemCalculationInput[],
  discountAmount: Prisma.Decimal,
  paidAmount: Prisma.Decimal
): CalculatedInvoiceTotals {
  if (items.length === 0) {
    throw new ApiError(400, "NO_ITEMS", "Add at least one item to the bill");
  }

  const lineTotals: Prisma.Decimal[] = [];
  let subtotal = ZERO;

  for (const item of items) {
    if (item.quantity.lessThanOrEqualTo(ZERO)) {
      throw new ApiError(400, "INVALID_QUANTITY", "Item quantity must be greater than 0");
    }
    if (item.unitPrice.lessThan(ZERO)) {
      throw new ApiError(400, "INVALID_PRICE", "Item unit price cannot be negative");
    }
    const lineTotal = item.quantity.mul(item.unitPrice).toDecimalPlaces(2);
    lineTotals.push(lineTotal);
    subtotal = subtotal.plus(lineTotal);
  }

  if (discountAmount.lessThan(ZERO)) {
    throw new ApiError(400, "INVALID_DISCOUNT", "Discount cannot be negative");
  }
  if (discountAmount.greaterThan(subtotal)) {
    throw new ApiError(
      400,
      "DISCOUNT_EXCEEDS_SUBTOTAL",
      "Discount cannot exceed the bill subtotal"
    );
  }

  const totalAmount = subtotal.minus(discountAmount).toDecimalPlaces(2);

  if (paidAmount.lessThan(ZERO)) {
    throw new ApiError(400, "INVALID_PAYMENT", "Paid amount cannot be negative");
  }
  if (paidAmount.greaterThan(totalAmount)) {
    throw new ApiError(
      400,
      "PAYMENT_EXCEEDS_TOTAL",
      "Paid amount cannot exceed the net bill total"
    );
  }

  const dueAmount = totalAmount.minus(paidAmount).toDecimalPlaces(2);

  return {
    lineTotals,
    subtotal: subtotal.toDecimalPlaces(2),
    discountAmount: discountAmount.toDecimalPlaces(2),
    totalAmount,
    paidAmount: paidAmount.toDecimalPlaces(2),
    dueAmount,
  };
}

export interface SalesInvoiceItemDTO {
  id: string;
  unitId: string | null;
  unitCode: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  unitCost: string | null; // Stripped when !canViewProfit
  lineTotal: string;
}

export interface SalesInvoiceDTO {
  id: string;
  workspaceId: string;
  invoiceNumber: string;
  status: string;
  voidedAt: string | null;
  voidReason: string | null;
  partyId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  subtotal: string;
  discountAmount: string;
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  totalCogs: string | null; // Stripped when !canViewProfit
  estimatedProfit: string | null; // Stripped when !canViewProfit
  notes: string | null;
  transactionId: string | null;
  issuedAt: string;
  createdByName: string;
  items: SalesInvoiceItemDTO[];
}

export const INVOICE_INCLUDE = {
  party: { select: { id: true, name: true, phone: true } },
  createdBy: { select: { id: true, name: true } },
  items: {
    include: {
      unit: { select: { id: true, code: true } },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.SalesInvoiceInclude;

type InvoiceWithDetails = Prisma.SalesInvoiceGetPayload<{
  include: typeof INVOICE_INCLUDE;
}>;

export function serializeSalesInvoice(
  inv: InvoiceWithDetails,
  canViewProfit: boolean
): SalesInvoiceDTO {
  const totalCogs = inv.items.reduce(
    (sum, item) => sum.plus(item.unitCost),
    ZERO
  );
  const estimatedProfit = inv.totalAmount.minus(totalCogs);

  return {
    id: inv.id,
    workspaceId: inv.workspaceId,
    invoiceNumber: inv.invoiceNumber,
    status: inv.status,
    voidedAt: inv.voidedAt ? inv.voidedAt.toISOString() : null,
    voidReason: inv.voidReason ?? null,
    partyId: inv.partyId,
    customerName: inv.customerName ?? inv.party?.name ?? null,
    customerPhone: inv.customerPhone ?? inv.party?.phone ?? null,
    subtotal: formatDecimal(inv.subtotal),
    discountAmount: formatDecimal(inv.discountAmount),
    totalAmount: formatDecimal(inv.totalAmount),
    paidAmount: formatDecimal(inv.paidAmount),
    dueAmount: formatDecimal(inv.dueAmount),
    totalCogs: canViewProfit ? formatDecimal(totalCogs) : null,
    estimatedProfit: canViewProfit ? formatDecimal(estimatedProfit) : null,
    notes: inv.notes,
    transactionId: inv.transactionId,
    issuedAt: inv.issuedAt.toISOString(),
    createdByName: inv.createdBy.name,
    items: inv.items.map((item) => ({
      id: item.id,
      unitId: item.unitId,
      unitCode: item.unit?.code ?? null,
      description: item.description,
      quantity: item.quantity.toFixed(
        item.quantity.isInteger() ? 0 : 2
      ),
      unitPrice: formatDecimal(item.unitPrice),
      unitCost: canViewProfit ? formatDecimal(item.unitCost) : null,
      lineTotal: formatDecimal(item.lineTotal),
    })),
  };
}

async function generateNextInvoiceNumber(
  workspaceId: string,
  tx: Prisma.TransactionClient
): Promise<string> {
  const count = await tx.salesInvoice.count({ where: { workspaceId } });
  const start = count + 1;
  for (let offset = 0; offset < 30; offset += 1) {
    const num = String(start + offset).padStart(4, "0");
    const candidate = `INV-${num}`;
    const exists = await tx.salesInvoice.findUnique({
      where: { workspaceId_invoiceNumber: { workspaceId, invoiceNumber: candidate } },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `INV-${Date.now().toString().slice(-6)}`;
}

export interface CreateSalesInvoiceInput {
  partyId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  discountAmount: Prisma.Decimal;
  notes?: string | null;
  issuedAt?: Date;
  items: Array<{
    unitId?: string | null;
    description: string;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
  }>;
  walletSplits: Array<{
    walletId: string;
    amount: Prisma.Decimal;
    lineNote?: string | null;
  }>;
}

export async function createSalesInvoice(
  access: WorkspaceAccessContext,
  input: CreateSalesInvoiceInput
): Promise<SalesInvoiceDTO> {
  const workspaceId = access.workspace.id;

  if (input.items.length < 1 || input.items.length > 30) {
    throw new ApiError(400, "INVALID_ITEMS", "Invoice must contain between 1 and 30 items");
  }

  for (const split of input.walletSplits) {
    if (split.amount.lessThanOrEqualTo(ZERO)) {
      throw new ApiError(400, "INVALID_PAYMENT", "Each payment split must be greater than 0");
    }
  }

  const paidAmount = input.walletSplits.reduce(
    (sum, s) => sum.plus(s.amount),
    ZERO
  );

  const calc = calculateInvoiceTotals(
    input.items.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
    input.discountAmount,
    paidAmount
  );

  if (calc.totalAmount.lessThanOrEqualTo(ZERO)) {
    throw new ApiError(400, "INVALID_TOTAL", "Invoice net total must be greater than 0");
  }

  if (calc.dueAmount.greaterThan(ZERO) && !input.partyId) {
    throw new ApiError(
      400,
      "CUSTOMER_REQUIRED",
      "Select a Customer Party when there is an unpaid balance due (udhaar)"
    );
  }

  const created = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Workspace\` WHERE id = ${workspaceId} FOR UPDATE`;
    const invoiceNumber = await generateNextInvoiceNumber(workspaceId, tx);

    let resolvedCustomerName = input.customerName?.trim() || null;
    let resolvedCustomerPhone = input.customerPhone?.trim() || null;
    if (input.partyId) {
      const party = await tx.party.findFirst({
        where: { id: input.partyId, workspaceId, deletedAt: null },
        select: { id: true, name: true, phone: true },
      });
      if (!party) {
        throw new ApiError(404, "PARTY_NOT_FOUND", "Selected customer party not found");
      }
      resolvedCustomerName = resolvedCustomerName ?? party.name;
      resolvedCustomerPhone = resolvedCustomerPhone ?? party.phone;
    }

    const preparedItems: Array<{
      unitId: string | null;
      description: string;
      quantity: Prisma.Decimal;
      unitPrice: Prisma.Decimal;
      unitCost: Prisma.Decimal;
      lineTotal: Prisma.Decimal;
    }> = [];

    for (let idx = 0; idx < input.items.length; idx += 1) {
      const item = input.items[idx];
      const lineTotal = calc.lineTotals[idx];
      let allocatedLineCogs = ZERO;

      if (item.unitId) {
        await tx.$queryRaw`SELECT id FROM \`Unit\` WHERE id = ${item.unitId} FOR UPDATE`;
        const unit = await tx.unit.findFirst({
          where: { id: item.unitId, workspaceId, deletedAt: null },
          include: { costs: { select: { amount: true } } },
        });
        if (!unit) {
          throw new ApiError(404, "UNIT_NOT_FOUND", `Unit not found for "${item.description}"`);
        }
        if (unit.status === "SOLD" || unit.status === "ARCHIVED") {
          throw new ApiError(
            400,
            "UNIT_ALREADY_SOLD",
            `Item "${unit.title}" (${unit.code}) is already sold or archived`
          );
        }
        if (item.quantity.greaterThan(unit.quantity)) {
          throw new ApiError(
            400,
            "INSUFFICIENT_STOCK",
            `Only ${formatDecimal(unit.quantity)} ${unit.unitOfMeasure} left in stock for "${unit.title}"`
          );
        }

        const remainingLotCost = unit.costs.reduce(
          (sum, c) => sum.plus(c.amount),
          ZERO
        );
        allocatedLineCogs = calculateProportionalBulkCogs(
          remainingLotCost,
          unit.quantity,
          item.quantity
        );

        const remainingQty = unit.quantity.minus(item.quantity);
        const nextStatus: UnitStatus = remainingQty.lessThanOrEqualTo(ZERO)
          ? "SOLD"
          : unit.status;

        if (
          unit.mode === "STOCK" &&
          remainingQty.greaterThan(ZERO) &&
          allocatedLineCogs.greaterThan(ZERO)
        ) {
          await tx.unitCost.create({
            data: {
              unitId: unit.id,
              workspaceId,
              costType: "OTHER",
              label: `COGS allocated (${invoiceNumber}: ${formatDecimal(item.quantity)} ${unit.unitOfMeasure})`,
              amount: allocatedLineCogs.neg(),
              occurredAt: input.issuedAt ?? new Date(),
              createdByUserId: access.userId,
            },
          });
        }

        await tx.unit.update({
          where: { id: unit.id },
          data: {
            quantity: remainingQty.lessThan(ZERO) ? ZERO : remainingQty,
            status: nextStatus,
            customerPartyId: input.partyId ?? unit.customerPartyId,
            actualSalePrice:
              unit.actualSalePrice !== null
                ? unit.actualSalePrice.plus(lineTotal)
                : lineTotal,
            soldAt:
              nextStatus === "SOLD" ? input.issuedAt ?? new Date() : unit.soldAt,
          },
        });
      }

      preparedItems.push({
        unitId: item.unitId ?? null,
        description: item.description.trim(),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitCost: allocatedLineCogs,
        lineTotal,
      });
    }

    const txLines: TransactionLineInput[] = input.walletSplits.map((s) => ({
      walletId: s.walletId,
      amountDelta: s.amount.toFixed(2),
      lineNote: s.lineNote ?? `Payment for ${invoiceNumber}`,
    }));

    if (calc.dueAmount.greaterThan(ZERO) && input.partyId) {
      txLines.push({
        partyId: input.partyId,
        amountDelta: calc.dueAmount.toFixed(2),
        lineNote: `Balance due on ${invoiceNumber}`,
      });
    }

    const validatedLines = await validateTransactionLines(
      workspaceId,
      txLines,
      access
    );

    const salesCategory = await tx.category.findFirst({
      where: { workspaceId, kind: "INCOME", deletedAt: null },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      select: { id: true },
    });

    const saleTx = await tx.transaction.create({
      data: {
        workspaceId,
        kind: "INCOME",
        status: "POSTED",
        totalAmount: calc.totalAmount,
        occurredAt: input.issuedAt ?? new Date(),
        title: `Invoice ${invoiceNumber}${resolvedCustomerName ? ` — ${resolvedCustomerName}` : ""}`,
        notes: input.notes?.trim() || null,
        categoryId: salesCategory?.id ?? null,
        partyId: input.partyId ?? null,
        createdByUserId: access.userId,
        approvedByUserId: access.userId,
        approvedAt: new Date(),
        lines: {
          create: validatedLines.map((line) => ({
            walletId: line.walletId,
            partyId: line.partyId,
            amountDelta: line.amountDelta,
            lineNote: line.lineNote,
          })),
        },
      },
      select: { id: true },
    });

    const invoice = await tx.salesInvoice.create({
      data: {
        workspaceId,
        invoiceNumber,
        partyId: input.partyId ?? null,
        customerName: resolvedCustomerName,
        customerPhone: resolvedCustomerPhone,
        subtotal: calc.subtotal,
        discountAmount: calc.discountAmount,
        totalAmount: calc.totalAmount,
        paidAmount: calc.paidAmount,
        dueAmount: calc.dueAmount,
        notes: input.notes?.trim() || null,
        transactionId: saleTx.id,
        issuedAt: input.issuedAt ?? new Date(),
        createdById: access.userId,
        items: {
          create: preparedItems.map((i) => ({
            unitId: i.unitId,
            description: i.description,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            unitCost: i.unitCost,
            lineTotal: i.lineTotal,
          })),
        },
      },
      include: INVOICE_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "INVOICE_CREATED",
        entityType: "SalesInvoice",
        entityId: invoice.id,
        metadata: {
          invoiceNumber,
          itemCount: preparedItems.length,
          totalAmount: formatDecimal(calc.totalAmount),
          paidAmount: formatDecimal(calc.paidAmount),
          dueAmount: formatDecimal(calc.dueAmount),
        },
      },
      tx
    );

    return invoice;
  });

  return serializeSalesInvoice(created, access.canViewProfit);
}

export async function listSalesInvoices(
  access: WorkspaceAccessContext,
  limit = 30
): Promise<SalesInvoiceDTO[]> {
  const rows = await db.salesInvoice.findMany({
    where: { workspaceId: access.workspace.id },
    include: INVOICE_INCLUDE,
    orderBy: { issuedAt: "desc" },
    take: Math.min(100, Math.max(1, limit)),
  });
  return rows.map((row) => serializeSalesInvoice(row, access.canViewProfit));
}

export async function getSalesInvoiceById(
  access: WorkspaceAccessContext,
  invoiceId: string
): Promise<SalesInvoiceDTO> {
  const row = await db.salesInvoice.findFirst({
    where: { id: invoiceId, workspaceId: access.workspace.id },
    include: INVOICE_INCLUDE,
  });
  if (!row) {
    throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found");
  }
  return serializeSalesInvoice(row, access.canViewProfit);
}

/**
 * Pure helper computing unit restoration fields when voiding a SalesInvoice line.
 */
export function computeUnitVoidRestoration(params: {
  mode: "STOCK" | "REFURBISH" | "MANUFACTURED" | "PASS_THROUGH" | "RAW_MATERIAL";
  currentStatus: UnitStatus;
  currentQuantity: Prisma.Decimal;
  currentActualSalePrice: Prisma.Decimal | null;
  itemQuantity: Prisma.Decimal;
  itemLineTotal: Prisma.Decimal;
}): {
  nextQuantity: Prisma.Decimal;
  nextStatus: UnitStatus;
  nextActualSalePrice: Prisma.Decimal | null;
  clearSoldAt: boolean;
} {
  const nextQuantity = params.currentQuantity.plus(params.itemQuantity);
  const nextStatus: UnitStatus =
    params.currentStatus === "SOLD"
      ? params.mode === "PASS_THROUGH"
        ? "BOOKED"
        : "READY"
      : params.currentStatus;

  let nextActualSalePrice: Prisma.Decimal | null = params.currentActualSalePrice;
  if (params.currentActualSalePrice !== null) {
    const reduced = params.currentActualSalePrice.minus(params.itemLineTotal);
    nextActualSalePrice = reduced.greaterThan(ZERO)
      ? reduced.toDecimalPlaces(2)
      : null;
  }

  return {
    nextQuantity,
    nextStatus,
    nextActualSalePrice,
    clearSoldAt: params.currentStatus === "SOLD",
  };
}

/**
 * Atomically voids a SalesInvoice:
 * - Blocks double-void with 400 ALREADY_VOIDED
 * - Reverses the linked double-entry SALE transaction (wallets + customer udhaar)
 * - Restores STOCK quantities, proportional lot COGS, and reverts SOLD units
 * - Marks invoice status = VOIDED and writes an immutable AuditLog
 */
export async function voidSalesInvoice(
  access: WorkspaceAccessContext,
  invoiceId: string,
  reason?: string
): Promise<SalesInvoiceDTO> {
  const workspaceId = access.workspace.id;
  const trimmedReason = reason?.trim() || null;

  const updated = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`SalesInvoice\` WHERE id = ${invoiceId} FOR UPDATE`;

    const invoice = await tx.salesInvoice.findFirst({
      where: { id: invoiceId, workspaceId },
      include: {
        ...INVOICE_INCLUDE,
        transaction: {
          include: {
            lines: true,
            reversedBy: { select: { id: true } },
          },
        },
      },
    });

    if (!invoice) {
      throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found");
    }

    if (invoice.status === "VOIDED") {
      throw new ApiError(
        400,
        "ALREADY_VOIDED",
        `Invoice ${invoice.invoiceNumber} has already been voided`
      );
    }

    // 1. Reverse linked SALE transaction if still POSTED
    let reversalTxId: string | null = null;
    if (invoice.transactionId) {
      await tx.$queryRaw`SELECT id FROM \`Transaction\` WHERE id = ${invoice.transactionId} FOR UPDATE`;
      const linkedTx = await tx.transaction.findFirst({
        where: { id: invoice.transactionId, workspaceId },
        include: {
          lines: true,
          reversedBy: { select: { id: true } },
        },
      });

      if (linkedTx && linkedTx.status === "POSTED" && !linkedTx.reversedBy) {
        await tx.transaction.update({
          where: { id: linkedTx.id },
          data: { status: "VOIDED" },
        });

        const reversal = await tx.transaction.create({
          data: {
            workspaceId,
            kind: "ADJUSTMENT",
            status: "POSTED",
            totalAmount: linkedTx.totalAmount,
            occurredAt: new Date(),
            title: `Reversal: ${linkedTx.title}`,
            notes: trimmedReason ?? `Voided invoice ${invoice.invoiceNumber}`,
            categoryId: linkedTx.categoryId,
            partyId: linkedTx.partyId,
            createdByUserId: access.userId,
            approvedByUserId: access.userId,
            approvedAt: new Date(),
            reversesTransactionId: linkedTx.id,
            lines: {
              create: linkedTx.lines.map((line) => ({
                walletId: line.walletId,
                partyId: line.partyId,
                amountDelta: line.amountDelta.neg(),
                lineNote: line.lineNote
                  ? `Void ${invoice.invoiceNumber}: ${line.lineNote}`
                  : `Void reversal for ${invoice.invoiceNumber}`,
              })),
            },
          },
          select: { id: true },
        });
        reversalTxId = reversal.id;
      }
    }

    // 2. Restore stock quantities, proportional lot COGS, and unit statuses
    const restoredUnits: string[] = [];
    const restoredCogsUnitIds = new Set<string>();
    for (const item of invoice.items) {
      if (!item.unitId) continue;

      await tx.$queryRaw`SELECT id FROM \`Unit\` WHERE id = ${item.unitId} FOR UPDATE`;
      const unit = await tx.unit.findFirst({
        where: { id: item.unitId, workspaceId, deletedAt: null },
        include: {
          costs: {
            where: {
              label: { startsWith: `COGS allocated (${invoice.invoiceNumber}:` },
            },
            select: { id: true, amount: true },
          },
        },
      });
      if (!unit) continue;

      const restoration = computeUnitVoidRestoration({
        mode: unit.mode,
        currentStatus: unit.status,
        currentQuantity: unit.quantity,
        currentActualSalePrice: unit.actualSalePrice,
        itemQuantity: item.quantity,
        itemLineTotal: item.lineTotal,
      });

      // Restore proportional lot cost ONLY once per (invoice, unit) for negative COGS allocations
      if (unit.costs.length > 0 && !restoredCogsUnitIds.has(unit.id)) {
        restoredCogsUnitIds.add(unit.id);
        const allocatedCogsAbs = unit.costs.reduce(
          (sum, c) => sum.plus(c.amount.abs()),
          ZERO
        );
        if (allocatedCogsAbs.greaterThan(ZERO)) {
          await tx.unitCost.create({
            data: {
              unitId: unit.id,
              workspaceId,
              costType: "OTHER",
              label: `COGS restored (Void ${invoice.invoiceNumber})`,
              amount: allocatedCogsAbs,
              occurredAt: new Date(),
              createdByUserId: access.userId,
            },
          });
        }
      }

      await tx.unit.update({
        where: { id: unit.id },
        data: {
          quantity: restoration.nextQuantity,
          status: restoration.nextStatus,
          actualSalePrice: restoration.nextActualSalePrice,
          ...(restoration.clearSoldAt ? { soldAt: null } : {}),
        },
      });
      restoredUnits.push(unit.code);
    }

    // 3. Mark invoice VOIDED
    const voidedInvoice = await tx.salesInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "VOIDED",
        voidedAt: new Date(),
        voidReason: trimmedReason,
      },
      include: INVOICE_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "INVOICE_VOIDED",
        entityType: "SalesInvoice",
        entityId: invoice.id,
        metadata: {
          invoiceNumber: invoice.invoiceNumber,
          reversalTransactionId: reversalTxId,
          restoredUnits,
          totalAmount: formatDecimal(invoice.totalAmount),
          reason: trimmedReason,
        },
      },
      tx
    );

    return voidedInvoice;
  });

  return serializeSalesInvoice(updated, access.canViewProfit);
}
