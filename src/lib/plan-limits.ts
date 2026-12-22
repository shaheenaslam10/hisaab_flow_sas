import type { TenantPlan } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";

export interface PlanTierLimits {
  maxWorkspaces: number;
  maxMembers: number;
  aiMonthlyQuota: number;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanTierLimits> = {
  FREE: {
    maxWorkspaces: 2,
    maxMembers: 4,
    aiMonthlyQuota: 100,
  },
  PRO: {
    maxWorkspaces: 10,
    maxMembers: 25,
    aiMonthlyQuota: 1000,
  },
  ENTERPRISE: {
    maxWorkspaces: 999,
    maxMembers: 999,
    aiMonthlyQuota: 10000,
  },
};

export interface PlanLimitCheckResult {
  allowed: boolean;
  plan: TenantPlan;
  kind: "workspaces" | "members";
  current: number;
  limit: number;
}

export function checkPlanLimit(
  plan: TenantPlan,
  kind: "workspaces" | "members",
  currentCount: number
): PlanLimitCheckResult {
  const limits = PLAN_LIMITS[plan];
  const limit = kind === "workspaces" ? limits.maxWorkspaces : limits.maxMembers;
  return {
    allowed: currentCount < limit,
    plan,
    kind,
    current: currentCount,
    limit,
  };
}

export interface TenantPlanUsageDTO {
  tenantId: string;
  tenantName: string;
  plan: TenantPlan;
  workspacesUsed: number;
  maxWorkspaces: number;
  membersUsed: number;
  maxMembers: number;
  aiCallsUsed: number;
  aiMonthlyQuota: number;
}

export async function getTenantPlanUsage(
  tenantId: string
): Promise<TenantPlanUsageDTO | null> {
  const tenant = await db.tenant.findFirst({
    where: { id: tenantId, deletedAt: null },
    select: {
      id: true,
      name: true,
      plan: true,
      aiCallsUsed: true,
      aiMonthlyQuota: true,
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
  });

  if (!tenant) return null;

  const uniqueMemberIds = new Set<string>();
  for (const ws of tenant.workspaces) {
    for (const m of ws.members) {
      uniqueMemberIds.add(m.userId);
    }
  }

  const limits = PLAN_LIMITS[tenant.plan];
  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    plan: tenant.plan,
    workspacesUsed: tenant.workspaces.length,
    maxWorkspaces: limits.maxWorkspaces,
    membersUsed: uniqueMemberIds.size,
    maxMembers: limits.maxMembers,
    aiCallsUsed: tenant.aiCallsUsed,
    aiMonthlyQuota: tenant.aiMonthlyQuota,
  };
}

export async function assertTenantWorkspaceLimit(
  tenantId: string
): Promise<void> {
  const usage = await getTenantPlanUsage(tenantId);
  if (!usage) return;

  const check = checkPlanLimit(usage.plan, "workspaces", usage.workspacesUsed);
  if (!check.allowed) {
    throw new ApiError(
      403,
      "PLAN_LIMIT_REACHED",
      `Your ${usage.plan} plan allows up to ${check.limit} workspaces (currently ${check.current}). Upgrade your plan to add more spaces.`
    );
  }
}

export async function assertTenantMemberLimit(
  tenantId: string,
  candidateUserId?: string | null
): Promise<void> {
  const tenant = await db.tenant.findFirst({
    where: { id: tenantId, deletedAt: null },
    select: {
      plan: true,
      workspaces: {
        where: { isActive: true, deletedAt: null },
        select: {
          members: {
            where: { isActive: true, deletedAt: null },
            select: { userId: true },
          },
        },
      },
    },
  });

  if (!tenant) return;

  const uniqueMemberIds = new Set<string>();
  for (const ws of tenant.workspaces) {
    for (const m of ws.members) {
      uniqueMemberIds.add(m.userId);
    }
  }

  // Existing tenant member joining another workspace in the same tenant does not consume a new seat
  if (candidateUserId && uniqueMemberIds.has(candidateUserId)) {
    return;
  }

  const check = checkPlanLimit(tenant.plan, "members", uniqueMemberIds.size);
  if (!check.allowed) {
    throw new ApiError(
      403,
      "PLAN_LIMIT_REACHED",
      `Your ${tenant.plan} plan allows up to ${check.limit} team/family members (currently ${check.current}). Upgrade your plan to invite more people.`
    );
  }
}
