import {
  Prisma,
  type AgreementKind,
  type AgreementRateType,
  type SettlementDirection,
  type UnitCostType,
  type WorkLogDirection,
  type WorkLogType,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatDecimal,
  getPartyBalances,
  validateTransactionLines,
  type TransactionLineInput,
  type ViewerScope,
} from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import type {
  AgreementSummaryItem,
  ContributorSummaryData,
  SettlementPreviewData,
  WorkLogItem,
} from "@/lib/agreement-types";

const ZERO = new Prisma.Decimal(0);
const HUNDRED = new Prisma.Decimal(100);

export const WORK_LOG_INCLUDE = {
  agreement: {
    select: { id: true, title: true, kind: true },
  },
  party: { select: { id: true, name: true } },
  unit: { select: { id: true, code: true, title: true } },
  submittedBy: { select: { id: true, name: true } },
  reviewedBy: { select: { id: true, name: true } },
} satisfies Prisma.WorkLogInclude;

type WorkLogWithDetails = Prisma.WorkLogGetPayload<{
  include: typeof WORK_LOG_INCLUDE;
}>;

export function defaultDirectionForAgreement(
  kind: AgreementKind,
  rateType: AgreementRateType
): WorkLogDirection {
  if (kind === "FLEET_DRIVER") {
    return "PARTY_OWES_WORKSPACE";
  }
  if (kind === "PARTNER_BRANCH_SPLIT" && rateType === "HYBRID_RENT_PLUS_SPLIT") {
    return "PARTY_OWES_WORKSPACE";
  }
  return "WORKSPACE_OWES_PARTY";
}

export function defaultLogTypeForAgreement(kind: AgreementKind): WorkLogType {
  if (kind === "FLEET_DRIVER") return "FLEET_TRIP";
  if (kind === "PARTNER_UNIT_SPLIT" || kind === "PARTNER_BRANCH_SPLIT") {
    return "PROFIT_SHARE";
  }
  return "WORK_PIECE";
}

export function resolveHybridFixedAmount(params: {
  rentComponent?: Prisma.Decimal | null;
  extraFixedComponent?: Prisma.Decimal | null;
  fixedAmount?: Prisma.Decimal | null;
}): {
  rentComponent: Prisma.Decimal | null;
  extraFixedComponent: Prisma.Decimal | null;
  fixedAmount: Prisma.Decimal | null;
} {
  const rent = params.rentComponent ?? null;
  const extra = params.extraFixedComponent ?? null;
  if (rent !== null || extra !== null) {
    const total = (rent ?? ZERO).plus(extra ?? ZERO).toDecimalPlaces(2);
    return {
      rentComponent: rent ? rent.toDecimalPlaces(2) : null,
      extraFixedComponent: extra ? extra.toDecimalPlaces(2) : null,
      fixedAmount: total,
    };
  }
  return {
    rentComponent: null,
    extraFixedComponent: null,
    fixedAmount: params.fixedAmount ? params.fixedAmount.toDecimalPlaces(2) : null,
  };
}

export function calculateWorkLogPayable(params: {
  rateType: AgreementRateType;
  fixedAmount: Prisma.Decimal | null;
  profitSharePct: Prisma.Decimal | null;
  quantity: Prisma.Decimal;
  grossAmount: Prisma.Decimal;
  deductionAmount: Prisma.Decimal;
}): Prisma.Decimal {
  const netBase = Prisma.Decimal.max(
    ZERO,
    params.grossAmount.minus(params.deductionAmount)
  );

  switch (params.rateType) {
    case "PERCENT_PROFIT": {
      const pct = params.profitSharePct ?? ZERO;
      return netBase.mul(pct).div(HUNDRED).toDecimalPlaces(2);
    }
    case "HYBRID_RENT_PLUS_SPLIT": {
      const fixed = params.fixedAmount ?? ZERO;
      const pct = params.profitSharePct ?? ZERO;
      return fixed
        .plus(netBase.mul(pct).div(HUNDRED))
        .toDecimalPlaces(2);
    }
    case "FIXED_DAILY":
    case "FIXED_MONTHLY": {
      if (params.grossAmount.greaterThan(ZERO)) {
        return netBase.toDecimalPlaces(2);
      }
      return (params.fixedAmount ?? ZERO).toDecimalPlaces(2);
    }
    case "PER_PIECE":
    default: {
      if (params.grossAmount.greaterThan(ZERO)) {
        return netBase.toDecimalPlaces(2);
      }
      if (params.fixedAmount && params.fixedAmount.greaterThan(ZERO)) {
        return Prisma.Decimal.max(
          ZERO,
          params.quantity.mul(params.fixedAmount).minus(params.deductionAmount)
        ).toDecimalPlaces(2);
      }
      return ZERO;
    }
  }
}

export function serializeWorkLog(
  log: WorkLogWithDetails,
  photoUrls: string[]
): WorkLogItem {
  return {
    id: log.id,
    workspaceId: log.workspaceId,
    agreementId: log.agreementId,
    agreementTitle: log.agreement.title,
    agreementKind: log.agreement.kind,
    partyId: log.partyId,
    partyName: log.party.name,
    unitId: log.unitId,
    unitCode: log.unit?.code ?? null,
    unitTitle: log.unit?.title ?? null,
    logType: log.logType,
    direction: log.direction,
    status: log.status,
    occurredAt: log.occurredAt.toISOString(),
    title: log.title,
    quantity: formatDecimal(log.quantity),
    grossAmount: formatDecimal(log.grossAmount),
    deductionAmount: formatDecimal(log.deductionAmount),
    payableAmount: formatDecimal(log.payableAmount),
    addCostToUnit: log.addCostToUnit,
    notes: log.notes,
    submittedByUserId: log.submittedByUserId,
    submittedByName: log.submittedBy.name,
    reviewedByName: log.reviewedBy?.name ?? null,
    reviewedAt: log.reviewedAt ? log.reviewedAt.toISOString() : null,
    rejectionReason: log.rejectionReason,
    linkedUnitCostId: log.linkedUnitCostId,
    approvalTransactionId: log.approvalTransactionId,
    settlementId: log.settlementId,
    photoUrls,
    createdAt: log.createdAt.toISOString(),
  };
}

export async function attachPhotosToWorkLogs(
  workspaceId: string,
  logs: WorkLogWithDetails[]
): Promise<WorkLogItem[]> {
  if (logs.length === 0) return [];
  const logIds = logs.map((l) => l.id);
  const attachments = await db.attachment.findMany({
    where: {
      workspaceId,
      entityType: "WORK_LOG",
      entityId: { in: logIds },
    },
    orderBy: { createdAt: "asc" },
    select: { entityId: true, url: true },
  });

  const urlsByLog = new Map<string, string[]>();
  for (const att of attachments) {
    const list = urlsByLog.get(att.entityId) ?? [];
    list.push(att.url);
    urlsByLog.set(att.entityId, list);
  }

  return logs.map((log) =>
    serializeWorkLog(log, urlsByLog.get(log.id) ?? [])
  );
}

export async function listAgreementSummaries(
  workspaceId: string,
  viewerScope: ViewerScope
): Promise<AgreementSummaryItem[]> {
  const agreements = await db.agreement.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      ...(viewerScope.isContributorScoped
        ? { party: { linkedUserId: viewerScope.userId } }
        : {}),
    },
    include: {
      party: {
        select: { id: true, name: true, phone: true, type: true, linkedUserId: true },
      },
      assetLease: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });

  if (agreements.length === 0) return [];

  const agreementIds = agreements.map((a) => a.id);
  const [partyBalances, logStats] = await Promise.all([
    getPartyBalances(workspaceId, viewerScope),
    db.workLog.groupBy({
      by: ["agreementId", "status"],
      where: {
        workspaceId,
        agreementId: { in: agreementIds },
        settlementId: null,
        status: { in: ["APPROVED", "PENDING"] },
      },
      _count: { id: true },
      _sum: { payableAmount: true },
    }),
  ]);

  const balanceByParty = new Map<string, string>(
    partyBalances.map((p) => [p.id, p.currentBalance])
  );

  const statsMap = new Map<
    string,
    { approvedCount: number; pendingCount: number; approvedTotal: Prisma.Decimal }
  >();

  for (const row of logStats) {
    const curr = statsMap.get(row.agreementId) ?? {
      approvedCount: 0,
      pendingCount: 0,
      approvedTotal: ZERO,
    };
    if (row.status === "APPROVED") {
      curr.approvedCount += row._count.id;
      curr.approvedTotal = curr.approvedTotal.plus(row._sum.payableAmount ?? ZERO);
    } else if (row.status === "PENDING") {
      curr.pendingCount += row._count.id;
    }
    statsMap.set(row.agreementId, curr);
  }

  return agreements.map((a) => {
    const stat = statsMap.get(a.id);
    return {
      id: a.id,
      workspaceId: a.workspaceId,
      partyId: a.partyId,
      partyName: a.party.name,
      partyPhone: a.party.phone,
      partyType: a.party.type,
      linkedUserId: a.party.linkedUserId,
      assetLeaseId: a.assetLeaseId ?? null,
      assetLeaseName: a.assetLease?.name ?? null,
      title: a.title,
      scopeLabel: a.scopeLabel,
      kind: a.kind,
      settlementCycle: a.settlementCycle,
      hasKharchaAccount: a.hasKharchaAccount,
      rateType: a.rateType,
      fixedAmount: a.fixedAmount ? formatDecimal(a.fixedAmount) : null,
      rentComponent: a.rentComponent ? formatDecimal(a.rentComponent) : null,
      extraFixedComponent: a.extraFixedComponent
        ? formatDecimal(a.extraFixedComponent)
        : null,
      profitSharePct: a.profitSharePct ? formatDecimal(a.profitSharePct) : null,
      notes: a.notes,
      isActive: a.isActive,
      unsettledApprovedCount: stat?.approvedCount ?? 0,
      pendingCount: stat?.pendingCount ?? 0,
      unsettledApprovedTotal: formatDecimal(stat?.approvedTotal ?? ZERO),
      livePartyBalance: balanceByParty.get(a.partyId) ?? "0.00",
      createdAt: a.createdAt.toISOString(),
    };
  });
}

async function postApprovedWorkLogInTx(
  tx: Prisma.TransactionClient,
  access: WorkspaceAccessContext,
  workLog: {
    id: string;
    workspaceId: string;
    agreementId: string;
    partyId: string;
    unitId: string | null;
    direction: WorkLogDirection;
    occurredAt: Date;
    title: string;
    payableAmount: Prisma.Decimal;
    addCostToUnit: boolean;
    agreementKind: AgreementKind;
  }
): Promise<{ transactionId: string; linkedUnitCostId: string | null }> {
  const isWorkspaceOwes = workLog.direction === "WORKSPACE_OWES_PARTY";

  const createdTx = await tx.transaction.create({
    data: {
      workspaceId: workLog.workspaceId,
      kind: isWorkspaceOwes ? "EXPENSE" : "INCOME",
      status: "POSTED",
      totalAmount: workLog.payableAmount,
      occurredAt: workLog.occurredAt,
      title: workLog.title,
      notes: `Approved work/agreement log (${workLog.agreementKind})`,
      partyId: workLog.partyId,
      createdByUserId: access.userId,
      approvedByUserId: access.userId,
      approvedAt: new Date(),
      lines: {
        create: [
          {
            partyId: workLog.partyId,
            amountDelta: isWorkspaceOwes
              ? workLog.payableAmount.neg()
              : workLog.payableAmount,
            lineNote: isWorkspaceOwes
              ? "Approved work/share payable"
              : "Approved fleet/partner receivable",
          },
        ],
      },
    },
    select: { id: true },
  });

  let linkedUnitCostId: string | null = null;
  if (workLog.unitId && workLog.addCostToUnit && isWorkspaceOwes) {
    const unit = await tx.unit.findFirst({
      where: {
        id: workLog.unitId,
        workspaceId: workLog.workspaceId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (unit) {
      const costType: UnitCostType =
        workLog.agreementKind === "IN_HOUSE_WORKER" ||
        workLog.agreementKind === "ON_DEMAND_TEAM" ||
        workLog.agreementKind === "ASSOCIATED_TEAM"
          ? "POLISH"
          : "OTHER";

      const unitCost = await tx.unitCost.create({
        data: {
          unitId: unit.id,
          workspaceId: workLog.workspaceId,
          costType,
          label: workLog.title,
          amount: workLog.payableAmount,
          occurredAt: workLog.occurredAt,
          paidByWalletId: null,
          partyId: workLog.partyId,
          transactionId: createdTx.id,
          createdByUserId: access.userId,
        },
        select: { id: true },
      });
      linkedUnitCostId = unitCost.id;
    }
  }

  return { transactionId: createdTx.id, linkedUnitCostId };
}

export interface CreateWorkLogInput {
  agreementId: string;
  unitId?: string | null;
  logType?: WorkLogType;
  direction?: WorkLogDirection;
  occurredAt?: Date;
  title: string;
  quantity?: Prisma.Decimal;
  grossAmount?: Prisma.Decimal;
  deductionAmount?: Prisma.Decimal;
  payableAmount?: Prisma.Decimal;
  addCostToUnit?: boolean;
  notes?: string | null;
  autoApprove?: boolean;
  attachmentIds?: string[];
}

export async function createWorkLog(
  access: WorkspaceAccessContext,
  input: CreateWorkLogInput
): Promise<WorkLogItem> {
  const workspaceId = access.workspace.id;
  const agreement = await db.agreement.findFirst({
    where: {
      id: input.agreementId,
      workspaceId,
      isActive: true,
      deletedAt: null,
    },
    include: {
      party: { select: { id: true, linkedUserId: true } },
    },
  });

  if (!agreement) {
    throw new ApiError(404, "AGREEMENT_NOT_FOUND", "Active agreement not found");
  }

  if (
    access.isContributorScoped &&
    agreement.party.linkedUserId !== access.userId
  ) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Contributors can only submit work logs for their own agreement"
    );
  }

  if (input.unitId) {
    const unit = await db.unit.findFirst({
      where: { id: input.unitId, workspaceId, deletedAt: null },
      select: { id: true },
    });
    if (!unit) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Selected unit not found");
    }
  }

  const quantity = input.quantity ?? new Prisma.Decimal(1);
  const grossAmount = input.grossAmount ?? ZERO;
  const deductionAmount = input.deductionAmount ?? ZERO;
  const payableAmount =
    input.payableAmount && input.payableAmount.greaterThan(ZERO)
      ? input.payableAmount.toDecimalPlaces(2)
      : calculateWorkLogPayable({
          rateType: agreement.rateType,
          fixedAmount: agreement.fixedAmount,
          profitSharePct: agreement.profitSharePct,
          quantity,
          grossAmount,
          deductionAmount,
        });

  if (payableAmount.lessThanOrEqualTo(ZERO)) {
    throw new ApiError(
      400,
      "INVALID_AMOUNT",
      "Calculated payable amount must be greater than 0"
    );
  }

  const direction =
    input.direction ??
    defaultDirectionForAgreement(agreement.kind, agreement.rateType);
  const logType = input.logType ?? defaultLogTypeForAgreement(agreement.kind);
  const occurredAt = input.occurredAt ?? new Date();
  const canAutoApprove =
    Boolean(input.autoApprove) &&
    access.canApprove &&
    !access.isContributorScoped;

  const created = await db.$transaction(async (tx) => {
    const row = await tx.workLog.create({
      data: {
        workspaceId,
        agreementId: agreement.id,
        partyId: agreement.partyId,
        unitId: input.unitId ?? null,
        logType,
        direction,
        status: canAutoApprove ? "APPROVED" : "PENDING",
        occurredAt,
        title: input.title,
        quantity,
        grossAmount: grossAmount.greaterThan(ZERO) ? grossAmount : payableAmount,
        deductionAmount,
        payableAmount,
        addCostToUnit: Boolean(input.addCostToUnit && input.unitId),
        notes: input.notes?.trim() || null,
        submittedByUserId: access.userId,
        reviewedByUserId: canAutoApprove ? access.userId : null,
        reviewedAt: canAutoApprove ? new Date() : null,
      },
      include: WORK_LOG_INCLUDE,
    });

    let finalRow = row;
    if (canAutoApprove) {
      const posted = await postApprovedWorkLogInTx(tx, access, {
        id: row.id,
        workspaceId,
        agreementId: agreement.id,
        partyId: agreement.partyId,
        unitId: row.unitId,
        direction: row.direction,
        occurredAt: row.occurredAt,
        title: row.title,
        payableAmount: row.payableAmount,
        addCostToUnit: row.addCostToUnit,
        agreementKind: agreement.kind,
      });

      finalRow = await tx.workLog.update({
        where: { id: row.id },
        data: {
          approvalTransactionId: posted.transactionId,
          linkedUnitCostId: posted.linkedUnitCostId,
        },
        include: WORK_LOG_INCLUDE,
      });
    }

    if (input.attachmentIds && input.attachmentIds.length > 0) {
      await tx.attachment.updateMany({
        where: {
          id: { in: input.attachmentIds },
          workspaceId,
        },
        data: {
          entityType: "WORK_LOG",
          entityId: row.id,
        },
      });
    }

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: canAutoApprove ? "WORK_LOG_APPROVED" : "WORK_LOG_SUBMITTED",
        entityType: "WorkLog",
        entityId: row.id,
        metadata: {
          agreementId: agreement.id,
          payableAmount: formatDecimal(payableAmount),
          direction,
          status: finalRow.status,
        },
      },
      tx
    );

    return finalRow;
  });

  const withPhotos = await attachPhotosToWorkLogs(workspaceId, [created]);
  return withPhotos[0];
}

export async function reviewWorkLog(
  access: WorkspaceAccessContext,
  logId: string,
  params: {
    action: "APPROVE" | "REJECT";
    rejectionReason?: string;
    addCostToUnit?: boolean;
  }
): Promise<WorkLogItem> {
  const workspaceId = access.workspace.id;

  const updated = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`WorkLog\` WHERE id = ${logId} FOR UPDATE`;

    const existing = await tx.workLog.findFirst({
      where: { id: logId, workspaceId },
      include: {
        agreement: { select: { kind: true } },
      },
    });

    if (!existing) {
      throw new ApiError(404, "WORK_LOG_NOT_FOUND", "Work log not found");
    }

    if (existing.status !== "PENDING") {
      throw new ApiError(
        400,
        "INVALID_STATUS",
        "Only pending work logs can be approved or rejected"
      );
    }

    if (params.action === "REJECT") {
      const rejected = await tx.workLog.update({
        where: { id: existing.id },
        data: {
          status: "REJECTED",
          reviewedByUserId: access.userId,
          reviewedAt: new Date(),
          rejectionReason: params.rejectionReason?.trim() || "Rejected by owner",
        },
        include: WORK_LOG_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: access.userId,
          action: "WORK_LOG_REJECTED",
          entityType: "WorkLog",
          entityId: existing.id,
          metadata: {
            reason: rejected.rejectionReason,
          },
        },
        tx
      );

      return rejected;
    }

    const effectiveAddCostToUnit =
      params.addCostToUnit !== undefined
        ? params.addCostToUnit
        : existing.addCostToUnit;

    const posted = await postApprovedWorkLogInTx(tx, access, {
      id: existing.id,
      workspaceId,
      agreementId: existing.agreementId,
      partyId: existing.partyId,
      unitId: existing.unitId,
      direction: existing.direction,
      occurredAt: existing.occurredAt,
      title: existing.title,
      payableAmount: existing.payableAmount,
      addCostToUnit: effectiveAddCostToUnit,
      agreementKind: existing.agreement.kind,
    });

    const approved = await tx.workLog.update({
      where: { id: existing.id },
      data: {
        status: "APPROVED",
        addCostToUnit: effectiveAddCostToUnit,
        reviewedByUserId: access.userId,
        reviewedAt: new Date(),
        approvalTransactionId: posted.transactionId,
        linkedUnitCostId: posted.linkedUnitCostId,
      },
      include: WORK_LOG_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "WORK_LOG_APPROVED",
        entityType: "WorkLog",
        entityId: approved.id,
        metadata: {
          payableAmount: formatDecimal(approved.payableAmount),
          approvalTransactionId: posted.transactionId,
          linkedUnitCostId: posted.linkedUnitCostId,
        },
      },
      tx
    );

    return approved;
  });

  const withPhotos = await attachPhotosToWorkLogs(workspaceId, [updated]);
  return withPhotos[0];
}

export async function previewSettlement(
  workspaceId: string,
  agreementId: string,
  viewerScope: ViewerScope
): Promise<SettlementPreviewData> {
  const summaries = await listAgreementSummaries(workspaceId, viewerScope);
  const agreement = summaries.find((a) => a.id === agreementId);

  if (!agreement) {
    throw new ApiError(404, "AGREEMENT_NOT_FOUND", "Agreement not found");
  }

  const [unsettledRaw, lastSettlement] = await Promise.all([
    db.workLog.findMany({
      where: {
        workspaceId,
        agreementId,
        status: "APPROVED",
        settlementId: null,
      },
      include: WORK_LOG_INCLUDE,
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
    }),
    db.settlement.findFirst({
      where: { workspaceId, agreementId },
      orderBy: { settledAt: "desc" },
      select: { settledAt: true },
    }),
  ]);

  const kharchaAgg = await db.transaction.aggregate({
    where: {
      workspaceId,
      partyId: agreement.partyId,
      kind: "ADVANCE_KHARCHA",
      status: "POSTED",
      reversesTransactionId: null,
      ...(lastSettlement ? { occurredAt: { gt: lastSettlement.settledAt } } : {}),
    },
    _sum: { totalAmount: true },
  });

  const unsettledLogs = await attachPhotosToWorkLogs(workspaceId, unsettledRaw);

  const approvedLogsTotal = unsettledRaw.reduce(
    (sum, log) => sum.plus(log.payableAmount),
    ZERO
  );
  const kharchaGiven = kharchaAgg._sum.totalAmount ?? ZERO;
  const liveBal = new Prisma.Decimal(agreement.livePartyBalance);

  const recommendedDirection: SettlementDirection = liveBal.lessThan(ZERO)
    ? "WORKSPACE_PAID_PARTY"
    : liveBal.greaterThan(ZERO)
      ? "PARTY_PAID_WORKSPACE"
      : defaultDirectionForAgreement(agreement.kind, agreement.rateType) ===
          "WORKSPACE_OWES_PARTY"
        ? "WORKSPACE_PAID_PARTY"
        : "PARTY_PAID_WORKSPACE";

  const recommendedNetAmount = liveBal.abs();

  return {
    agreement,
    periodStart: lastSettlement ? lastSettlement.settledAt.toISOString() : null,
    periodEnd: new Date().toISOString(),
    unsettledLogs,
    approvedLogsTotal: formatDecimal(approvedLogsTotal),
    kharchaGivenInPeriod: formatDecimal(kharchaGiven),
    livePartyBalance: formatDecimal(liveBal),
    recommendedDirection,
    recommendedNetAmount: formatDecimal(recommendedNetAmount),
  };
}

export interface ExecuteSettlementInput {
  direction: SettlementDirection;
  netPaidAmount: Prisma.Decimal;
  notes?: string | null;
  walletSplits: Array<{
    walletId: string;
    amount: Prisma.Decimal;
    lineNote?: string | null;
  }>;
}

export async function executeSettlement(
  access: WorkspaceAccessContext,
  agreementId: string,
  input: ExecuteSettlementInput
) {
  const workspaceId = access.workspace.id;

  if (input.netPaidAmount.lessThan(ZERO)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Settlement amount cannot be negative");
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

  if (input.netPaidAmount.greaterThan(ZERO)) {
    const splitSum = input.walletSplits.reduce(
      (sum, row) => sum.plus(row.amount),
      ZERO
    );
    if (!splitSum.equals(input.netPaidAmount)) {
      throw new ApiError(
        400,
        "SPLIT_MISMATCH",
        `Wallet splits (${formatDecimal(splitSum)}) must equal net settlement amount (${formatDecimal(input.netPaidAmount)})`
      );
    }
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Agreement\` WHERE id = ${agreementId} FOR UPDATE`;

    const agreement = await tx.agreement.findFirst({
      where: { id: agreementId, workspaceId, deletedAt: null },
      include: {
        party: {
          select: { id: true, name: true, openingBalance: true },
        },
      },
    });

    if (!agreement) {
      throw new ApiError(404, "AGREEMENT_NOT_FOUND", "Agreement not found");
    }

    const [unsettledRaw, lastSettlement, partyAgg] = await Promise.all([
      tx.workLog.findMany({
        where: {
          workspaceId,
          agreementId,
          status: "APPROVED",
          settlementId: null,
        },
        select: { id: true, payableAmount: true },
      }),
      tx.settlement.findFirst({
        where: { workspaceId, agreementId },
        orderBy: { settledAt: "desc" },
        select: { settledAt: true, netPaidAmount: true, direction: true },
      }),
      tx.transactionLine.aggregate({
        where: {
          partyId: agreement.partyId,
          transaction: {
            workspaceId,
            status: "POSTED",
            reversesTransactionId: null,
          },
        },
        _sum: { amountDelta: true },
      }),
    ]);

    const liveBal = agreement.party.openingBalance.plus(
      partyAgg._sum.amountDelta ?? ZERO
    );

    // Block duplicate concurrent or double-click settlements within 5 seconds
    if (
      lastSettlement &&
      Date.now() - lastSettlement.settledAt.getTime() < 5000 &&
      lastSettlement.direction === input.direction &&
      lastSettlement.netPaidAmount.equals(input.netPaidAmount)
    ) {
      throw new ApiError(
        409,
        "DUPLICATE_SETTLEMENT",
        "An identical settlement was just recorded. Refresh to view updated balance."
      );
    }

    // Block Rs. 0 settlement whenever a real non-zero balance exists or nothing is unsettled
    if (input.netPaidAmount.isZero()) {
      if (!liveBal.isZero()) {
        throw new ApiError(
          400,
          "ZERO_SETTLEMENT_BLOCKED",
          "Cannot settle for Rs. 0 while an unpaid balance remains"
        );
      }
      if (unsettledRaw.length === 0) {
        throw new ApiError(
          400,
          "NOTHING_TO_SETTLE",
          "There are no unsettled approved logs or pending balances to settle"
        );
      }
    }

    const kharchaAgg = await tx.transaction.aggregate({
      where: {
        workspaceId,
        partyId: agreement.partyId,
        kind: "ADVANCE_KHARCHA",
        status: "POSTED",
        reversesTransactionId: null,
        ...(lastSettlement ? { occurredAt: { gt: lastSettlement.settledAt } } : {}),
      },
      _sum: { totalAmount: true },
    });

    const approvedLogsTotal = unsettledRaw.reduce(
      (sum, log) => sum.plus(log.payableAmount),
      ZERO
    );
    const kharchaGiven = kharchaAgg._sum.totalAmount ?? ZERO;

    let validatedLines: Awaited<ReturnType<typeof validateTransactionLines>> = [];
    if (input.netPaidAmount.greaterThan(ZERO)) {
      const isPayingParty = input.direction === "WORKSPACE_PAID_PARTY";
      const txLines: TransactionLineInput[] = input.walletSplits.map((s) => ({
        walletId: s.walletId,
        amountDelta: (isPayingParty ? s.amount.neg() : s.amount).toFixed(2),
        lineNote:
          s.lineNote ??
          (isPayingParty
            ? `Settlement payout to ${agreement.party.name}`
            : `Settlement collection from ${agreement.party.name}`),
      }));

      txLines.push({
        partyId: agreement.partyId,
        amountDelta: (isPayingParty
          ? input.netPaidAmount
          : input.netPaidAmount.neg()
        ).toFixed(2),
        lineNote: `Agreement settlement (${agreement.title})`,
      });

      validatedLines = await validateTransactionLines(workspaceId, txLines, access);
    }

    const unsettledLogIds = unsettledRaw.map((l) => l.id);
    let transactionId: string | null = null;

    if (input.netPaidAmount.greaterThan(ZERO)) {
      const settlementTx = await tx.transaction.create({
        data: {
          workspaceId,
          kind: "SETTLEMENT",
          status: "POSTED",
          totalAmount: input.netPaidAmount,
          occurredAt: new Date(),
          title: `Settlement — ${agreement.party.name}`,
          notes: input.notes?.trim() || agreement.title,
          partyId: agreement.partyId,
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
      transactionId = settlementTx.id;
    }

    const settlement = await tx.settlement.create({
      data: {
        workspaceId,
        agreementId,
        partyId: agreement.partyId,
        periodStart: lastSettlement ? lastSettlement.settledAt : null,
        periodEnd: new Date(),
        approvedLogsTotal,
        kharchaDeducted: kharchaGiven,
        netPaidAmount: input.netPaidAmount,
        direction: input.direction,
        transactionId,
        notes: input.notes?.trim() || null,
        settledByUserId: access.userId,
      },
    });

    if (unsettledLogIds.length > 0) {
      await tx.workLog.updateMany({
        where: { id: { in: unsettledLogIds }, settlementId: null },
        data: {
          status: "SETTLED",
          settlementId: settlement.id,
        },
      });
    }

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "AGREEMENT_SETTLED",
        entityType: "Settlement",
        entityId: settlement.id,
        metadata: {
          agreementId,
          partyId: agreement.partyId,
          netPaidAmount: formatDecimal(input.netPaidAmount),
          direction: input.direction,
          settledLogsCount: unsettledLogIds.length,
          transactionId,
        },
      },
      tx
    );

    return {
      id: settlement.id,
      agreementId: settlement.agreementId,
      partyId: settlement.partyId,
      approvedLogsTotal: formatDecimal(settlement.approvedLogsTotal),
      kharchaDeducted: formatDecimal(settlement.kharchaDeducted),
      netPaidAmount: formatDecimal(settlement.netPaidAmount),
      direction: settlement.direction,
      transactionId: settlement.transactionId,
      settledLogsCount: unsettledLogIds.length,
      settledAt: settlement.settledAt.toISOString(),
    };
  });
}

export async function getContributorSummary(
  workspaceId: string,
  userId: string
): Promise<ContributorSummaryData> {
  const scope: ViewerScope = {
    userId,
    isCustodianScoped: false,
    isContributorScoped: true,
  };

  const [agreements, partyBalances, recentRaw, activeUnits] = await Promise.all([
    listAgreementSummaries(workspaceId, scope),
    getPartyBalances(workspaceId, scope),
    db.workLog.findMany({
      where: {
        workspaceId,
        OR: [
          { submittedByUserId: userId },
          { party: { linkedUserId: userId } },
        ],
      },
      include: WORK_LOG_INCLUDE,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: 12,
    }),
    db.unit.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        status: { in: ["IN_PROGRESS", "READY", "BOOKED"] },
        mode: { not: "RAW_MATERIAL" },
      },
      select: { id: true, code: true, title: true },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const linkedParty = partyBalances[0] ?? null;

  const kharchaAgg = linkedParty
    ? await db.transaction.aggregate({
        where: {
          workspaceId,
          partyId: linkedParty.id,
          kind: "ADVANCE_KHARCHA",
          status: "POSTED",
          reversesTransactionId: null,
        },
        _sum: { totalAmount: true },
      })
    : null;

  const approvedEarnings = agreements.reduce(
    (sum, a) => sum.plus(new Prisma.Decimal(a.unsettledApprovedTotal)),
    ZERO
  );

  const recentLogs = await attachPhotosToWorkLogs(workspaceId, recentRaw);

  return {
    partyId: linkedParty?.id ?? null,
    partyName: linkedParty?.name ?? null,
    agreements,
    approvedEarnings: formatDecimal(approvedEarnings),
    kharchaTaken: formatDecimal(kharchaAgg?._sum.totalAmount ?? ZERO),
    netPendingBalance: linkedParty?.currentBalance ?? "0.00",
    recentLogs,
    availableUnits: activeUnits,
  };
}
