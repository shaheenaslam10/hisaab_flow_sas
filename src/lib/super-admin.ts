import {
  Prisma,
  type BillingCycle,
  type MonetizationMode,
  type SubscriptionStatus,
  type TenantPlan,
  type WorkspaceType,
} from "@/generated/prisma/client";
import { getPlatformBillingConfig } from "@/lib/billing";
import { db } from "@/lib/db";
import {
  getActiveStorageDriver,
  type StorageDriverMode,
} from "@/lib/storage";
import {
  DEFAULT_INDUSTRY_TEMPLATES,
  parseTemplateCategoriesJson,
  type TemplateCategorySeed,
} from "@/lib/template-seeds";
import {
  parseEnabledModules,
  type WorkspaceModules,
} from "@/lib/workspace-modules";

export interface AdminTenantSummary {
  id: string;
  name: string;
  plan: TenantPlan;
  subscriptionStatus: SubscriptionStatus;
  billingCycle: BillingCycle | null;
  currentPeriodEnd: string | null;
  isCompFree: boolean;
  compPlan: TenantPlan | null;
  compNote: string | null;
  compExpiresAt: string | null;
  isSuspended: boolean;
  aiMonthlyQuota: number;
  aiCallsUsed: number;
  aiQuotaResetAt: string;
  ownerName: string;
  ownerContact: string;
  workspaceCount: number;
  activeMemberCount: number;
  createdAt: string;
}

export interface AdminOverviewData {
  storageDriver: StorageDriverMode;
  monetizationMode: MonetizationMode;
  kpis: {
    totalTenants: number;
    suspendedTenants: number;
    totalWorkspaces: number;
    activeUsers: number;
    totalAiCallsUsed: number;
    planBreakdown: Record<TenantPlan, number>;
    activePaidCount: number;
    vipCompCount: number;
    pendingProofsCount: number;
    expiringSoonCount: number;
    approvedRevenuePkr: string;
  };
  tenants: AdminTenantSummary[];
}

export interface IndustryTemplateItem {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  defaultWorkspaceType: WorkspaceType;
  defaultCategories: TemplateCategorySeed[];
  defaultModules: Partial<WorkspaceModules> | null;
  isActive: boolean;
  updatedAt: string;
}

export { requireSuperAdmin } from "./platform-auth";

/**
 * Platform-level aggregate overview.
 * PRIVACY RULE: Never queries or returns private tenant transactions, wallet balances, or party details.
 */
export async function getAdminOverview(): Promise<AdminOverviewData> {
  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    tenants,
    activeUsers,
    totalWorkspaces,
    billingConfig,
    pendingProofsCount,
    approvedRevenueAgg,
  ] = await Promise.all([
    db.tenant.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        plan: true,
        subscriptionStatus: true,
        billingCycle: true,
        currentPeriodEnd: true,
        isCompFree: true,
        compPlan: true,
        compNote: true,
        compExpiresAt: true,
        isSuspended: true,
        aiMonthlyQuota: true,
        aiCallsUsed: true,
        aiQuotaResetAt: true,
        createdAt: true,
        owner: {
          select: {
            name: true,
            email: true,
            phone: true,
          },
        },
        workspaces: {
          where: { isActive: true, deletedAt: null },
          select: {
            id: true,
            members: {
              where: { isActive: true, deletedAt: null },
              select: { userId: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.user.count({
      where: { isActive: true, deletedAt: null },
    }),
    db.workspace.count({
      where: { isActive: true, deletedAt: null, tenant: { deletedAt: null } },
    }),
    getPlatformBillingConfig(),
    db.subscriptionPayment.count({
      where: { status: "PENDING" },
    }),
    db.subscriptionPayment.aggregate({
      where: { status: "APPROVED" },
      _sum: { amountPkr: true },
    }),
  ]);

  const planBreakdown: Record<TenantPlan, number> = {
    FREE: 0,
    PRO: 0,
    ENTERPRISE: 0,
  };

  let suspendedTenants = 0;
  let totalAiCallsUsed = 0;
  let activePaidCount = 0;
  let vipCompCount = 0;
  let expiringSoonCount = 0;

  const tenantRows: AdminTenantSummary[] = tenants.map((t) => {
    planBreakdown[t.plan] += 1;
    if (t.isSuspended) suspendedTenants += 1;
    totalAiCallsUsed += t.aiCallsUsed;

    const compActive =
      t.isCompFree && (!t.compExpiresAt || t.compExpiresAt > now);
    if (compActive) {
      vipCompCount += 1;
    } else if (
      t.subscriptionStatus === "ACTIVE" &&
      t.plan !== "FREE" &&
      (!t.currentPeriodEnd || t.currentPeriodEnd > now)
    ) {
      activePaidCount += 1;
      if (t.currentPeriodEnd && t.currentPeriodEnd <= sevenDaysFromNow) {
        expiringSoonCount += 1;
      }
    }

    const uniqueUserIds = new Set<string>();
    for (const ws of t.workspaces) {
      for (const m of ws.members) {
        uniqueUserIds.add(m.userId);
      }
    }

    return {
      id: t.id,
      name: t.name,
      plan: t.plan,
      subscriptionStatus: t.subscriptionStatus,
      billingCycle: t.billingCycle,
      currentPeriodEnd: t.currentPeriodEnd
        ? t.currentPeriodEnd.toISOString()
        : null,
      isCompFree: t.isCompFree,
      compPlan: t.compPlan,
      compNote: t.compNote,
      compExpiresAt: t.compExpiresAt ? t.compExpiresAt.toISOString() : null,
      isSuspended: t.isSuspended,
      aiMonthlyQuota: t.aiMonthlyQuota,
      aiCallsUsed: t.aiCallsUsed,
      aiQuotaResetAt: t.aiQuotaResetAt.toISOString(),
      ownerName: t.owner.name,
      ownerContact: t.owner.phone ?? t.owner.email ?? "No contact",
      workspaceCount: t.workspaces.length,
      activeMemberCount: uniqueUserIds.size,
      createdAt: t.createdAt.toISOString(),
    };
  });

  const approvedRevenue =
    approvedRevenueAgg._sum.amountPkr ?? new Prisma.Decimal(0);

  return {
    storageDriver: getActiveStorageDriver(),
    monetizationMode: billingConfig.monetizationMode,
    kpis: {
      totalTenants: tenants.length,
      suspendedTenants,
      totalWorkspaces,
      activeUsers,
      totalAiCallsUsed,
      planBreakdown,
      activePaidCount,
      vipCompCount,
      pendingProofsCount,
      expiringSoonCount,
      approvedRevenuePkr: approvedRevenue.toFixed(2),
    },
    tenants: tenantRows,
  };
}

export async function listIndustryTemplates(options?: {
  activeOnly?: boolean;
}): Promise<IndustryTemplateItem[]> {
  const rows = await db.industryTemplate.findMany({
    where: options?.activeOnly ? { isActive: true } : undefined,
    orderBy: { createdAt: "asc" },
  });

  if (rows.length === 0) {
    return DEFAULT_INDUSTRY_TEMPLATES.map((tpl) => ({
      id: `builtin-${tpl.code}`,
      code: tpl.code,
      name: tpl.name,
      description: tpl.description,
      icon: tpl.icon,
      defaultWorkspaceType: tpl.defaultWorkspaceType,
      defaultCategories: tpl.defaultCategories,
      defaultModules: null,
      isActive: true,
      updatedAt: new Date(0).toISOString(),
    }));
  }

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    icon: row.icon,
    defaultWorkspaceType: row.defaultWorkspaceType,
    defaultCategories: parseTemplateCategoriesJson(row.defaultCategories),
    defaultModules: parseEnabledModules(row.defaultModules),
    isActive: row.isActive,
    updatedAt: row.updatedAt.toISOString(),
  }));
}
