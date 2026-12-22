import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  buildScopedTransactionWhere,
  formatDecimal,
  getWalletBalances,
  viewerScopeFromAccess,
  type TransactionDTO,
} from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import type {
  MemberSpendingItem,
  ReportCategoryBreakdownItem,
  WorkspaceReportSummaryDTO,
} from "@/lib/khatta-types";

const ZERO = new Prisma.Decimal(0);

/**
 * Parses YYYY-MM-DD or full ISO date strings into Date boundaries cleanly.
 * For `endOfDay = true` on date-only strings (YYYY-MM-DD), sets 23:59:59.999Z.
 */
export function parseDateRangeParam(
  raw: string | null | undefined,
  endOfDay = false
): Date | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z";
    const parsed = new Date(`${trimmed}${suffix}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Neutralizes CSV formula injection (Excel/Sheets DDE/formula execution on leading =, +, -, @, tab, CR)
 * and applies RFC 4180 quoting.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaRisk = /^[\s]*[=+\-@\t\r]/.test(raw);
  const safe = formulaRisk ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTransactionsCsv(rows: TransactionDTO[]): string {
  const headers = [
    "Date",
    "Kind",
    "Status",
    "Title",
    "Category",
    "Party",
    "Wallet Breakdown",
    "Amount (PKR)",
    "Notes",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const tx of rows) {
    const breakdown = tx.lines
      .map((l) => {
        const target = l.walletName ?? l.partyName ?? "Line";
        return `${target}: ${l.amountDelta}`;
      })
      .join(" | ");

    lines.push(
      [
        tx.occurredAt.slice(0, 10),
        tx.kind,
        tx.status,
        tx.title,
        tx.categoryName ?? "",
        tx.partyName ?? "",
        breakdown,
        tx.totalAmount,
        tx.notes ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export async function getWorkspaceReportSummary(
  access: WorkspaceAccessContext,
  range: { from: Date | null; to: Date | null }
): Promise<WorkspaceReportSummaryDTO> {
  const workspaceId = access.workspace.id;
  const viewerScope = viewerScopeFromAccess(access);
  const scopedWhere = await buildScopedTransactionWhere(workspaceId, viewerScope);

  const dateFilter: Prisma.DateTimeFilter = {};
  if (range.from) dateFilter.gte = range.from;
  if (range.to) dateFilter.lte = range.to;
  const hasDateFilter = Boolean(range.from || range.to);

  const postedWhere: Prisma.TransactionWhereInput = {
    AND: [
      scopedWhere,
      {
        status: "POSTED",
        reversesTransactionId: null,
        ...(hasDateFilter ? { occurredAt: dateFilter } : {}),
      },
    ],
  };

  const [postedRows, wallets, soldUnits] = await Promise.all([
    db.transaction.findMany({
      where: postedWhere,
      select: {
        kind: true,
        totalAmount: true,
        categoryId: true,
        category: { select: { name: true } },
        createdByUserId: true,
        createdBy: { select: { name: true } },
      },
    }),
    getWalletBalances(workspaceId, viewerScope),
    access.isCustodianScoped || access.isContributorScoped
      ? Promise.resolve([])
      : db.unit.findMany({
          where: {
            workspaceId,
            deletedAt: null,
            status: "SOLD",
            ...(hasDateFilter ? { soldAt: dateFilter } : {}),
          },
          select: {
            actualSalePrice: true,
            costs: { select: { amount: true } },
          },
        }),
  ]);

  let totalIncome = ZERO;
  let totalExpense = ZERO;
  let totalKharcha = ZERO;

  const categoryBuckets = new Map<
    string,
    {
      categoryId: string | null;
      categoryName: string;
      kind: "INCOME" | "EXPENSE" | "KHARCHA";
      amount: Prisma.Decimal;
      txCount: number;
    }
  >();

  const memberBuckets = new Map<
    string,
    { userId: string; userName: string; amount: Prisma.Decimal; txCount: number }
  >();

  for (const row of postedRows) {
    if (row.kind === "INCOME") {
      totalIncome = totalIncome.plus(row.totalAmount);
    } else if (row.kind === "EXPENSE") {
      totalExpense = totalExpense.plus(row.totalAmount);
    } else if (row.kind === "ADVANCE_KHARCHA") {
      totalKharcha = totalKharcha.plus(row.totalAmount);
    } else {
      continue;
    }

    if (
      !access.isCustodianScoped &&
      !access.isContributorScoped &&
      (row.kind === "EXPENSE" || row.kind === "ADVANCE_KHARCHA")
    ) {
      const m = memberBuckets.get(row.createdByUserId) ?? {
        userId: row.createdByUserId,
        userName: row.createdBy.name,
        amount: ZERO,
        txCount: 0,
      };
      m.amount = m.amount.plus(row.totalAmount);
      m.txCount += 1;
      memberBuckets.set(row.createdByUserId, m);
    }

    const bucketKind: "INCOME" | "EXPENSE" | "KHARCHA" =
      row.kind === "INCOME"
        ? "INCOME"
        : row.kind === "EXPENSE"
          ? "EXPENSE"
          : "KHARCHA";

    const key = `${bucketKind}:${row.categoryId ?? "uncategorized"}`;
    const existing = categoryBuckets.get(key) ?? {
      categoryId: row.categoryId,
      categoryName: row.category?.name ?? "Uncategorized",
      kind: bucketKind,
      amount: ZERO,
      txCount: 0,
    };
    existing.amount = existing.amount.plus(row.totalAmount);
    existing.txCount += 1;
    categoryBuckets.set(key, existing);
  }

  const totalOutflowBase = totalExpense.plus(totalKharcha);
  const categoryBreakdown: ReportCategoryBreakdownItem[] = Array.from(
    categoryBuckets.values()
  )
    .sort((a, b) => b.amount.comparedTo(a.amount))
    .slice(0, 10)
    .map((bucket) => {
      const denom = bucket.kind === "INCOME" ? totalIncome : totalOutflowBase;
      const pct = denom.greaterThan(ZERO)
        ? Math.round(bucket.amount.div(denom).mul(100).toNumber())
        : 0;
      return {
        categoryId: bucket.categoryId,
        categoryName: bucket.categoryName,
        kind: bucket.kind,
        totalAmount: formatDecimal(bucket.amount),
        sharePct: pct,
        txCount: bucket.txCount,
      };
    });

  const memberSpending: MemberSpendingItem[] = Array.from(memberBuckets.values())
    .sort((a, b) => b.amount.comparedTo(a.amount))
    .map((m) => ({
      userId: m.userId,
      userName: m.userName,
      totalSpent: formatDecimal(m.amount),
      txCount: m.txCount,
      sharePct: totalOutflowBase.greaterThan(ZERO)
        ? Math.round(m.amount.div(totalOutflowBase).mul(100).toNumber())
        : 0,
    }));

  let unitsRevenue = ZERO;
  let unitsTotalCost = ZERO;
  for (const u of soldUnits) {
    unitsRevenue = unitsRevenue.plus(u.actualSalePrice ?? ZERO);
    for (const c of u.costs) {
      if (c.amount.greaterThan(ZERO)) {
        unitsTotalCost = unitsTotalCost.plus(c.amount);
      }
    }
  }
  const unitsNetProfit = unitsRevenue.minus(unitsTotalCost);

  const netCashflow = totalIncome.minus(totalExpense).minus(totalKharcha);

  return {
    from: range.from ? range.from.toISOString() : null,
    to: range.to ? range.to.toISOString() : null,
    currency: access.workspace.currency,
    canViewProfit: access.canViewProfit,
    totalIncome: formatDecimal(totalIncome),
    totalExpense: formatDecimal(totalExpense),
    totalKharcha: formatDecimal(totalKharcha),
    netCashflow: formatDecimal(netCashflow),
    unitsSoldCount: soldUnits.length,
    unitsRevenue: formatDecimal(unitsRevenue),
    unitsTotalCost: access.canViewProfit ? formatDecimal(unitsTotalCost) : null,
    unitsNetProfit: access.canViewProfit ? formatDecimal(unitsNetProfit) : null,
    categoryBreakdown,
    memberSpending,
    walletSnapshot: wallets.map((w) => ({
      id: w.id,
      name: w.name,
      isExternalCustodian: w.isExternalCustodian,
      currentBalance: w.currentBalance,
    })),
  };
}
