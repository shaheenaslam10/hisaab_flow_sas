import { Prisma, type TransactionKind } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { formatDecimal } from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import type {
  KhattaEntryDTO,
  KhattaSettlementDTO,
  PartyStatementDTO,
} from "@/lib/khatta-types";

const ZERO = new Prisma.Decimal(0);

export interface RawKhattaLine {
  id: string;
  transactionId: string;
  occurredAt: Date;
  title: string;
  kind: TransactionKind;
  lineNote: string | null;
  unitCode: string | null;
  amountDelta: Prisma.Decimal;
}

/**
 * Pure Decimal running-balance calculator for Party Khatta statements.
 * Convention:
 *  - positive amountDelta => Debit (increases receivable / what party owes workspace)
 *  - negative amountDelta => Credit (increases payable / what workspace owes party)
 */
export function computePartyStatementEntries(
  openingBalanceBeforeRange: Prisma.Decimal,
  lines: RawKhattaLine[]
): {
  entries: KhattaEntryDTO[];
  totalDebits: Prisma.Decimal;
  totalCredits: Prisma.Decimal;
  closingBalance: Prisma.Decimal;
} {
  let running = openingBalanceBeforeRange;
  let totalDebits = ZERO;
  let totalCredits = ZERO;

  const entries: KhattaEntryDTO[] = lines.map((line) => {
    running = running.plus(line.amountDelta);
    const isDebit = line.amountDelta.greaterThan(ZERO);
    const debit = isDebit ? line.amountDelta : ZERO;
    const credit = isDebit ? ZERO : line.amountDelta.abs();

    totalDebits = totalDebits.plus(debit);
    totalCredits = totalCredits.plus(credit);

    return {
      id: line.id,
      transactionId: line.transactionId,
      occurredAt: line.occurredAt.toISOString(),
      title: line.title,
      kind: line.kind,
      lineNote: line.lineNote,
      unitCode: line.unitCode,
      debit: formatDecimal(debit),
      credit: formatDecimal(credit),
      runningBalance: formatDecimal(running),
    };
  });

  return {
    entries,
    totalDebits,
    totalCredits,
    closingBalance: running,
  };
}

export async function getPartyStatement(
  access: WorkspaceAccessContext,
  partyId: string,
  range: { from?: Date | null; to?: Date | null }
): Promise<PartyStatementDTO> {
  if (access.isCustodianScoped) {
    throw new ApiError(
      403,
      "INSUFFICIENT_PERMISSIONS",
      "Custodians do not have access to party khatta statements"
    );
  }

  const workspaceId = access.workspace.id;
  const party = await db.party.findFirst({
    where: { id: partyId, workspaceId, deletedAt: null },
    select: {
      id: true,
      name: true,
      phone: true,
      type: true,
      notes: true,
      linkedUserId: true,
      openingBalance: true,
    },
  });

  if (!party) {
    throw new ApiError(404, "PARTY_NOT_FOUND", "Party not found in this workspace");
  }

  if (access.isContributorScoped && party.linkedUserId !== access.userId) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Contributors can only view their own khatta statement"
    );
  }

  const postedTxBase: Prisma.TransactionWhereInput = {
    workspaceId,
    status: "POSTED",
    reversesTransactionId: null,
  };

  const occurredAtFilter: Prisma.DateTimeFilter = {};
  if (range.from) occurredAtFilter.gte = range.from;
  if (range.to) occurredAtFilter.lte = range.to;

  const hasRangeFilter = Boolean(range.from || range.to);

  const [priorAgg, rangeLines, settlements] = await Promise.all([
    range.from
      ? db.transactionLine.aggregate({
          where: {
            partyId: party.id,
            transaction: {
              ...postedTxBase,
              occurredAt: { lt: range.from },
            },
          },
          _sum: { amountDelta: true },
        })
      : Promise.resolve({ _sum: { amountDelta: ZERO } }),
    db.transactionLine.findMany({
      where: {
        partyId: party.id,
        transaction: {
          ...postedTxBase,
          ...(hasRangeFilter ? { occurredAt: occurredAtFilter } : {}),
        },
      },
      include: {
        transaction: {
          select: {
            id: true,
            occurredAt: true,
            createdAt: true,
            title: true,
            kind: true,
            unitCosts: {
              select: { unit: { select: { code: true } } },
              take: 1,
            },
            approvedWorkLogs: {
              select: { unit: { select: { code: true } } },
              take: 1,
            },
          },
        },
      },
      orderBy: [
        { transaction: { occurredAt: "asc" } },
        { transaction: { createdAt: "asc" } },
        { id: "asc" },
      ],
    }),
    db.settlement.findMany({
      where: { workspaceId, partyId: party.id },
      include: {
        agreement: { select: { title: true } },
      },
      orderBy: { settledAt: "desc" },
      take: 10,
    }),
  ]);

  const openingBalanceBeforeRange = party.openingBalance.plus(
    priorAgg._sum.amountDelta ?? ZERO
  );

  const rawLines: RawKhattaLine[] = rangeLines.map((row) => {
    const unitCode =
      row.transaction.unitCosts[0]?.unit.code ??
      row.transaction.approvedWorkLogs[0]?.unit?.code ??
      null;

    return {
      id: row.id,
      transactionId: row.transaction.id,
      occurredAt: row.transaction.occurredAt,
      title: row.transaction.title,
      kind: row.transaction.kind,
      lineNote: row.lineNote,
      unitCode,
      amountDelta: row.amountDelta,
    };
  });

  const computed = computePartyStatementEntries(
    openingBalanceBeforeRange,
    rawLines
  );

  const recentSettlements: KhattaSettlementDTO[] = settlements.map((s) => ({
    id: s.id,
    agreementId: s.agreementId,
    agreementTitle: s.agreement.title,
    settledAt: s.settledAt.toISOString(),
    approvedLogsTotal: formatDecimal(s.approvedLogsTotal),
    kharchaDeducted: formatDecimal(s.kharchaDeducted),
    netPaidAmount: formatDecimal(s.netPaidAmount),
    direction: s.direction,
    notes: s.notes,
  }));

  return {
    workspaceName: access.workspace.name,
    currency: access.workspace.currency,
    from: range.from ? range.from.toISOString() : null,
    to: range.to ? range.to.toISOString() : null,
    party: {
      id: party.id,
      name: party.name,
      phone: party.phone,
      type: party.type,
      notes: party.notes,
    },
    openingBalanceBeforeRange: formatDecimal(openingBalanceBeforeRange),
    totalDebits: formatDecimal(computed.totalDebits),
    totalCredits: formatDecimal(computed.totalCredits),
    closingBalance: formatDecimal(computed.closingBalance),
    entries: computed.entries,
    recentSettlements,
  };
}
