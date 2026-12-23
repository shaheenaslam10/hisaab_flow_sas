import {
  Prisma,
  type AssetEventType,
  type ScheduleCadence,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatDecimal,
  validateTransactionLines,
  type TransactionLineInput,
} from "@/lib/ledger";
import { getPktStartOfDay } from "@/lib/pkt-time";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import type {
  AssetEventItem,
  AssetLeaseDetailItem,
  AssetLeaseItem,
  ScheduleItem,
  VehicleLinkedAgreementItem,
  VehiclePnlSummary,
} from "@/lib/plan-types";

const ZERO = new Prisma.Decimal(0);
const DAY_MS = 24 * 60 * 60 * 1000;

export function advanceDueDate(
  currentDue: Date,
  cadence: ScheduleCadence,
  intervalDays?: number | null,
  referenceNow: Date = new Date()
): Date {
  const base = currentDue > referenceNow ? new Date(currentDue) : new Date(referenceNow);

  switch (cadence) {
    case "DAILY":
      base.setDate(base.getDate() + 1);
      return base;
    case "WEEKLY":
      base.setDate(base.getDate() + 7);
      return base;
    case "MONTHLY":
      base.setMonth(base.getMonth() + 1);
      return base;
    case "YEARLY":
      base.setFullYear(base.getFullYear() + 1);
      return base;
    case "CUSTOM_DAYS": {
      const days = Math.max(1, intervalDays ?? 7);
      base.setDate(base.getDate() + days);
      return base;
    }
  }
}

export const SCHEDULE_INCLUDE = {
  defaultWallet: { select: { id: true, name: true } },
  toWallet: { select: { id: true, name: true } },
  defaultCategory: { select: { id: true, name: true } },
  defaultParty: { select: { id: true, name: true } },
  assetLease: { select: { id: true, name: true } },
} satisfies Prisma.RecurringScheduleInclude;

type ScheduleWithRefs = Prisma.RecurringScheduleGetPayload<{
  include: typeof SCHEDULE_INCLUDE;
}>;

export function serializeSchedule(
  s: ScheduleWithRefs,
  now: Date = new Date()
): ScheduleItem {
  const isSnoozed = Boolean(s.snoozedUntil && s.snoozedUntil > now);
  const leadCutoff = new Date(now.getTime() + s.reminderLeadDays * DAY_MS);
  const startOfToday = getPktStartOfDay(now);
  const isDue = s.isActive && !isSnoozed && s.nextDueAt <= leadCutoff;
  const isOverdue = s.isActive && !isSnoozed && s.nextDueAt < startOfToday;
  const overdueDays = isOverdue
    ? Math.max(1, Math.ceil((startOfToday.getTime() - s.nextDueAt.getTime()) / DAY_MS))
    : 0;

  return {
    id: s.id,
    workspaceId: s.workspaceId,
    title: s.title,
    kind: s.kind,
    cadence: s.cadence,
    intervalDays: s.intervalDays,
    estimatedAmount: formatDecimal(s.estimatedAmount),
    isFlexibleEstimate: s.isFlexibleEstimate,
    defaultWalletId: s.defaultWalletId,
    defaultWalletName: s.defaultWallet?.name ?? null,
    toWalletId: s.toWalletId,
    toWalletName: s.toWallet?.name ?? null,
    defaultCategoryId: s.defaultCategoryId,
    defaultCategoryName: s.defaultCategory?.name ?? null,
    defaultPartyId: s.defaultPartyId,
    defaultPartyName: s.defaultParty?.name ?? null,
    assetLeaseId: s.assetLeaseId,
    assetLeaseName: s.assetLease?.name ?? null,
    nextDueAt: s.nextDueAt.toISOString(),
    lastConfirmedAt: s.lastConfirmedAt ? s.lastConfirmedAt.toISOString() : null,
    snoozedUntil: s.snoozedUntil ? s.snoozedUntil.toISOString() : null,
    reminderLeadDays: s.reminderLeadDays,
    notes: s.notes,
    isActive: s.isActive,
    isDue,
    isOverdue,
    overdueDays,
    isSnoozed,
  };
}

export async function listWorkspaceSchedules(
  workspaceId: string
): Promise<ScheduleItem[]> {
  const rows = await db.recurringSchedule.findMany({
    where: { workspaceId, deletedAt: null },
    include: SCHEDULE_INCLUDE,
    orderBy: [{ isActive: "desc" }, { nextDueAt: "asc" }],
  });
  const now = new Date();
  return rows.map((r) => serializeSchedule(r, now));
}

export async function confirmSchedule(
  access: WorkspaceAccessContext,
  scheduleId: string,
  input: {
    actualAmount?: Prisma.Decimal;
    walletId?: string | null;
    toWalletId?: string | null;
    occurredAt?: Date;
    notes?: string | null;
  }
) {
  const workspaceId = access.workspace.id;
  const schedule = await db.recurringSchedule.findFirst({
    where: { id: scheduleId, workspaceId, deletedAt: null },
    include: SCHEDULE_INCLUDE,
  });

  if (!schedule) {
    throw new ApiError(404, "SCHEDULE_NOT_FOUND", "Recurring schedule not found");
  }

  const amount = input.actualAmount ?? schedule.estimatedAmount;
  if (amount.lessThanOrEqualTo(ZERO)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Confirmed amount must be greater than 0");
  }

  let fromWalletId = input.walletId ?? schedule.defaultWalletId ?? null;
  const toWalletId = input.toWalletId ?? schedule.toWalletId ?? null;

  if (!fromWalletId) {
    const fallbackWallet = await db.wallet.findFirst({
      where: {
        workspaceId,
        isActive: true,
        deletedAt: null,
        isExternalCustodian: false,
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    fromWalletId = fallbackWallet?.id ?? null;
  }

  const lines: TransactionLineInput[] = [];
  if (schedule.kind === "TRANSFER") {
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
      throw new ApiError(
        400,
        "WALLETS_REQUIRED",
        "Transfer schedules require distinct source and destination wallets"
      );
    }
    lines.push(
      {
        walletId: fromWalletId,
        amountDelta: amount.neg().toFixed(2),
        lineNote: `${schedule.title} (out)`,
      },
      {
        walletId: toWalletId,
        amountDelta: amount.toFixed(2),
        lineNote: `${schedule.title} (in)`,
      }
    );
  } else if (fromWalletId) {
    lines.push({
      walletId: fromWalletId,
      amountDelta: (schedule.kind === "INCOME" ? amount : amount.neg()).toFixed(2),
      lineNote: schedule.title,
    });
  } else if (schedule.defaultPartyId) {
    lines.push({
      partyId: schedule.defaultPartyId,
      amountDelta: (schedule.kind === "INCOME" ? amount : amount.neg()).toFixed(2),
      lineNote: schedule.title,
    });
  } else {
    throw new ApiError(
      400,
      "WALLET_REQUIRED",
      "Create or select a wallet before confirming this schedule"
    );
  }

  const validatedLines = await validateTransactionLines(
    workspaceId,
    lines,
    access
  );

  const now = new Date();
  const occurredAt = input.occurredAt ?? now;
  const nextDueAt = advanceDueDate(
    schedule.nextDueAt,
    schedule.cadence,
    schedule.intervalDays,
    now
  );

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`RecurringSchedule\` WHERE id = ${scheduleId} FOR UPDATE`;

    const lockedSchedule = await tx.recurringSchedule.findFirst({
      where: { id: scheduleId, workspaceId, deletedAt: null },
      select: { id: true, isActive: true, lastConfirmedAt: true },
    });

    if (!lockedSchedule || !lockedSchedule.isActive) {
      throw new ApiError(404, "SCHEDULE_NOT_FOUND", "Active recurring schedule not found");
    }

    if (
      lockedSchedule.lastConfirmedAt &&
      now.getTime() - lockedSchedule.lastConfirmedAt.getTime() < 5000
    ) {
      throw new ApiError(
        409,
        "ALREADY_CONFIRMED",
        "This schedule was just confirmed. Refresh to view the updated due date."
      );
    }

    const createdTx = await tx.transaction.create({
      data: {
        workspaceId,
        kind: schedule.kind,
        status: "POSTED",
        totalAmount: amount,
        occurredAt,
        title: schedule.title,
        notes: input.notes?.trim() || schedule.notes || "Confirmed recurring schedule",
        categoryId: schedule.defaultCategoryId,
        partyId: schedule.defaultPartyId,
        createdByUserId: access.userId,
        approvedByUserId: access.userId,
        approvedAt: now,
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

    if (schedule.assetLeaseId && schedule.kind === "EXPENSE") {
      await tx.assetEvent.create({
        data: {
          workspaceId,
          assetLeaseId: schedule.assetLeaseId,
          eventType: "RENT_PAYMENT",
          title: schedule.title,
          amount,
          occurredAt,
          walletId: fromWalletId,
          partyId: schedule.defaultPartyId,
          transactionId: createdTx.id,
          createdByUserId: access.userId,
        },
      });
    }

    const updated = await tx.recurringSchedule.update({
      where: { id: schedule.id },
      data: {
        lastConfirmedAt: now,
        nextDueAt,
        snoozedUntil: null,
      },
      include: SCHEDULE_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "SCHEDULE_CONFIRMED",
        entityType: "RecurringSchedule",
        entityId: schedule.id,
        metadata: {
          title: schedule.title,
          amount: formatDecimal(amount),
          transactionId: createdTx.id,
          nextDueAt: nextDueAt.toISOString(),
        },
      },
      tx
    );

    return {
      schedule: serializeSchedule(updated, now),
      transactionId: createdTx.id,
    };
  });
}

export async function snoozeSchedule(
  access: WorkspaceAccessContext,
  scheduleId: string,
  action: "SNOOZE_1D" | "SNOOZE_3D" | "SKIP_CYCLE"
): Promise<ScheduleItem> {
  const workspaceId = access.workspace.id;
  const schedule = await db.recurringSchedule.findFirst({
    where: { id: scheduleId, workspaceId, deletedAt: null },
  });

  if (!schedule) {
    throw new ApiError(404, "SCHEDULE_NOT_FOUND", "Recurring schedule not found");
  }

  const now = new Date();
  let nextDueAt = schedule.nextDueAt;
  let snoozedUntil: Date | null = null;

  if (action === "SNOOZE_1D") {
    snoozedUntil = new Date(now.getTime() + DAY_MS);
  } else if (action === "SNOOZE_3D") {
    snoozedUntil = new Date(now.getTime() + 3 * DAY_MS);
  } else {
    nextDueAt = advanceDueDate(
      schedule.nextDueAt,
      schedule.cadence,
      schedule.intervalDays,
      now
    );
    snoozedUntil = null;
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.recurringSchedule.update({
      where: { id: schedule.id },
      data: { nextDueAt, snoozedUntil },
      include: SCHEDULE_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: action === "SKIP_CYCLE" ? "SCHEDULE_SKIPPED" : "SCHEDULE_SNOOZED",
        entityType: "RecurringSchedule",
        entityId: schedule.id,
        metadata: {
          action,
          nextDueAt: nextDueAt.toISOString(),
          snoozedUntil: snoozedUntil ? snoozedUntil.toISOString() : null,
        },
      },
      tx
    );

    return row;
  });

  return serializeSchedule(updated, now);
}

const ASSET_LIST_INCLUDE = {
  landlordParty: { select: { id: true, name: true } },
  assignedParty: { select: { id: true, name: true } },
  events: { select: { amount: true, transactionId: true } },
} satisfies Prisma.AssetLeaseInclude;

type AssetListRow = Prisma.AssetLeaseGetPayload<{
  include: typeof ASSET_LIST_INCLUDE;
}>;

async function findVoidedTransactionIds(
  workspaceId: string,
  txIds: Array<string | null>
): Promise<Set<string>> {
  const ids = Array.from(new Set(txIds.filter((id): id is string => Boolean(id))));
  if (ids.length === 0) return new Set();
  const rows = await db.transaction.findMany({
    where: {
      workspaceId,
      id: { in: ids },
      status: "VOIDED",
    },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

export function serializeAssetSummary(
  asset: AssetListRow,
  now: Date = new Date(),
  voidedTxIds?: Set<string>
): AssetLeaseItem {
  const activeEvents = voidedTxIds
    ? asset.events.filter(
        (ev) => !ev.transactionId || !voidedTxIds.has(ev.transactionId)
      )
    : asset.events;
  const totalUpkeep = activeEvents.reduce(
    (sum, ev) => sum.plus(ev.amount),
    ZERO
  );
  const dueCutoff = new Date(now.getTime() + 14 * DAY_MS);

  return {
    id: asset.id,
    workspaceId: asset.workspaceId,
    name: asset.name,
    assetType: asset.assetType,
    depositAmount: formatDecimal(asset.depositAmount),
    depositLabel: asset.depositLabel,
    monthlyRent: asset.monthlyRent ? formatDecimal(asset.monthlyRent) : null,
    landlordPartyId: asset.landlordPartyId,
    landlordPartyName: asset.landlordParty?.name ?? null,
    assignedPartyId: asset.assignedPartyId,
    assignedPartyName: asset.assignedParty?.name ?? null,
    maintenanceCycleMonths: asset.maintenanceCycleMonths,
    nextMaintenanceDueAt: asset.nextMaintenanceDueAt
      ? asset.nextMaintenanceDueAt.toISOString()
      : null,
    leaseRenewalDueAt: asset.leaseRenewalDueAt
      ? asset.leaseRenewalDueAt.toISOString()
      : null,
    notes: asset.notes,
    isActive: asset.isActive,
    eventCount: activeEvents.length,
    totalUpkeepSpent: formatDecimal(totalUpkeep),
    isMaintenanceDueSoon: Boolean(
      asset.nextMaintenanceDueAt && asset.nextMaintenanceDueAt <= dueCutoff
    ),
    isRenewalDueSoon: Boolean(
      asset.leaseRenewalDueAt && asset.leaseRenewalDueAt <= dueCutoff
    ),
  };
}

export async function listWorkspaceAssets(
  workspaceId: string
): Promise<AssetLeaseItem[]> {
  const rows = await db.assetLease.findMany({
    where: { workspaceId, deletedAt: null },
    include: ASSET_LIST_INCLUDE,
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });
  const voidedTxIds = await findVoidedTransactionIds(
    workspaceId,
    rows.flatMap((r) => r.events.map((e) => e.transactionId))
  );
  const now = new Date();
  return rows.map((r) => serializeAssetSummary(r, now, voidedTxIds));
}

/**
 * Pure Decimal math helper computing Per-Vehicle P&L:
 * Approved/Settled Driver Profit/Income (linked agreements)
 *   - Operational Fuel/Repair/Maintenance Asset Events (excluding capital deposit)
 *   = Net Vehicle Profit
 */
export function calculateVehiclePnl(
  logs: Array<{
    agreementId: string;
    direction: "WORKSPACE_OWES_PARTY" | "PARTY_OWES_WORKSPACE";
    payableAmount: Prisma.Decimal;
  }>,
  events: Array<{
    eventType: AssetEventType;
    amount: Prisma.Decimal;
  }>,
  agreementsMeta: Array<{
    id: string;
    title: string;
    partyName: string;
    settlementCycle: string;
    rateType: string;
  }>
): VehiclePnlSummary {
  const byAgreement = new Map<
    string,
    { count: number; netIncome: Prisma.Decimal }
  >();
  let driverIncomeTotal = ZERO;

  for (const log of logs) {
    const signed =
      log.direction === "PARTY_OWES_WORKSPACE"
        ? log.payableAmount
        : log.payableAmount.neg();
    driverIncomeTotal = driverIncomeTotal.plus(signed);
    const curr = byAgreement.get(log.agreementId) ?? {
      count: 0,
      netIncome: ZERO,
    };
    curr.count += 1;
    curr.netIncome = curr.netIncome.plus(signed);
    byAgreement.set(log.agreementId, curr);
  }

  let vehicleExpenseTotal = ZERO;
  for (const ev of events) {
    // Capital purchase / pagri deposit is NOT an operating expense
    if (ev.eventType === "PAGRI_DEPOSIT") continue;
    vehicleExpenseTotal = vehicleExpenseTotal.plus(ev.amount);
  }

  const netVehicleProfit = driverIncomeTotal.minus(vehicleExpenseTotal);

  const linkedAgreements: VehicleLinkedAgreementItem[] = agreementsMeta.map(
    (ag) => {
      const stat = byAgreement.get(ag.id);
      return {
        agreementId: ag.id,
        title: ag.title,
        partyName: ag.partyName,
        settlementCycle: ag.settlementCycle,
        rateType: ag.rateType,
        approvedLogCount: stat?.count ?? 0,
        driverIncome: formatDecimal(stat?.netIncome ?? ZERO),
      };
    }
  );

  return {
    driverIncomeTotal: formatDecimal(driverIncomeTotal),
    vehicleExpenseTotal: formatDecimal(vehicleExpenseTotal),
    netVehicleProfit: formatDecimal(netVehicleProfit),
    linkedAgreements,
  };
}

export async function getAssetDetail(
  workspaceId: string,
  assetId: string
): Promise<AssetLeaseDetailItem> {
  const asset = await db.assetLease.findFirst({
    where: { id: assetId, workspaceId, deletedAt: null },
    include: {
      landlordParty: { select: { id: true, name: true } },
      assignedParty: { select: { id: true, name: true } },
      events: {
        include: {
          wallet: { select: { id: true, name: true } },
          party: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      },
      agreements: {
        where: { deletedAt: null },
        include: {
          party: { select: { id: true, name: true } },
          workLogs: {
            where: { status: { in: ["APPROVED", "SETTLED"] } },
            select: {
              agreementId: true,
              direction: true,
              payableAmount: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!asset) {
    throw new ApiError(404, "ASSET_NOT_FOUND", "Asset or lease not found");
  }

  const eventIds = asset.events.map((e) => e.id);
  const [attachments, voidedTxIds] = await Promise.all([
    eventIds.length > 0
      ? db.attachment.findMany({
          where: {
            workspaceId,
            entityType: "ASSET_EVENT",
            entityId: { in: eventIds },
          },
          orderBy: { createdAt: "asc" },
          select: { entityId: true, url: true },
        })
      : Promise.resolve([]),
    findVoidedTransactionIds(
      workspaceId,
      asset.events.map((e) => e.transactionId)
    ),
  ]);

  const photosByEvent = new Map<string, string[]>();
  for (const att of attachments) {
    const list = photosByEvent.get(att.entityId) ?? [];
    list.push(att.url);
    photosByEvent.set(att.entityId, list);
  }

  const activeAssetEvents = asset.events.filter(
    (ev) => !ev.transactionId || !voidedTxIds.has(ev.transactionId)
  );

  const summary = serializeAssetSummary(asset, new Date(), voidedTxIds);
  const events: AssetEventItem[] = activeAssetEvents.map((ev) => ({
    id: ev.id,
    workspaceId: ev.workspaceId,
    assetLeaseId: ev.assetLeaseId,
    eventType: ev.eventType,
    title: ev.title,
    amount: formatDecimal(ev.amount),
    occurredAt: ev.occurredAt.toISOString(),
    walletId: ev.walletId,
    walletName: ev.wallet?.name ?? null,
    partyId: ev.partyId,
    partyName: ev.party?.name ?? null,
    transactionId: ev.transactionId,
    notes: ev.notes,
    createdByName: ev.createdBy.name,
    photoUrls: photosByEvent.get(ev.id) ?? [],
  }));

  const vehiclePnl =
    asset.assetType === "VEHICLE"
      ? calculateVehiclePnl(
          asset.agreements.flatMap((ag) => ag.workLogs),
          activeAssetEvents.map((ev) => ({
            eventType: ev.eventType,
            amount: ev.amount,
          })),
          asset.agreements.map((ag) => ({
            id: ag.id,
            title: ag.title,
            partyName: ag.party.name,
            settlementCycle: ag.settlementCycle,
            rateType: ag.rateType,
          }))
        )
      : null;

  return {
    ...summary,
    events,
    vehiclePnl,
  };
}

export async function recordAssetEvent(
  access: WorkspaceAccessContext,
  assetLeaseId: string,
  input: {
    eventType: AssetEventType;
    title: string;
    amount: Prisma.Decimal;
    occurredAt?: Date;
    walletId?: string | null;
    partyId?: string | null;
    notes?: string | null;
    attachmentId?: string;
  }
) {
  const workspaceId = access.workspace.id;
  const asset = await db.assetLease.findFirst({
    where: { id: assetLeaseId, workspaceId, deletedAt: null },
  });

  if (!asset) {
    throw new ApiError(404, "ASSET_NOT_FOUND", "Asset or lease not found");
  }

  if (input.amount.lessThan(ZERO)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Event amount cannot be negative");
  }

  // Always verify referenced walletId / partyId belong to this workspace (even when amount === 0)
  if (input.walletId) {
    const validWallet = await db.wallet.findFirst({
      where: {
        id: input.walletId,
        workspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!validWallet) {
      throw new ApiError(
        400,
        "WALLET_NOT_FOUND",
        "Selected wallet does not belong to this workspace"
      );
    }
  }
  if (input.partyId) {
    const validParty = await db.party.findFirst({
      where: {
        id: input.partyId,
        workspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!validParty) {
      throw new ApiError(
        400,
        "PARTY_NOT_FOUND",
        "Selected party does not belong to this workspace"
      );
    }
  }

  const occurredAt = input.occurredAt ?? new Date();
  let validatedLines: Awaited<ReturnType<typeof validateTransactionLines>> = [];

  if (input.amount.greaterThan(ZERO) && (input.walletId || input.partyId)) {
    const lines: TransactionLineInput[] = [];
    if (input.walletId) {
      lines.push({
        walletId: input.walletId,
        amountDelta: input.amount.neg().toFixed(2),
        lineNote: `${asset.name}: ${input.title}`,
      });
    } else if (input.partyId) {
      lines.push({
        partyId: input.partyId,
        amountDelta: input.amount.neg().toFixed(2),
        lineNote: `${asset.name}: ${input.title} (payable)`,
      });
    }
    validatedLines = await validateTransactionLines(workspaceId, lines, access);
  }

  return db.$transaction(async (tx) => {
    let transactionId: string | null = null;

    if (validatedLines.length > 0) {
      const createdTx = await tx.transaction.create({
        data: {
          workspaceId,
          kind: "EXPENSE",
          status: "POSTED",
          totalAmount: input.amount,
          occurredAt,
          title: `${asset.name} — ${input.title}`,
          notes: input.notes?.trim() || `Asset event (${input.eventType})`,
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
      transactionId = createdTx.id;
    }

    const event = await tx.assetEvent.create({
      data: {
        workspaceId,
        assetLeaseId: asset.id,
        eventType: input.eventType,
        title: input.title,
        amount: input.amount,
        occurredAt,
        walletId: input.walletId ?? null,
        partyId: input.partyId ?? null,
        transactionId,
        notes: input.notes?.trim() || null,
        createdByUserId: access.userId,
      },
      include: {
        wallet: { select: { id: true, name: true } },
        party: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    if (input.eventType === "MAINTENANCE" && asset.maintenanceCycleMonths) {
      const nextMaint = new Date(occurredAt);
      nextMaint.setMonth(nextMaint.getMonth() + asset.maintenanceCycleMonths);
      await tx.assetLease.update({
        where: { id: asset.id },
        data: { nextMaintenanceDueAt: nextMaint },
      });
    }

    if (input.attachmentId) {
      await tx.attachment.updateMany({
        where: { id: input.attachmentId, workspaceId },
        data: { entityType: "ASSET_EVENT", entityId: event.id },
      });
    }

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "ASSET_EVENT_RECORDED",
        entityType: "AssetEvent",
        entityId: event.id,
        metadata: {
          assetLeaseId: asset.id,
          eventType: input.eventType,
          amount: formatDecimal(input.amount),
          transactionId,
        },
      },
      tx
    );

    return {
      id: event.id,
      workspaceId: event.workspaceId,
      assetLeaseId: event.assetLeaseId,
      eventType: event.eventType,
      title: event.title,
      amount: formatDecimal(event.amount),
      occurredAt: event.occurredAt.toISOString(),
      walletId: event.walletId,
      walletName: event.wallet?.name ?? null,
      partyId: event.partyId,
      partyName: event.party?.name ?? null,
      transactionId: event.transactionId,
      notes: event.notes,
      createdByName: event.createdBy.name,
      photoUrls: [],
    } satisfies AssetEventItem;
  });
}
