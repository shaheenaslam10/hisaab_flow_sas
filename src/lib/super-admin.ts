import type { TenantPlan, WorkspaceType } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { requireAuth, type AuthContext } from "@/lib/auth";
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

export interface AdminTenantSummary {
  id: string;
  name: string;
  plan: TenantPlan;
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
  kpis: {
    totalTenants: number;
    suspendedTenants: number;
    totalWorkspaces: number;
    activeUsers: number;
    totalAiCallsUsed: number;
    planBreakdown: Record<TenantPlan, number>;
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
  isActive: boolean;
  updatedAt: string;
}

export async function requireSuperAdmin(req: Request): Promise<AuthContext> {
  const auth = await requireAuth(req);
  if (!auth.user.isSuperAdmin) {
    throw new ApiError(
      403,
      "SUPER_ADMIN_REQUIRED",
      "Platform Super Admin privileges are required"
    );
  }
  return auth;
}

/**
 * Platform-level aggregate overview.
 * PRIVACY RULE: Never queries or returns private tenant transactions, wallet balances, or party details.
 */
export async function getAdminOverview(): Promise<AdminOverviewData> {
  const [tenants, activeUsers, totalWorkspaces] = await Promise.all([
    db.tenant.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        plan: true,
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
  ]);

  const planBreakdown: Record<TenantPlan, number> = {
    FREE: 0,
    PRO: 0,
    ENTERPRISE: 0,
  };

  let suspendedTenants = 0;
  let totalAiCallsUsed = 0;

  const tenantRows: AdminTenantSummary[] = tenants.map((t) => {
    planBreakdown[t.plan] += 1;
    if (t.isSuspended) suspendedTenants += 1;
    totalAiCallsUsed += t.aiCallsUsed;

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

  return {
    storageDriver: getActiveStorageDriver(),
    kpis: {
      totalTenants: tenants.length,
      suspendedTenants,
      totalWorkspaces,
      activeUsers,
      totalAiCallsUsed,
      planBreakdown,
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
    isActive: row.isActive,
    updatedAt: row.updatedAt.toISOString(),
  }));
}
