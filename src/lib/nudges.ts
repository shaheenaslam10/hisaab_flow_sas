import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { listAgreementSummaries } from "@/lib/agreements";
import {
  formatDecimal,
  getWalletBalances,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";
import { listWorkspaceAssets, listWorkspaceSchedules } from "@/lib/schedules";
import { listCategoryBudgets } from "@/lib/budgets";
import { getWorkspaceInventorySignals } from "@/lib/units";
import type { SmartNudgeItem, SmartNudgePriority } from "@/lib/plan-types";

const DAY_MS = 24 * 60 * 60 * 1000;
const PRIORITY_RANK: Record<SmartNudgePriority, number> = {
  URGENT: 0,
  ACTION: 1,
  INFO: 2,
};

export async function getWorkspaceSmartNudges(
  access: WorkspaceAccessContext
): Promise<{
  nudges: SmartNudgeItem[];
  upcomingSchedulesCount: number;
}> {
  const workspaceId = access.workspace.id;
  const viewerScope = viewerScopeFromAccess(access);

  // Contributor uses dedicated mobile portal
  if (access.isContributorScoped) {
    return { nudges: [], upcomingSchedulesCount: 0 };
  }

  // Custodian sees only their own custodian reconciliation nudge
  if (access.isCustodianScoped) {
    const wallets = await getWalletBalances(workspaceId, viewerScope);
    const custodianNet = wallets
      .filter((w) => w.isExternalCustodian)
      .reduce(
        (sum, w) => sum.plus(new Prisma.Decimal(w.currentBalance)),
        new Prisma.Decimal(0)
      );

    if (custodianNet.isZero()) {
      return { nudges: [], upcomingSchedulesCount: 0 };
    }

    return {
      nudges: [
        {
          id: `custodian-${workspaceId}`,
          type: "CUSTODIAN_BALANCE",
          priority: "ACTION",
          title: custodianNet.lessThan(0)
            ? `Workspace owes you Rs. ${custodianNet.abs().toFixed(0)}`
            : `You hold Rs. ${custodianNet.toFixed(0)} for workspace`,
          subtitle: "Review your custodian wallet transfers or settle balance",
          amount: formatDecimal(custodianNet.abs()),
        },
      ],
      upcomingSchedulesCount: 0,
    };
  }

  const now = new Date();
  const [
    schedules,
    assets,
    inventorySignals,
    agreements,
    pendingTxCount,
    pendingWorkLogCount,
    budgets,
  ] = await Promise.all([
    listWorkspaceSchedules(workspaceId),
    listWorkspaceAssets(workspaceId),
    getWorkspaceInventorySignals(workspaceId),
    listAgreementSummaries(workspaceId, viewerScope),
    db.transaction.count({ where: { workspaceId, status: "PENDING" } }),
    db.workLog.count({ where: { workspaceId, status: "PENDING" } }),
    listCategoryBudgets(workspaceId),
  ]);

  const nudges: SmartNudgeItem[] = [];

  // 1. Recurring Schedules Due / Overdue
  for (const s of schedules) {
    if (!s.isDue) continue;
    nudges.push({
      id: `sch-${s.id}`,
      type: "SCHEDULE_DUE",
      priority: s.isOverdue ? "URGENT" : "ACTION",
      title: s.isOverdue ? `${s.title} not logged` : `${s.title} due`,
      subtitle: s.isOverdue
        ? `Overdue by ${s.overdueDays} day${s.overdueDays === 1 ? "" : "s"} — confirm estimate?`
        : `${s.cadence.charAt(0) + s.cadence.slice(1).toLowerCase()} recurring schedule ready`,
      amount: s.estimatedAmount,
      entityId: s.id,
      meta: {
        scheduleId: s.id,
        cadence: s.cadence,
        isFlexibleEstimate: s.isFlexibleEstimate,
        overdueDays: s.overdueDays,
      },
    });
  }

  // 2. Asset Maintenance & Lease Renewal Due (<= 14 days)
  for (const asset of assets) {
    if (!asset.isActive) continue;

    if (asset.isMaintenanceDueSoon && asset.nextMaintenanceDueAt) {
      const dueDate = new Date(asset.nextMaintenanceDueAt);
      const daysUntil = Math.ceil((dueDate.getTime() - now.getTime()) / DAY_MS);
      nudges.push({
        id: `maint-${asset.id}`,
        type: "ASSET_MAINTENANCE_DUE",
        priority: daysUntil <= 5 ? "URGENT" : "ACTION",
        title: `${asset.name} maintenance due`,
        subtitle:
          daysUntil < 0
            ? `Overdue by ${Math.abs(daysUntil)} days — schedule upkeep`
            : daysUntil === 0
              ? "Scheduled for today"
              : `Due in ${daysUntil} day${daysUntil === 1 ? "" : "s"}`,
        entityId: asset.id,
        meta: { assetId: asset.id },
      });
    }

    if (asset.isRenewalDueSoon && asset.leaseRenewalDueAt) {
      const renewDate = new Date(asset.leaseRenewalDueAt);
      const daysUntil = Math.ceil((renewDate.getTime() - now.getTime()) / DAY_MS);
      nudges.push({
        id: `renew-${asset.id}`,
        type: "ASSET_MAINTENANCE_DUE",
        priority: daysUntil <= 5 ? "URGENT" : "ACTION",
        title: `${asset.name} lease renewal upcoming`,
        subtitle:
          daysUntil <= 0
            ? "Lease renewal due now"
            : `Renewal in ${daysUntil} day${daysUntil === 1 ? "" : "s"}`,
        entityId: asset.id,
        meta: { assetId: asset.id },
      });
    }
  }

  // 3. Low Stock Units
  for (const alert of inventorySignals.lowStockAlerts) {
    const qty = Number(alert.quantity);
    nudges.push({
      id: `stock-${alert.id}`,
      type: "LOW_STOCK",
      priority: qty <= 0 ? "URGENT" : "ACTION",
      title: `${alert.code} — ${alert.title} low`,
      subtitle: `Only ${qty} ${alert.unitOfMeasure} left (threshold ${Number(alert.lowStockThreshold)})`,
      entityId: alert.id,
      meta: { unitId: alert.id },
    });
  }

  // 4. Agreements with Unsettled Approved Work Logs
  for (const agr of agreements) {
    if (!agr.isActive || agr.unsettledApprovedCount <= 0) continue;
    nudges.push({
      id: `settle-${agr.id}`,
      type: "SETTLEMENT_DUE",
      priority: "ACTION",
      title: `${agr.partyName} ready to settle`,
      subtitle: `${agr.unsettledApprovedCount} approved log${agr.unsettledApprovedCount === 1 ? "" : "s"} awaiting settlement`,
      amount: agr.unsettledApprovedTotal,
      entityId: agr.id,
      meta: { agreementId: agr.id },
    });
  }

  // 5. Pending Approvals Summary
  const totalPending = pendingTxCount + pendingWorkLogCount;
  if (totalPending > 0 && access.canApprove) {
    nudges.push({
      id: `pending-${workspaceId}`,
      type: "PENDING_APPROVAL",
      priority: "INFO",
      title: `${totalPending} approval${totalPending === 1 ? "" : "s"} waiting`,
      subtitle: "Review field work logs and pending entries in 1 tap",
    });
  }

  // 6. Monthly Category Budget Warnings & Exceeded Alerts
  for (const budget of budgets) {
    if (budget.status === "OK") continue;
    nudges.push({
      id: `budget-${budget.id}`,
      type: "BUDGET_ALERT",
      priority: budget.status === "EXCEEDED" ? "URGENT" : "ACTION",
      title:
        budget.status === "EXCEEDED"
          ? `${budget.categoryName} budget exceeded (${budget.pctUsed}%)`
          : `${budget.categoryName} budget at ${budget.pctUsed}%`,
      subtitle: `Spent Rs. ${Number(budget.actualSpent).toLocaleString("en-PK")} of Rs. ${Number(budget.monthlyLimit).toLocaleString("en-PK")} monthly cap`,
      amount: budget.actualSpent,
      entityId: budget.id,
    });
  }

  nudges.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const upcomingSchedulesCount = schedules.filter((s) => s.isActive).length;

  return { nudges, upcomingSchedulesCount };
}
