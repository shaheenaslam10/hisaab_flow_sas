import { Prisma } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  buildScopedTransactionWhere,
  formatDecimal,
  getWalletBalances,
  getWhoOwesWhom,
  serializeTransaction,
  TRANSACTION_INCLUDE,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import {
  attachPhotosToWorkLogs,
  getContributorSummary,
  WORK_LOG_INCLUDE,
} from "@/lib/agreements";
import { normalizeLocale } from "@/lib/i18n";
import { getWorkspaceSmartNudges } from "@/lib/nudges";
import { requireWorkspaceRole } from "@/lib/rbac";
import { getWorkspaceInventorySignals } from "@/lib/units";

const ZERO = new Prisma.Decimal(0);

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    const viewerScope = viewerScopeFromAccess(access);
    const locale = normalizeLocale(
      new URL(req.url).searchParams.get("locale") ?? user.preferredLocale
    );

    const scopedWhere = await buildScopedTransactionWhere(
      workspaceId,
      viewerScope
    );

    const [
      wallets,
      whoOwesWhom,
      pendingRows,
      recentRows,
      postedByKind,
      inventorySignals,
      pendingWorkLogRows,
      contributorSummary,
      nudgeResult,
    ] = await Promise.all([
      getWalletBalances(workspaceId, viewerScope),
      getWhoOwesWhom(workspaceId, viewerScope),
      db.transaction.findMany({
        where: {
          AND: [scopedWhere, { status: "PENDING" }],
        },
        include: TRANSACTION_INCLUDE,
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      db.transaction.findMany({
        where: scopedWhere,
        include: TRANSACTION_INCLUDE,
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        take: 8,
      }),
      db.transaction.groupBy({
        by: ["kind"],
        where: {
          AND: [
            scopedWhere,
            { status: "POSTED", reversesTransactionId: null },
          ],
        },
        _sum: { totalAmount: true },
      }),
      access.isContributorScoped || access.isCustodianScoped
        ? Promise.resolve({ lowStockAlerts: [], inProgressUnitsCount: 0 })
        : getWorkspaceInventorySignals(workspaceId),
      access.isContributorScoped || access.isCustodianScoped
        ? Promise.resolve([])
        : db.workLog.findMany({
            where: { workspaceId, status: "PENDING" },
            include: WORK_LOG_INCLUDE,
            orderBy: { createdAt: "desc" },
            take: 12,
          }),
      access.isContributorScoped || access.memberRole === "CONTRIBUTOR"
        ? getContributorSummary(workspaceId, user.id)
        : Promise.resolve(null),
      getWorkspaceSmartNudges(access, locale),
    ]);

    const pendingWorkLogs = await attachPhotosToWorkLogs(
      workspaceId,
      pendingWorkLogRows
    );

    const cashOnHand = wallets
      .filter((w) => !w.isExternalCustodian)
      .reduce((sum, w) => sum.plus(new Prisma.Decimal(w.currentBalance)), ZERO);

    const myCustodianWallets = wallets.filter(
      (w) => w.isExternalCustodian && w.ownerUserId === user.id
    );
    const myCustodianNet = myCustodianWallets.reduce(
      (sum, w) => sum.plus(new Prisma.Decimal(w.currentBalance)),
      ZERO
    );

    let postedIncome = ZERO;
    let postedExpense = ZERO;
    let postedKharcha = ZERO;

    for (const row of postedByKind) {
      const amount = row._sum.totalAmount ?? ZERO;
      if (row.kind === "INCOME") postedIncome = postedIncome.plus(amount);
      if (row.kind === "EXPENSE") postedExpense = postedExpense.plus(amount);
      if (row.kind === "ADVANCE_KHARCHA") {
        postedKharcha = postedKharcha.plus(amount);
      }
    }

    return apiSuccess({
      workspace: {
        id: access.workspace.id,
        name: access.workspace.name,
        type: access.workspace.type,
        template: access.workspace.template,
        currency: access.workspace.currency,
      },
      permissions: {
        memberRole: access.memberRole,
        effectiveRole: access.effectiveRole,
        canViewProfit: access.canViewProfit,
        canApprove: access.canApprove,
        canVoid: access.canVoid,
        canManageWallets: access.canManageWallets,
        canManageParties: access.canManageParties,
        isCustodianScoped: access.isCustodianScoped,
        isContributorScoped: access.isContributorScoped,
      },
      wallets,
      totalCashOnHand: formatDecimal(cashOnHand),
      custodianFocus:
        myCustodianWallets.length > 0
          ? {
              wallets: myCustodianWallets,
              netBalance: formatDecimal(myCustodianNet),
            }
          : null,
      whoOwesWhom,
      pendingApprovals: pendingRows.map(serializeTransaction),
      pendingWorkLogs,
      pendingCount: pendingRows.length + pendingWorkLogs.length,
      contributorSummary,
      recentTransactions: recentRows.map(serializeTransaction),
      lowStockAlerts: inventorySignals.lowStockAlerts,
      inProgressUnitsCount: inventorySignals.inProgressUnitsCount,
      smartNudges: nudgeResult.nudges.slice(0, 6),
      upcomingSchedulesCount: nudgeResult.upcomingSchedulesCount,
      totals: {
        postedIncome: formatDecimal(postedIncome),
        postedExpense: formatDecimal(postedExpense),
        postedKharcha: formatDecimal(postedKharcha),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
