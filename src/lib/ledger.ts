import {
  Prisma,
  type PartyType,
  type TransactionKind,
  type TransactionStatus,
  type WalletType,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  requireWorkspaceRole,
  type WorkspaceAccessContext,
} from "@/lib/rbac";

const ZERO = new Prisma.Decimal(0);
const MAX_MONEY_AMOUNT = new Prisma.Decimal("999999999999.99");

export interface ViewerScope {
  userId: string;
  isCustodianScoped: boolean;
  isContributorScoped: boolean;
}

export interface WalletBalanceDTO {
  id: string;
  workspaceId: string;
  ownerUserId: string | null;
  ownerName: string | null;
  name: string;
  type: WalletType;
  isExternalCustodian: boolean;
  openingBalance: string;
  currentBalance: string;
  isActive: boolean;
}

export interface PartyBalanceDTO {
  id: string;
  workspaceId: string;
  linkedUserId: string | null;
  name: string;
  phone: string | null;
  type: PartyType;
  openingBalance: string;
  currentBalance: string;
  notes: string | null;
  isActive: boolean;
}

export interface OwesItemDTO {
  id: string;
  source: "PARTY" | "CUSTODIAN_WALLET";
  name: string;
  subtitle: string;
  partyType?: PartyType;
  amount: string; // Always positive magnitude
}

export interface WhoOwesWhomDTO {
  toReceiveTotal: string;
  toPayTotal: string;
  netPosition: string;
  receivables: OwesItemDTO[];
  payables: OwesItemDTO[];
}

export interface TransactionLineDTO {
  id: string;
  walletId: string | null;
  walletName: string | null;
  partyId: string | null;
  partyName: string | null;
  amountDelta: string;
  lineNote: string | null;
}

export interface TransactionDTO {
  id: string;
  workspaceId: string;
  kind: TransactionKind;
  status: TransactionStatus;
  totalAmount: string;
  occurredAt: string;
  title: string;
  notes: string | null;
  categoryId: string | null;
  categoryName: string | null;
  partyId: string | null;
  partyName: string | null;
  createdByUserId: string;
  createdByName: string;
  approvedByUserId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  reversesTransactionId: string | null;
  linkedWorkspaceTransferId: string | null;
  isReversed: boolean;
  lines: TransactionLineDTO[];
}

export function toDecimal(
  value: string | number | Prisma.Decimal,
  maxDecimalPlaces = 2
): Prisma.Decimal {
  try {
    const dec = new Prisma.Decimal(value);
    if (!dec.isFinite()) {
      throw new ApiError(400, "INVALID_AMOUNT", "Amount must be a finite number");
    }
    if (dec.abs().greaterThan(MAX_MONEY_AMOUNT)) {
      throw new ApiError(
        400,
        "AMOUNT_OUT_OF_RANGE",
        "Amount exceeds maximum allowed ledger precision"
      );
    }
    if (dec.decimalPlaces() > maxDecimalPlaces) {
      throw new ApiError(
        400,
        "INVALID_PRECISION",
        `Amount can have at most ${maxDecimalPlaces} decimal places`
      );
    }
    return dec;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "INVALID_AMOUNT", "Invalid monetary amount");
  }
}

export function toQuantityDecimal(
  value: string | number | Prisma.Decimal
): Prisma.Decimal {
  return toDecimal(value, 3);
}

export function validateTransactionBalance(
  kind: TransactionKind,
  totalAmount: Prisma.Decimal,
  lines: Array<{
    walletId: string | null;
    partyId: string | null;
    amountDelta: Prisma.Decimal;
  }>
): void {
  if (totalAmount.lessThanOrEqualTo(ZERO)) {
    throw new ApiError(
      400,
      "INVALID_AMOUNT",
      "Total transaction amount must be greater than 0"
    );
  }

  if (lines.length === 0) {
    throw new ApiError(
      400,
      "LINES_REQUIRED",
      "A transaction must have at least one wallet or party line"
    );
  }

  const walletLines = lines.filter((l) => l.walletId !== null);
  const partyLines = lines.filter((l) => l.partyId !== null);

  if (kind === "TRANSFER") {
    if (partyLines.length > 0 || walletLines.length < 2) {
      throw new ApiError(
        400,
        "INVALID_TRANSFER",
        "Transfers require at least a source wallet and destination wallet"
      );
    }
    const net = walletLines.reduce((s, l) => s.plus(l.amountDelta), ZERO);
    const inflows = walletLines
      .filter((l) => l.amountDelta.greaterThan(ZERO))
      .reduce((s, l) => s.plus(l.amountDelta), ZERO);
    if (!net.isZero() || !inflows.equals(totalAmount)) {
      throw new ApiError(
        400,
        "UNBALANCED_TRANSFER",
        "Transfer lines must balance to zero and match the total transfer amount"
      );
    }
    return;
  }

  if (kind === "INCOME") {
    if (lines.some((l) => l.amountDelta.lessThanOrEqualTo(ZERO))) {
      throw new ApiError(
        400,
        "INVALID_LINE_SIGN",
        "Income lines must be positive amounts"
      );
    }
    const sum = lines.reduce((s, l) => s.plus(l.amountDelta), ZERO);
    if (!sum.equals(totalAmount)) {
      throw new ApiError(
        400,
        "SPLIT_MISMATCH",
        `Income lines (${formatDecimal(sum)}) must equal total amount (${formatDecimal(totalAmount)})`
      );
    }
    return;
  }

  if (kind === "EXPENSE") {
    if (lines.some((l) => l.amountDelta.greaterThanOrEqualTo(ZERO))) {
      throw new ApiError(
        400,
        "INVALID_LINE_SIGN",
        "Expense lines must be negative amounts"
      );
    }
    const absSum = lines.reduce((s, l) => s.plus(l.amountDelta.abs()), ZERO);
    if (!absSum.equals(totalAmount)) {
      throw new ApiError(
        400,
        "SPLIT_MISMATCH",
        `Expense lines (${formatDecimal(absSum)}) must equal total amount (${formatDecimal(totalAmount)})`
      );
    }
    return;
  }

  if (kind === "ADVANCE_KHARCHA") {
    if (walletLines.length === 0 || partyLines.length === 0) {
      throw new ApiError(
        400,
        "INVALID_KHARCHA",
        "Kharcha entries require both a wallet outflow and a worker/driver party line"
      );
    }
    if (
      walletLines.some((l) => l.amountDelta.greaterThanOrEqualTo(ZERO)) ||
      partyLines.some((l) => l.amountDelta.lessThanOrEqualTo(ZERO))
    ) {
      throw new ApiError(
        400,
        "INVALID_LINE_SIGN",
        "Kharcha must deduct from a wallet (-) and increase party advance (+)"
      );
    }
    const walletOut = walletLines.reduce(
      (s, l) => s.plus(l.amountDelta.abs()),
      ZERO
    );
    const partyIn = partyLines.reduce((s, l) => s.plus(l.amountDelta), ZERO);
    if (!walletOut.equals(totalAmount) || !partyIn.equals(totalAmount)) {
      throw new ApiError(
        400,
        "SPLIT_MISMATCH",
        "Kharcha wallet outflow and party balance must both match total amount"
      );
    }
    return;
  }

  if (kind === "SETTLEMENT") {
    if (walletLines.length === 0 || partyLines.length === 0) {
      throw new ApiError(
        400,
        "INVALID_SETTLEMENT",
        "Settlement entries require both wallet and party lines"
      );
    }
    const walletNet = walletLines.reduce((s, l) => s.plus(l.amountDelta), ZERO);
    const partyNet = partyLines.reduce((s, l) => s.plus(l.amountDelta), ZERO);
    const allWalletSameSign =
      walletLines.every((l) => l.amountDelta.greaterThan(ZERO)) ||
      walletLines.every((l) => l.amountDelta.lessThan(ZERO));
    if (
      !allWalletSameSign ||
      !walletNet.plus(partyNet).isZero() ||
      !walletNet.abs().equals(totalAmount)
    ) {
      throw new ApiError(
        400,
        "SPLIT_MISMATCH",
        "Settlement wallet lines and party line must be equal and opposite to total amount"
      );
    }
  }
}

export function formatDecimal(value: Prisma.Decimal | null | undefined): string {
  return (value ?? ZERO).toFixed(2);
}

export function viewerScopeFromAccess(access: WorkspaceAccessContext): ViewerScope {
  return {
    userId: access.userId,
    isCustodianScoped: access.isCustodianScoped,
    isContributorScoped: access.isContributorScoped,
  };
}

/**
 * Only POSTED non-reversal transactions count in live balances.
 * When a POSTED tx is voided, its status becomes VOIDED and its inverse ADJUSTMENT
 * carries reversesTransactionId != null, so neither affects live balances while
 * preserving a complete immutable double-entry audit trail.
 */
const POSTED_BALANCE_TX_FILTER: Prisma.TransactionWhereInput = {
  status: "POSTED",
  reversesTransactionId: null,
};

export async function getWalletBalances(
  workspaceId: string,
  viewerScope: ViewerScope
): Promise<WalletBalanceDTO[]> {
  if (viewerScope.isContributorScoped) {
    return [];
  }

  const wallets = await db.wallet.findMany({
    where: {
      workspaceId,
      isActive: true,
      deletedAt: null,
      ...(viewerScope.isCustodianScoped
        ? { ownerUserId: viewerScope.userId }
        : {}),
    },
    include: {
      owner: { select: { name: true } },
    },
    orderBy: [{ isExternalCustodian: "asc" }, { createdAt: "asc" }],
  });

  if (wallets.length === 0) return [];

  const walletIds = wallets.map((w) => w.id);
  const grouped = await db.transactionLine.groupBy({
    by: ["walletId"],
    where: {
      walletId: { in: walletIds },
      transaction: {
        workspaceId,
        ...POSTED_BALANCE_TX_FILTER,
      },
    },
    _sum: { amountDelta: true },
  });

  const deltaByWallet = new Map<string, Prisma.Decimal>();
  for (const row of grouped) {
    if (row.walletId) {
      deltaByWallet.set(row.walletId, row._sum.amountDelta ?? ZERO);
    }
  }

  return wallets.map((w) => {
    const delta = deltaByWallet.get(w.id) ?? ZERO;
    const current = w.openingBalance.plus(delta);
    return {
      id: w.id,
      workspaceId: w.workspaceId,
      ownerUserId: w.ownerUserId,
      ownerName: w.owner?.name ?? null,
      name: w.name,
      type: w.type,
      isExternalCustodian: w.isExternalCustodian,
      openingBalance: formatDecimal(w.openingBalance),
      currentBalance: formatDecimal(current),
      isActive: w.isActive,
    };
  });
}

export async function getPartyBalances(
  workspaceId: string,
  viewerScope: ViewerScope,
  partyTypeFilter?: PartyType
): Promise<PartyBalanceDTO[]> {
  if (viewerScope.isCustodianScoped) {
    return [];
  }

  const parties = await db.party.findMany({
    where: {
      workspaceId,
      isActive: true,
      deletedAt: null,
      ...(partyTypeFilter ? { type: partyTypeFilter } : {}),
      ...(viewerScope.isContributorScoped
        ? { linkedUserId: viewerScope.userId }
        : {}),
    },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  if (parties.length === 0) return [];

  const partyIds = parties.map((p) => p.id);
  const grouped = await db.transactionLine.groupBy({
    by: ["partyId"],
    where: {
      partyId: { in: partyIds },
      transaction: {
        workspaceId,
        ...POSTED_BALANCE_TX_FILTER,
      },
    },
    _sum: { amountDelta: true },
  });

  const deltaByParty = new Map<string, Prisma.Decimal>();
  for (const row of grouped) {
    if (row.partyId) {
      deltaByParty.set(row.partyId, row._sum.amountDelta ?? ZERO);
    }
  }

  return parties.map((p) => {
    const delta = deltaByParty.get(p.id) ?? ZERO;
    const current = p.openingBalance.plus(delta);
    return {
      id: p.id,
      workspaceId: p.workspaceId,
      linkedUserId: p.linkedUserId,
      name: p.name,
      phone: p.phone,
      type: p.type,
      openingBalance: formatDecimal(p.openingBalance),
      currentBalance: formatDecimal(current),
      notes: p.notes,
      isActive: p.isActive,
    };
  });
}

export async function getWhoOwesWhom(
  workspaceId: string,
  viewerScope: ViewerScope
): Promise<WhoOwesWhomDTO> {
  const [wallets, parties] = await Promise.all([
    getWalletBalances(workspaceId, viewerScope),
    getPartyBalances(workspaceId, viewerScope),
  ]);

  let toReceive = ZERO;
  let toPay = ZERO;
  const receivables: Array<OwesItemDTO & { sortAmount: Prisma.Decimal }> = [];
  const payables: Array<OwesItemDTO & { sortAmount: Prisma.Decimal }> = [];

  for (const party of parties) {
    const bal = new Prisma.Decimal(party.currentBalance);
    if (bal.greaterThan(ZERO)) {
      toReceive = toReceive.plus(bal);
      receivables.push({
        id: party.id,
        source: "PARTY",
        name: party.name,
        subtitle: party.type.charAt(0) + party.type.slice(1).toLowerCase(),
        partyType: party.type,
        amount: formatDecimal(bal),
        sortAmount: bal,
      });
    } else if (bal.lessThan(ZERO)) {
      const absBal = bal.abs();
      toPay = toPay.plus(absBal);
      payables.push({
        id: party.id,
        source: "PARTY",
        name: party.name,
        subtitle: party.type.charAt(0) + party.type.slice(1).toLowerCase(),
        partyType: party.type,
        amount: formatDecimal(absBal),
        sortAmount: absBal,
      });
    }
  }

  for (const wallet of wallets) {
    if (!wallet.isExternalCustodian) continue;
    const bal = new Prisma.Decimal(wallet.currentBalance);
    if (bal.greaterThan(ZERO)) {
      toReceive = toReceive.plus(bal);
      receivables.push({
        id: wallet.id,
        source: "CUSTODIAN_WALLET",
        name: wallet.name,
        subtitle: wallet.ownerName
          ? `Custodian (${wallet.ownerName})`
          : "External Custodian",
        amount: formatDecimal(bal),
        sortAmount: bal,
      });
    } else if (bal.lessThan(ZERO)) {
      const absBal = bal.abs();
      toPay = toPay.plus(absBal);
      payables.push({
        id: wallet.id,
        source: "CUSTODIAN_WALLET",
        name: wallet.name,
        subtitle: wallet.ownerName
          ? `Owed to ${wallet.ownerName}`
          : "External Custodian",
        amount: formatDecimal(absBal),
        sortAmount: absBal,
      });
    }
  }

  receivables.sort((a, b) => b.sortAmount.comparedTo(a.sortAmount));
  payables.sort((a, b) => b.sortAmount.comparedTo(a.sortAmount));

  return {
    toReceiveTotal: formatDecimal(toReceive),
    toPayTotal: formatDecimal(toPay),
    netPosition: formatDecimal(toReceive.minus(toPay)),
    receivables: receivables.map(({ sortAmount: _s, ...item }) => {
      void _s;
      return item;
    }),
    payables: payables.map(({ sortAmount: _s, ...item }) => {
      void _s;
      return item;
    }),
  };
}

export interface TransactionLineInput {
  walletId?: string | null;
  partyId?: string | null;
  amountDelta: string | number;
  lineNote?: string | null;
}

export interface ValidatedLine {
  walletId: string | null;
  partyId: string | null;
  amountDelta: Prisma.Decimal;
  lineNote: string | null;
}

export async function validateTransactionLines(
  workspaceId: string,
  lines: TransactionLineInput[],
  access: WorkspaceAccessContext
): Promise<ValidatedLine[]> {
  if (lines.length === 0) {
    throw new ApiError(
      400,
      "LINES_REQUIRED",
      "A transaction must have at least one wallet or party line"
    );
  }

  const walletIds = new Set<string>();
  const partyIds = new Set<string>();
  const parsed: ValidatedLine[] = [];

  for (const line of lines) {
    const hasWallet = Boolean(line.walletId);
    const hasParty = Boolean(line.partyId);

    if ((hasWallet && hasParty) || (!hasWallet && !hasParty)) {
      throw new ApiError(
        400,
        "INVALID_LINE_TARGET",
        "Each transaction line must reference either a wallet or a party, not both"
      );
    }

    const delta = toDecimal(line.amountDelta);
    if (delta.isZero()) {
      throw new ApiError(
        400,
        "ZERO_LINE_AMOUNT",
        "Transaction line amount cannot be zero"
      );
    }

    if (line.walletId) walletIds.add(line.walletId);
    if (line.partyId) partyIds.add(line.partyId);

    parsed.push({
      walletId: line.walletId ?? null,
      partyId: line.partyId ?? null,
      amountDelta: delta,
      lineNote: line.lineNote?.trim() || null,
    });
  }

  if (walletIds.size > 0) {
    if (access.isContributorScoped) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Contributors submit work logs against their own party balance, not workspace wallets"
      );
    }

    const wallets = await db.wallet.findMany({
      where: {
        id: { in: Array.from(walletIds) },
        workspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, ownerUserId: true },
    });

    if (wallets.length !== walletIds.size) {
      throw new ApiError(
        400,
        "WALLET_NOT_FOUND",
        "One or more wallets do not belong to this workspace"
      );
    }

    if (access.isCustodianScoped) {
      const unauthorized = wallets.find((w) => w.ownerUserId !== access.userId);
      if (unauthorized) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Custodians can only log entries on their own assigned wallets"
        );
      }
    }
  }

  if (partyIds.size > 0) {
    if (access.isCustodianScoped) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Custodians cannot post direct party entries; submit a Custodian Request for owner approval"
      );
    }

    const parties = await db.party.findMany({
      where: {
        id: { in: Array.from(partyIds) },
        workspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, linkedUserId: true },
    });

    if (parties.length !== partyIds.size) {
      throw new ApiError(
        400,
        "PARTY_NOT_FOUND",
        "One or more parties do not belong to this workspace"
      );
    }

    if (access.isContributorScoped) {
      const unauthorized = parties.find((p) => p.linkedUserId !== access.userId);
      if (unauthorized) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Contributors can only submit entries linked to their own account"
        );
      }
    }
  }

  return parsed;
}

export const TRANSACTION_INCLUDE = {
  category: { select: { id: true, name: true } },
  party: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  approvedBy: { select: { id: true, name: true } },
  reversedBy: { select: { id: true } },
  lines: {
    include: {
      wallet: { select: { id: true, name: true } },
      party: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.TransactionInclude;

type TransactionWithDetails = Prisma.TransactionGetPayload<{
  include: typeof TRANSACTION_INCLUDE;
}>;

export function serializeTransaction(tx: TransactionWithDetails): TransactionDTO {
  return {
    id: tx.id,
    workspaceId: tx.workspaceId,
    kind: tx.kind,
    status: tx.status,
    totalAmount: formatDecimal(tx.totalAmount),
    occurredAt: tx.occurredAt.toISOString(),
    title: tx.title,
    notes: tx.notes,
    categoryId: tx.categoryId,
    categoryName: tx.category?.name ?? null,
    partyId: tx.partyId,
    partyName: tx.party?.name ?? null,
    createdByUserId: tx.createdByUserId,
    createdByName: tx.createdBy.name,
    approvedByUserId: tx.approvedByUserId,
    approvedByName: tx.approvedBy?.name ?? null,
    approvedAt: tx.approvedAt ? tx.approvedAt.toISOString() : null,
    reversesTransactionId: tx.reversesTransactionId,
    linkedWorkspaceTransferId: tx.linkedWorkspaceTransferId ?? null,
    isReversed: Boolean(tx.reversedBy),
    lines: tx.lines.map((line) => ({
      id: line.id,
      walletId: line.walletId,
      walletName: line.wallet?.name ?? null,
      partyId: line.partyId,
      partyName: line.party?.name ?? null,
      amountDelta: formatDecimal(line.amountDelta),
      lineNote: line.lineNote,
    })),
  };
}

export async function buildScopedTransactionWhere(
  workspaceId: string,
  viewerScope: ViewerScope
): Promise<Prisma.TransactionWhereInput> {
  const base: Prisma.TransactionWhereInput = { workspaceId };

  if (viewerScope.isCustodianScoped) {
    const ownedWallets = await db.wallet.findMany({
      where: {
        workspaceId,
        ownerUserId: viewerScope.userId,
        deletedAt: null,
      },
      select: { id: true },
    });
    const ids = ownedWallets.map((w) => w.id);
    return {
      ...base,
      lines: {
        some: {
          walletId: { in: ids.length > 0 ? ids : ["__none__"] },
        },
      },
    };
  }

  if (viewerScope.isContributorScoped) {
    const linkedParties = await db.party.findMany({
      where: {
        workspaceId,
        linkedUserId: viewerScope.userId,
        deletedAt: null,
      },
      select: { id: true },
    });
    const partyIds = linkedParties.map((p) => p.id);
    return {
      ...base,
      OR: [
        { createdByUserId: viewerScope.userId },
        { partyId: { in: partyIds.length > 0 ? partyIds : ["__none__"] } },
        {
          lines: {
            some: {
              partyId: { in: partyIds.length > 0 ? partyIds : ["__none__"] },
            },
          },
        },
      ],
    };
  }

  return base;
}

export async function voidAndReverseTransaction(
  access: WorkspaceAccessContext,
  txId: string,
  reason?: string
): Promise<{
  voided: TransactionDTO;
  reversal: TransactionDTO;
  counterpartVoidedId?: string;
}> {
  // Pre-check counterpart workspace permission if this is a paired cross-workspace transfer
  const precheck = await db.transaction.findFirst({
    where: { id: txId, workspaceId: access.workspace.id },
    select: {
      id: true,
      linkedWorkspaceTransferId: true,
      invoices: {
        where: { status: { not: "VOIDED" } },
        select: { id: true, invoiceNumber: true },
        take: 1,
      },
    },
  });

  if (!precheck) {
    throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
  }

  if (precheck.invoices.length > 0) {
    throw new ApiError(
      400,
      "USE_INVOICE_VOID",
      `This entry belongs to Invoice ${precheck.invoices[0].invoiceNumber}. Void the invoice directly so stock and balances reverse cleanly.`
    );
  }

  let counterpartAccess: WorkspaceAccessContext | null = null;
  let counterpartTxId: string | null = null;

  if (precheck.linkedWorkspaceTransferId) {
    const counterpart = await db.transaction.findFirst({
      where: {
        linkedWorkspaceTransferId: precheck.linkedWorkspaceTransferId,
        id: { not: precheck.id },
      },
      select: { id: true, workspaceId: true, status: true },
    });

    if (counterpart && counterpart.status === "POSTED") {
      try {
        counterpartAccess = await requireWorkspaceRole(
          access.userId,
          counterpart.workspaceId,
          "transactions:void"
        );
      } catch {
        throw new ApiError(
          403,
          "COUNTERPART_VOID_FORBIDDEN",
          "You need void permission in both linked workspaces to reverse this cross-workspace transfer"
        );
      }
      counterpartTxId = counterpart.id;
    }
  }

  const result = await db.$transaction(async (tx) => {
    // Lock transactions in deterministic ID order to avoid deadlocks
    const lockIds = counterpartTxId
      ? [txId, counterpartTxId].sort()
      : [txId];
    for (const lockId of lockIds) {
      await tx.$queryRaw`SELECT id FROM \`Transaction\` WHERE id = ${lockId} FOR UPDATE`;
    }

    const existing = await tx.transaction.findFirst({
      where: {
        id: txId,
        workspaceId: access.workspace.id,
      },
      include: {
        lines: true,
        reversedBy: { select: { id: true } },
      },
    });

    if (!existing) {
      throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
    }

    if (existing.status !== "POSTED") {
      throw new ApiError(
        400,
        "INVALID_STATUS",
        "Only posted transactions can be voided and reversed"
      );
    }

    if (existing.reversesTransactionId || existing.reversedBy) {
      throw new ApiError(
        409,
        "ALREADY_REVERSED",
        "This transaction has already been reversed"
      );
    }

    // Check if this tx is linked to an approved/settled WorkLog before mutating
    const linkedWorkLog = await tx.workLog.findFirst({
      where: {
        workspaceId: existing.workspaceId,
        approvalTransactionId: existing.id,
      },
      select: {
        id: true,
        status: true,
        settlementId: true,
        linkedUnitCostId: true,
      },
    });
    if (
      linkedWorkLog &&
      (linkedWorkLog.status === "SETTLED" || linkedWorkLog.settlementId !== null)
    ) {
      throw new ApiError(
        400,
        "SETTLED_WORKLOG_VOID_BLOCKED",
        "Void the linked Settlement transaction first before reversing this approved work log"
      );
    }

    // Check if this tx is linked to a Settlement (un-settle its work logs cleanly)
    const linkedSettlement = await tx.settlement.findFirst({
      where: {
        workspaceId: existing.workspaceId,
        transactionId: existing.id,
      },
      select: { id: true, agreementId: true },
    });

    const voided = await tx.transaction.update({
      where: { id: existing.id },
      data: { status: "VOIDED" },
      include: TRANSACTION_INCLUDE,
    });

    if (linkedSettlement) {
      await tx.workLog.updateMany({
        where: {
          workspaceId: existing.workspaceId,
          settlementId: linkedSettlement.id,
        },
        data: {
          status: "APPROVED",
          settlementId: null,
        },
      });
      await tx.settlement.delete({ where: { id: linkedSettlement.id } });
    }

    if (linkedWorkLog) {
      await tx.workLog.update({
        where: { id: linkedWorkLog.id },
        data: {
          status: "REJECTED",
          rejectionReason:
            reason?.trim() || "Approval transaction voided in ledger",
          approvalTransactionId: null,
          linkedUnitCostId: null,
        },
      });
      if (linkedWorkLog.linkedUnitCostId) {
        await tx.unitCost.deleteMany({
          where: {
            id: linkedWorkLog.linkedUnitCostId,
            workspaceId: existing.workspaceId,
          },
        });
      }
    }

    // Clean up any direct UnitCost linked to this voided expense transaction
    await tx.unitCost.deleteMany({
      where: {
        workspaceId: existing.workspaceId,
        transactionId: existing.id,
      },
    });

    // If this transaction came from direct /units/[unitId]/sell (UNIT_SOLD), restore unit qty/status cleanly
    if (existing.kind === "INCOME") {
      const soldAudits = await tx.auditLog.findMany({
        where: {
          workspaceId: existing.workspaceId,
          action: "UNIT_SOLD",
          entityType: "Unit",
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { entityId: true, metadata: true },
      });
      const matchedSale = soldAudits.find((row) => {
        if (!row.metadata || typeof row.metadata !== "object" || Array.isArray(row.metadata)) {
          return false;
        }
        return (row.metadata as Record<string, unknown>).transactionId === existing.id;
      });

      if (matchedSale) {
        const meta = matchedSale.metadata as Record<string, unknown>;
        const qtySold = new Prisma.Decimal(
          typeof meta.quantitySold === "string" || typeof meta.quantitySold === "number"
            ? meta.quantitySold
            : 1
        );
        const saleAmt = new Prisma.Decimal(
          typeof meta.salePrice === "string" || typeof meta.salePrice === "number"
            ? meta.salePrice
            : existing.totalAmount
        );

        await tx.$queryRaw`SELECT id FROM \`Unit\` WHERE id = ${matchedSale.entityId} FOR UPDATE`;
        const soldUnit = await tx.unit.findFirst({
          where: {
            id: matchedSale.entityId,
            workspaceId: existing.workspaceId,
            deletedAt: null,
          },
          select: {
            id: true,
            mode: true,
            status: true,
            quantity: true,
            actualSalePrice: true,
          },
        });

        if (soldUnit) {
          const nextQty = soldUnit.quantity.plus(qtySold);
          const nextStatus =
            soldUnit.status === "SOLD"
              ? soldUnit.mode === "PASS_THROUGH"
                ? "BOOKED"
                : "READY"
              : soldUnit.status;
          const nextSalePrice =
            soldUnit.actualSalePrice !== null
              ? soldUnit.actualSalePrice.minus(saleAmt).greaterThan(ZERO)
                ? soldUnit.actualSalePrice.minus(saleAmt).toDecimalPlaces(2)
                : null
              : null;

          // If partial STOCK sale created a synthetic negative COGS row on the same occurredAt, restore it
          const syntheticCogs = await tx.unitCost.findFirst({
            where: {
              unitId: soldUnit.id,
              workspaceId: existing.workspaceId,
              label: { startsWith: "COGS allocated (" },
              occurredAt: existing.occurredAt,
              amount: { lt: ZERO },
            },
            select: { id: true, amount: true },
          });
          if (syntheticCogs) {
            await tx.unitCost.create({
              data: {
                unitId: soldUnit.id,
                workspaceId: existing.workspaceId,
                costType: "OTHER",
                label: `COGS restored (Void direct sale ${existing.id.slice(-6)})`,
                amount: syntheticCogs.amount.abs(),
                occurredAt: new Date(),
                createdByUserId: access.userId,
              },
            });
          }

          await tx.unit.update({
            where: { id: soldUnit.id },
            data: {
              quantity: nextQty,
              status: nextStatus,
              actualSalePrice: nextSalePrice,
              ...(soldUnit.status === "SOLD" ? { soldAt: null } : {}),
            },
          });
        }
      }
    }

    const reversal = await tx.transaction.create({
      data: {
        workspaceId: existing.workspaceId,
        kind: "ADJUSTMENT",
        status: "POSTED",
        totalAmount: existing.totalAmount,
        occurredAt: new Date(),
        title: `Reversal: ${existing.title}`,
        notes: reason?.trim() || `Reverses transaction ${existing.id}`,
        categoryId: existing.categoryId,
        partyId: existing.partyId,
        createdByUserId: access.userId,
        approvedByUserId: access.userId,
        approvedAt: new Date(),
        reversesTransactionId: existing.id,
        linkedWorkspaceTransferId: existing.linkedWorkspaceTransferId,
        lines: {
          create: existing.lines.map((line) => ({
            walletId: line.walletId,
            partyId: line.partyId,
            amountDelta: line.amountDelta.neg(),
            lineNote: line.lineNote
              ? `Reversal: ${line.lineNote}`
              : "Void reversal line",
          })),
        },
      },
      include: TRANSACTION_INCLUDE,
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId: access.workspace.id,
        actorUserId: access.userId,
        action: "TRANSACTION_VOIDED",
        entityType: "Transaction",
        entityId: existing.id,
        metadata: {
          reversalTransactionId: reversal.id,
          totalAmount: formatDecimal(existing.totalAmount),
          reason: reason ?? null,
          linkedWorkspaceTransferId: existing.linkedWorkspaceTransferId ?? null,
        },
      },
      tx
    );

    let pairedVoidedId: string | undefined;
    if (counterpartTxId && counterpartAccess) {
      const paired = await tx.transaction.findFirst({
        where: {
          id: counterpartTxId,
          workspaceId: counterpartAccess.workspace.id,
        },
        include: {
          lines: true,
          reversedBy: { select: { id: true } },
        },
      });

      if (paired && paired.status === "POSTED" && !paired.reversedBy) {
        await tx.transaction.update({
          where: { id: paired.id },
          data: { status: "VOIDED" },
        });

        const pairedReversal = await tx.transaction.create({
          data: {
            workspaceId: paired.workspaceId,
            kind: "ADJUSTMENT",
            status: "POSTED",
            totalAmount: paired.totalAmount,
            occurredAt: new Date(),
            title: `Reversal: ${paired.title}`,
            notes:
              reason?.trim() ||
              `Paired cross-workspace reversal of ${existing.id}`,
            categoryId: paired.categoryId,
            partyId: paired.partyId,
            createdByUserId: access.userId,
            approvedByUserId: access.userId,
            approvedAt: new Date(),
            reversesTransactionId: paired.id,
            linkedWorkspaceTransferId: paired.linkedWorkspaceTransferId,
            lines: {
              create: paired.lines.map((line) => ({
                walletId: line.walletId,
                partyId: line.partyId,
                amountDelta: line.amountDelta.neg(),
                lineNote: line.lineNote
                  ? `Reversal: ${line.lineNote}`
                  : "Paired cross-workspace void reversal",
              })),
            },
          },
          select: { id: true },
        });

        await writeAuditLog(
          {
            tenantId: counterpartAccess.workspace.tenantId,
            workspaceId: counterpartAccess.workspace.id,
            actorUserId: access.userId,
            action: "CROSS_WORKSPACE_TRANSFER_VOIDED",
            entityType: "Transaction",
            entityId: paired.id,
            metadata: {
              reversalTransactionId: pairedReversal.id,
              originTransactionId: existing.id,
              totalAmount: formatDecimal(paired.totalAmount),
              reason: reason ?? null,
            },
          },
          tx
        );

        pairedVoidedId = paired.id;
      }
    }

    return { voided, reversal, counterpartVoidedId: pairedVoidedId };
  });

  return {
    voided: serializeTransaction(result.voided),
    reversal: serializeTransaction(result.reversal),
    counterpartVoidedId: result.counterpartVoidedId,
  };
}
