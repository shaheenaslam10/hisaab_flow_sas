import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { listAgreementSummaries } from "@/lib/agreements";
import { getScheduleCadenceLabel, type AppLocale } from "@/lib/i18n";
import {
  formatDecimal,
  getWalletBalances,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { getPktStartOfDay } from "@/lib/pkt-time";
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

export function formatBudgetNudgeCopy(
  locale: AppLocale,
  params: {
    categoryName: string;
    status: "WARNING" | "EXCEEDED";
    pctUsed: number;
    actualSpent: string;
    monthlyLimit: string;
  }
): { title: string; subtitle: string } {
  const spent = Number(params.actualSpent).toLocaleString("en-PK");
  const limit = Number(params.monthlyLimit).toLocaleString("en-PK");
  if (locale === "ur") {
    return {
      title:
        params.status === "EXCEEDED"
          ? `${params.categoryName} کا ماہانہ بجٹ حد سے تجاوز کر گیا (${params.pctUsed}%)`
          : `${params.categoryName} کا بجٹ ${params.pctUsed}% استعمال ہو چکا`,
      subtitle: `ماہانہ حد Rs. ${limit} میں سے Rs. ${spent} خرچ ہو چکے`,
    };
  }
  return {
    title:
      params.status === "EXCEEDED"
        ? `${params.categoryName} budget exceeded (${params.pctUsed}%)`
        : `${params.categoryName} budget at ${params.pctUsed}%`,
    subtitle: `Spent Rs. ${spent} of Rs. ${limit} monthly cap`,
  };
}

export async function getWorkspaceSmartNudges(
  access: WorkspaceAccessContext,
  locale: AppLocale = "en"
): Promise<{
  nudges: SmartNudgeItem[];
  upcomingSchedulesCount: number;
}> {
  const ur = locale === "ur";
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

    const absStr = Number(custodianNet.abs().toFixed(0)).toLocaleString("en-PK");
    return {
      nudges: [
        {
          id: `custodian-${workspaceId}`,
          type: "CUSTODIAN_BALANCE",
          priority: "ACTION",
          title: ur
            ? custodianNet.lessThan(0)
              ? `ورک اسپیس نے آپ کو Rs. ${absStr} ادا کرنے ہیں`
              : `آپ کے پاس ورک اسپیس کے Rs. ${absStr} امانت موجود ہیں`
            : custodianNet.lessThan(0)
              ? `Workspace owes you Rs. ${absStr}`
              : `You hold Rs. ${absStr} for workspace`,
          subtitle: ur
            ? "اپنے کسٹوڈین والٹ کی منتقلی دیکھیں یا حساب برابر کریں"
            : "Review your custodian wallet transfers or settle balance",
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
    const cadenceLabel = getScheduleCadenceLabel(locale, s.cadence);
    nudges.push({
      id: `sch-${s.id}`,
      type: "SCHEDULE_DUE",
      priority: s.isOverdue ? "URGENT" : "ACTION",
      title: ur
        ? s.isOverdue
          ? `${s.title} درج نہیں ہوا`
          : `${s.title} واجب الادا ہے`
        : s.isOverdue
          ? `${s.title} not logged`
          : `${s.title} due`,
      subtitle: ur
        ? s.isOverdue
          ? `${s.overdueDays} دن تاخیر — متوقع رقم کی تصدیق کریں؟`
          : `${cadenceLabel} مقررہ شیڈول تصدیق کے لیے تیار ہے`
        : s.isOverdue
          ? `Overdue by ${s.overdueDays} day${s.overdueDays === 1 ? "" : "s"} — confirm estimate?`
          : `${cadenceLabel} recurring schedule ready`,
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
  const startOfTodayPkt = getPktStartOfDay(now);
  for (const asset of assets) {
    if (!asset.isActive) continue;

    if (asset.isMaintenanceDueSoon && asset.nextMaintenanceDueAt) {
      const dueDate = new Date(asset.nextMaintenanceDueAt);
      const daysUntil = Math.floor(
        (getPktStartOfDay(dueDate).getTime() - startOfTodayPkt.getTime()) / DAY_MS
      );
      nudges.push({
        id: `maint-${asset.id}`,
        type: "ASSET_MAINTENANCE_DUE",
        priority: daysUntil <= 5 ? "URGENT" : "ACTION",
        title: ur
          ? `${asset.name} کی مرمت واجب ہے`
          : `${asset.name} maintenance due`,
        subtitle: ur
          ? daysUntil < 0
            ? `${Math.abs(daysUntil)} دن تاخیر — مرمت شیڈول کریں`
            : daysUntil === 0
              ? "آج کے لیے مقرر ہے"
              : `${daysUntil} دن میں مرمت واجب ہے`
          : daysUntil < 0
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
      const daysUntil = Math.floor(
        (getPktStartOfDay(renewDate).getTime() - startOfTodayPkt.getTime()) / DAY_MS
      );
      nudges.push({
        id: `renew-${asset.id}`,
        type: "ASSET_MAINTENANCE_DUE",
        priority: daysUntil <= 5 ? "URGENT" : "ACTION",
        title: ur
          ? `${asset.name} کی لیز تجدید قریب ہے`
          : `${asset.name} lease renewal upcoming`,
        subtitle: ur
          ? daysUntil <= 0
            ? "لیز تجدید اب واجب ہے"
            : `${daysUntil} دن میں تجدید واجب ہے`
          : daysUntil <= 0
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
    const threshold = Number(alert.lowStockThreshold);
    nudges.push({
      id: `stock-${alert.id}`,
      type: "LOW_STOCK",
      priority: qty <= 0 ? "URGENT" : "ACTION",
      title: ur
        ? `${alert.code} — ${alert.title} اسٹاک کم ہے`
        : `${alert.code} — ${alert.title} low`,
      subtitle: ur
        ? `صرف ${qty} ${alert.unitOfMeasure} باقی ہیں (حد: ${threshold})`
        : `Only ${qty} ${alert.unitOfMeasure} left (threshold ${threshold})`,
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
      title: ur
        ? `${agr.partyName} کا حساب برابر کرنے کے لیے تیار`
        : `${agr.partyName} ready to settle`,
      subtitle: ur
        ? `${agr.unsettledApprovedCount} منظور شدہ کام کے اندراجات حساب کے منتظر`
        : `${agr.unsettledApprovedCount} approved log${agr.unsettledApprovedCount === 1 ? "" : "s"} awaiting settlement`,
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
      title: ur
        ? `${totalPending} اندراجات منظوری کے منتظر ہیں`
        : `${totalPending} approval${totalPending === 1 ? "" : "s"} waiting`,
      subtitle: ur
        ? "کام کے اندراجات اور زیرِ التوا درخواستیں 1 ٹیپ میں منظور کریں"
        : "Review field work logs and pending entries in 1 tap",
    });
  }

  // 6. Monthly Category Budget Warnings & Exceeded Alerts
  for (const budget of budgets) {
    if (budget.status === "OK") continue;
    const copy = formatBudgetNudgeCopy(locale, {
      categoryName: budget.categoryName,
      status: budget.status,
      pctUsed: budget.pctUsed,
      actualSpent: budget.actualSpent,
      monthlyLimit: budget.monthlyLimit,
    });
    nudges.push({
      id: `budget-${budget.id}`,
      type: "BUDGET_ALERT",
      priority: budget.status === "EXCEEDED" ? "URGENT" : "ACTION",
      title: copy.title,
      subtitle: copy.subtitle,
      amount: budget.actualSpent,
      entityId: budget.id,
    });
  }

  nudges.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const upcomingSchedulesCount = schedules.filter((s) => s.isActive).length;

  return { nudges, upcomingSchedulesCount };
}
