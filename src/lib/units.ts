import {
  Prisma,
  type UnitCostType,
  type UnitMode,
  type UnitStatus,
  type WorkspaceTemplate,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatDecimal,
  validateTransactionLines,
  type TransactionLineInput,
} from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import type {
  AttachmentItem,
  LowStockAlertItem,
  UnitCostItem,
  UnitDetailItem,
  UnitSummaryItem,
} from "@/lib/unit-types";

const ZERO = new Prisma.Decimal(0);

export function isSyntheticCogsAdjustment(label: string): boolean {
  return (
    label.startsWith("COGS allocated (") ||
    label.startsWith("COGS restored (")
  );
}

export const UNIT_SUMMARY_INCLUDE = {
  supplierParty: { select: { id: true, name: true } },
  customerParty: { select: { id: true, name: true } },
  costs: {
    select: { amount: true, label: true },
  },
} satisfies Prisma.UnitInclude;

export const UNIT_DETAIL_INCLUDE = {
  supplierParty: { select: { id: true, name: true } },
  customerParty: { select: { id: true, name: true } },
  costs: {
    include: {
      paidByWallet: { select: { id: true, name: true } },
      party: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.UnitInclude;

type UnitSummaryRow = Prisma.UnitGetPayload<{
  include: typeof UNIT_SUMMARY_INCLUDE;
}>;

type UnitDetailRow = Prisma.UnitGetPayload<{
  include: typeof UNIT_DETAIL_INCLUDE;
}>;

function isUnitLowStock(
  quantity: Prisma.Decimal,
  threshold: Prisma.Decimal | null
): boolean {
  return threshold !== null && quantity.lessThanOrEqualTo(threshold);
}

/**
 * Pure Decimal helper: computes proportional COGS for a bulk stock sale.
 * If selling all remaining stock (or non-positive lot), returns full remaining lot cost.
 */
export function calculateProportionalBulkCogs(
  remainingLotCost: Prisma.Decimal,
  currentQuantity: Prisma.Decimal,
  quantitySold: Prisma.Decimal
): Prisma.Decimal {
  if (
    remainingLotCost.lessThanOrEqualTo(ZERO) ||
    currentQuantity.lessThanOrEqualTo(ZERO) ||
    quantitySold.lessThanOrEqualTo(ZERO)
  ) {
    return ZERO;
  }
  if (quantitySold.greaterThanOrEqualTo(currentQuantity)) {
    return remainingLotCost.toDecimalPlaces(2);
  }
  return remainingLotCost
    .div(currentQuantity)
    .mul(quantitySold)
    .toDecimalPlaces(2);
}

export function serializeUnitSummary(
  unit: UnitSummaryRow,
  coverPhotoUrl: string | null,
  canViewProfit: boolean
): UnitSummaryItem {
  let grossCostDec = ZERO;
  let allocatedCogsDec = ZERO;
  let remainingCostDec = ZERO;
  let realCostLayerCount = 0;

  for (const cost of unit.costs) {
    remainingCostDec = remainingCostDec.plus(cost.amount);
    if (cost.label.startsWith("COGS allocated (")) {
      allocatedCogsDec = allocatedCogsDec.plus(cost.amount.abs());
    } else if (cost.label.startsWith("COGS restored (")) {
      allocatedCogsDec = allocatedCogsDec.minus(cost.amount.abs());
    } else {
      grossCostDec = grossCostDec.plus(cost.amount);
      if (cost.amount.greaterThan(ZERO)) {
        realCostLayerCount += 1;
      }
    }
  }
  if (allocatedCogsDec.lessThan(ZERO)) {
    allocatedCogsDec = ZERO;
  }

  const displayCostDec =
    unit.status === "SOLD" ? grossCostDec : remainingCostDec;

  const expectedMarginDec =
    unit.expectedSalePrice !== null
      ? unit.expectedSalePrice.minus(displayCostDec)
      : null;

  const netProfitDec =
    unit.actualSalePrice !== null
      ? unit.status === "SOLD"
        ? unit.actualSalePrice.minus(grossCostDec)
        : allocatedCogsDec.greaterThan(ZERO)
          ? unit.actualSalePrice.minus(allocatedCogsDec)
          : unit.actualSalePrice.minus(remainingCostDec)
      : null;

  return {
    id: unit.id,
    workspaceId: unit.workspaceId,
    code: unit.code,
    title: unit.title,
    description: unit.description,
    mode: unit.mode,
    status: unit.status,
    quantity: formatDecimal(unit.quantity),
    unitOfMeasure: unit.unitOfMeasure,
    lowStockThreshold: unit.lowStockThreshold
      ? formatDecimal(unit.lowStockThreshold)
      : null,
    isLowStock: isUnitLowStock(unit.quantity, unit.lowStockThreshold),
    supplierPartyId: unit.supplierPartyId,
    supplierPartyName: unit.supplierParty?.name ?? null,
    customerPartyId: unit.customerPartyId,
    customerPartyName: unit.customerParty?.name ?? null,
    expectedSalePrice: unit.expectedSalePrice
      ? formatDecimal(unit.expectedSalePrice)
      : null,
    actualSalePrice: unit.actualSalePrice
      ? formatDecimal(unit.actualSalePrice)
      : null,
    soldAt: unit.soldAt ? unit.soldAt.toISOString() : null,
    costLayerCount: realCostLayerCount,
    totalCost: canViewProfit ? formatDecimal(displayCostDec) : null,
    expectedMargin:
      canViewProfit && expectedMarginDec !== null
        ? formatDecimal(expectedMarginDec)
        : null,
    netProfit:
      canViewProfit && netProfitDec !== null
        ? formatDecimal(netProfitDec)
        : null,
    coverPhotoUrl,
    createdAt: unit.createdAt.toISOString(),
  };
}

export function serializeUnitDetail(
  unit: UnitDetailRow,
  attachments: AttachmentItem[],
  canViewProfit: boolean
): UnitDetailItem {
  const summary = serializeUnitSummary(
    unit,
    attachments[0]?.url ?? null,
    canViewProfit
  );

  const costs: UnitCostItem[] = canViewProfit
    ? unit.costs.map((cost) => ({
        id: cost.id,
        unitId: cost.unitId,
        costType: cost.costType,
        label: cost.label,
        amount: formatDecimal(cost.amount),
        occurredAt: cost.occurredAt.toISOString(),
        paidByWalletId: cost.paidByWalletId,
        paidByWalletName: cost.paidByWallet?.name ?? null,
        partyId: cost.partyId,
        partyName: cost.party?.name ?? null,
        transactionId: cost.transactionId,
        createdByName: cost.createdBy.name,
      }))
    : [];

  return {
    ...summary,
    costs,
    attachments,
  };
}

export function unitCodePrefixForWorkspace(
  mode: UnitMode,
  template?: WorkspaceTemplate
): string {
  if (mode === "RAW_MATERIAL") return "RAW";
  if (mode === "PASS_THROUGH") return "PTB";
  if (template === "FURNITURE_SHOP" || template === "WORKSHOP_FLEET") {
    return "FUR";
  }
  return "STK";
}

export async function generateNextUnitCode(
  workspaceId: string,
  mode: UnitMode,
  tx: Prisma.TransactionClient,
  template?: WorkspaceTemplate
): Promise<string> {
  const prefix = unitCodePrefixForWorkspace(mode, template);

  const count = await tx.unit.count({
    where: { workspaceId },
  });

  const base = 101 + count;
  for (let offset = 0; offset < 25; offset += 1) {
    const candidate = `${prefix}-${base + offset}`;
    const exists = await tx.unit.findUnique({
      where: { workspaceId_code: { workspaceId, code: candidate } },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `${prefix}-${Date.now().toString().slice(-5)}`;
}

export interface AddUnitCostInput {
  unitId: string;
  unitCode: string;
  unitTitle: string;
  costType: UnitCostType;
  label: string;
  amount: Prisma.Decimal;
  occurredAt?: Date;
  paidByWalletId?: string | null;
  partyId?: string | null;
  createLedgerTransaction?: boolean;
}

/**
 * Adds a UnitCost layer and automatically posts the matching double-entry
 * EXPENSE transaction inside the provided Prisma transaction client.
 */
export async function addUnitCostInTx(
  tx: Prisma.TransactionClient,
  access: WorkspaceAccessContext,
  input: AddUnitCostInput
) {
  if (input.amount.lessThanOrEqualTo(0)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Cost amount must be greater than 0");
  }

  const workspaceId = access.workspace.id;
  let transactionId: string | null = null;
  const shouldPostLedger = input.createLedgerTransaction !== false;

  if (shouldPostLedger && (input.paidByWalletId || input.partyId)) {
    const lines: TransactionLineInput[] = [];

    if (input.paidByWalletId) {
      lines.push({
        walletId: input.paidByWalletId,
        amountDelta: input.amount.neg().toFixed(2),
        lineNote: `${input.unitCode}: ${input.label}`,
      });
    } else if (input.partyId) {
      // Bought on credit or pass-through source -> increases supplier payable (-)
      lines.push({
        partyId: input.partyId,
        amountDelta: input.amount.neg().toFixed(2),
        lineNote: `${input.unitCode}: ${input.label} (credit payable)`,
      });
    }

    const validatedLines = await validateTransactionLines(
      workspaceId,
      lines,
      access
    );

    const createdTx = await tx.transaction.create({
      data: {
        workspaceId,
        kind: "EXPENSE",
        status: access.isContributorScoped ? "PENDING" : "POSTED",
        totalAmount: input.amount,
        occurredAt: input.occurredAt ?? new Date(),
        title: `${input.unitCode} — ${input.label}`,
        notes: `Unit cost (${input.costType}) on ${input.unitTitle}`,
        partyId: input.partyId ?? null,
        createdByUserId: access.userId,
        approvedByUserId: access.isContributorScoped ? null : access.userId,
        approvedAt: access.isContributorScoped ? null : new Date(),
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

    transactionId = createdTx.id;
  }

  const cost = await tx.unitCost.create({
    data: {
      unitId: input.unitId,
      workspaceId,
      costType: input.costType,
      label: input.label,
      amount: input.amount,
      occurredAt: input.occurredAt ?? new Date(),
      paidByWalletId: input.paidByWalletId ?? null,
      partyId: input.partyId ?? null,
      transactionId,
      createdByUserId: access.userId,
    },
    include: {
      paidByWallet: { select: { id: true, name: true } },
      party: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  await writeAuditLog(
    {
      tenantId: access.workspace.tenantId,
      workspaceId,
      actorUserId: access.userId,
      action: "UNIT_COST_ADDED",
      entityType: "UnitCost",
      entityId: cost.id,
      metadata: {
        unitId: input.unitId,
        unitCode: input.unitCode,
        costType: input.costType,
        amount: formatDecimal(input.amount),
        transactionId,
      },
    },
    tx
  );

  return cost;
}

export interface SellUnitInput {
  salePrice: Prisma.Decimal;
  quantitySold?: Prisma.Decimal;
  customerPartyId?: string | null;
  occurredAt?: Date;
  notes?: string | null;
  walletSplits: Array<{
    walletId: string;
    amount: Prisma.Decimal;
    lineNote?: string | null;
  }>;
}

export async function sellUnit(
  access: WorkspaceAccessContext,
  unitId: string,
  input: SellUnitInput
) {
  const workspaceId = access.workspace.id;

  if (input.salePrice.lessThanOrEqualTo(0)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Sale price must be greater than 0");
  }

  for (const split of input.walletSplits) {
    if (split.amount.lessThanOrEqualTo(ZERO)) {
      throw new ApiError(
        400,
        "INVALID_AMOUNT",
        "Each wallet split amount must be greater than 0"
      );
    }
  }

  const walletSum = input.walletSplits.reduce(
    (sum, split) => sum.plus(split.amount),
    ZERO
  );

  if (walletSum.greaterThan(input.salePrice)) {
    throw new ApiError(
      400,
      "SPLIT_EXCEEDS_TOTAL",
      "Wallet receipt splits cannot exceed total sale price"
    );
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Unit\` WHERE id = ${unitId} FOR UPDATE`;

    const unit = await tx.unit.findFirst({
      where: { id: unitId, workspaceId, deletedAt: null },
      include: { costs: { select: { amount: true } } },
    });

    if (!unit) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Unit not found");
    }

    if (unit.status === "SOLD" || unit.status === "ARCHIVED") {
      throw new ApiError(
        400,
        "UNIT_ALREADY_SOLD",
        "This unit is already marked as sold or archived"
      );
    }

    const qtySold = input.quantitySold ?? new Prisma.Decimal(1);
    if (qtySold.lessThanOrEqualTo(0) || qtySold.greaterThan(unit.quantity)) {
      throw new ApiError(
        400,
        "INVALID_QUANTITY",
        `Quantity sold must be between 1 and available stock (${formatDecimal(unit.quantity)})`
      );
    }

    const creditDue = input.salePrice.minus(walletSum);
    const resolvedCustomerId =
      input.customerPartyId ?? unit.customerPartyId ?? null;

    // Always verify customerPartyId belongs to this workspace (even on full-cash sales)
    if (resolvedCustomerId) {
      const validCustomer = await tx.party.findFirst({
        where: {
          id: resolvedCustomerId,
          workspaceId,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!validCustomer) {
        throw new ApiError(
          400,
          "PARTY_NOT_FOUND",
          "Selected customer party does not belong to this workspace"
        );
      }
    }

    if (creditDue.greaterThan(ZERO) && !resolvedCustomerId) {
      throw new ApiError(
        400,
        "CUSTOMER_REQUIRED",
        "Select a Customer Party for the remaining unpaid credit balance"
      );
    }

    const lines: TransactionLineInput[] = input.walletSplits.map((s) => ({
      walletId: s.walletId,
      amountDelta: s.amount.toFixed(2),
      lineNote: s.lineNote ?? `Sale receipt for ${unit.code}`,
    }));

    if (creditDue.greaterThan(ZERO) && resolvedCustomerId) {
      lines.push({
        partyId: resolvedCustomerId,
        amountDelta: creditDue.toFixed(2),
        lineNote: `Remaining balance due for ${unit.code}`,
      });
    }

    const validatedLines = await validateTransactionLines(
      workspaceId,
      lines,
      access
    );

    const remainingLotCost = unit.costs.reduce(
      (sum, c) => sum.plus(c.amount),
      ZERO
    );
    const proportionalCogs = calculateProportionalBulkCogs(
      remainingLotCost,
      unit.quantity,
      qtySold
    );

    const remainingQty = unit.quantity.minus(qtySold);
    const nextStatus: UnitStatus = remainingQty.lessThanOrEqualTo(ZERO)
      ? "SOLD"
      : unit.status;

    if (
      unit.mode === "STOCK" &&
      remainingQty.greaterThan(ZERO) &&
      proportionalCogs.greaterThan(ZERO)
    ) {
      await tx.unitCost.create({
        data: {
          unitId: unit.id,
          workspaceId,
          costType: "OTHER",
          label: `COGS allocated (${formatDecimal(qtySold)} ${unit.unitOfMeasure} sold)`,
          amount: proportionalCogs.neg(),
          occurredAt: input.occurredAt ?? new Date(),
          createdByUserId: access.userId,
        },
      });
    }

    const saleTx = await tx.transaction.create({
      data: {
        workspaceId,
        kind: "INCOME",
        status: "POSTED",
        totalAmount: input.salePrice,
        occurredAt: input.occurredAt ?? new Date(),
        title: `Sold ${unit.code} — ${unit.title}`,
        notes: input.notes?.trim() || null,
        partyId: resolvedCustomerId,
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

    const updatedUnit = await tx.unit.update({
      where: { id: unit.id },
      data: {
        status: nextStatus,
        quantity: remainingQty.lessThan(ZERO) ? ZERO : remainingQty,
        customerPartyId: resolvedCustomerId,
        actualSalePrice:
          unit.actualSalePrice !== null
            ? unit.actualSalePrice.plus(input.salePrice)
            : input.salePrice,
        soldAt:
          nextStatus === "SOLD" ? input.occurredAt ?? new Date() : unit.soldAt,
      },
      include: UNIT_DETAIL_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "UNIT_SOLD",
        entityType: "Unit",
        entityId: unit.id,
        metadata: {
          unitCode: unit.code,
          salePrice: formatDecimal(input.salePrice),
          quantitySold: formatDecimal(qtySold),
          transactionId: saleTx.id,
        },
      },
      tx
    );

    return { unit: updatedUnit, transactionId: saleTx.id };
  });
}

export interface AdjustStockInput {
  operation: "RESTOCK" | "CONSUME";
  quantity: Prisma.Decimal;
  unitCostAmount?: Prisma.Decimal | null;
  paidByWalletId?: string | null;
  supplierPartyId?: string | null;
  targetUnitId?: string | null;
  note?: string | null;
}

export async function adjustUnitStock(
  access: WorkspaceAccessContext,
  unitId: string,
  input: AdjustStockInput
) {
  const workspaceId = access.workspace.id;

  if (input.quantity.lessThanOrEqualTo(0)) {
    throw new ApiError(400, "INVALID_QUANTITY", "Quantity must be greater than 0");
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Unit\` WHERE id = ${unitId} FOR UPDATE`;

    const unit = await tx.unit.findFirst({
      where: { id: unitId, workspaceId, deletedAt: null },
      include: { costs: { select: { amount: true } } },
    });

    if (!unit) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Unit not found");
    }

    if (
      input.operation === "CONSUME" &&
      input.quantity.greaterThan(unit.quantity)
    ) {
      throw new ApiError(
        400,
        "INSUFFICIENT_STOCK",
        `Cannot consume ${formatDecimal(input.quantity)} ${unit.unitOfMeasure}; only ${formatDecimal(unit.quantity)} available`
      );
    }

    const nextQty =
      input.operation === "RESTOCK"
        ? unit.quantity.plus(input.quantity)
        : unit.quantity.minus(input.quantity);

    const updated = await tx.unit.update({
      where: { id: unit.id },
      data: { quantity: nextQty },
      include: UNIT_DETAIL_INCLUDE,
    });

    if (
      input.operation === "RESTOCK" &&
      input.unitCostAmount &&
      input.unitCostAmount.greaterThan(ZERO)
    ) {
      await addUnitCostInTx(tx, access, {
        unitId: unit.id,
        unitCode: unit.code,
        unitTitle: unit.title,
        costType: "PURCHASE",
        label:
          input.note?.trim() ||
          `Restocked ${formatDecimal(input.quantity)} ${unit.unitOfMeasure}`,
        amount: input.unitCostAmount,
        paidByWalletId: input.paidByWalletId ?? null,
        partyId: input.supplierPartyId ?? unit.supplierPartyId ?? null,
      });
    }

    if (input.operation === "CONSUME" && input.targetUnitId) {
      const targetUnit = await tx.unit.findFirst({
        where: { id: input.targetUnitId, workspaceId, deletedAt: null },
        select: { id: true, code: true, title: true },
      });
      if (!targetUnit) {
        throw new ApiError(
          404,
          "TARGET_UNIT_NOT_FOUND",
          "Target manufacturing/refurbish unit not found"
        );
      }

      if (input.unitCostAmount && input.unitCostAmount.greaterThan(ZERO)) {
        await addUnitCostInTx(tx, access, {
          unitId: targetUnit.id,
          unitCode: targetUnit.code,
          unitTitle: targetUnit.title,
          costType: "RAW_MATERIAL",
          label: `${unit.title} (${formatDecimal(input.quantity)} ${unit.unitOfMeasure})`,
          amount: input.unitCostAmount,
          createLedgerTransaction: false, // Material already paid when restocked
        });
      }
    }

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action:
          input.operation === "RESTOCK"
            ? "UNIT_STOCK_RESTOCKED"
            : "UNIT_STOCK_CONSUMED",
        entityType: "Unit",
        entityId: unit.id,
        metadata: {
          unitCode: unit.code,
          quantity: formatDecimal(input.quantity),
          newQuantity: formatDecimal(nextQty),
          targetUnitId: input.targetUnitId ?? null,
        },
      },
      tx
    );

    return updated;
  });
}

export async function getWorkspaceInventorySignals(workspaceId: string): Promise<{
  lowStockAlerts: LowStockAlertItem[];
  inProgressUnitsCount: number;
}> {
  const [thresholdUnits, inProgressUnitsCount] = await Promise.all([
    db.unit.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        status: { notIn: ["SOLD", "ARCHIVED"] },
        lowStockThreshold: { not: null },
      },
      select: {
        id: true,
        code: true,
        title: true,
        quantity: true,
        unitOfMeasure: true,
        lowStockThreshold: true,
      },
      orderBy: { quantity: "asc" },
    }),
    db.unit.count({
      where: {
        workspaceId,
        deletedAt: null,
        status: "IN_PROGRESS",
      },
    }),
  ]);

  const lowStockAlerts: LowStockAlertItem[] = [];
  for (const u of thresholdUnits) {
    if (u.lowStockThreshold !== null && u.quantity.lessThanOrEqualTo(u.lowStockThreshold)) {
      lowStockAlerts.push({
        id: u.id,
        code: u.code,
        title: u.title,
        quantity: formatDecimal(u.quantity),
        unitOfMeasure: u.unitOfMeasure,
        lowStockThreshold: formatDecimal(u.lowStockThreshold),
      });
    }
  }

  return { lowStockAlerts, inProgressUnitsCount };
}
