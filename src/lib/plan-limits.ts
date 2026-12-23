import type { MonetizationMode, TenantPlan } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import {
  getBillingSnapshotForTenant,
  type EffectiveAccessSource,
  type FeatureFlagKey,
  type PlanFeatureFlags,
} from "@/lib/billing";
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
  currentCount: number,
  explicitLimit?: number
): PlanLimitCheckResult {
  const limits = PLAN_LIMITS[plan];
  const limit =
    explicitLimit !== undefined
      ? explicitLimit
      : kind === "workspaces"
        ? limits.maxWorkspaces
        : limits.maxMembers;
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
  effectivePlan: TenantPlan;
  monetizationMode: MonetizationMode;
  accessSource: EffectiveAccessSource;
  isCompFree: boolean;
  compNote: string | null;
  compExpiresAt: string | null;
  periodEnd: string | null;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
  featureFlags: PlanFeatureFlags;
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
  const [tenant, snapshot] = await Promise.all([
    db.tenant.findFirst({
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
    }),
    getBillingSnapshotForTenant(tenantId),
  ]);

  if (!tenant || !snapshot) return null;

  const uniqueMemberIds = new Set<string>();
  for (const ws of tenant.workspaces) {
    for (const m of ws.members) {
      uniqueMemberIds.add(m.userId);
    }
  }

  const eff = snapshot.effective;
  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    plan: tenant.plan,
    effectivePlan: eff.effectivePlan,
    monetizationMode: eff.monetizationMode,
    accessSource: eff.accessSource,
    isCompFree: eff.isCompFree,
    compNote: eff.compNote,
    compExpiresAt: eff.compExpiresAt,
    periodEnd: eff.periodEnd,
    daysRemaining: eff.daysRemaining,
    isExpiringSoon: eff.isExpiringSoon,
    isExpired: eff.isExpired,
    featureFlags: eff.featureFlags,
    workspacesUsed: tenant.workspaces.length,
    maxWorkspaces: eff.maxWorkspaces,
    membersUsed: uniqueMemberIds.size,
    maxMembers: eff.maxMembers,
    aiCallsUsed: tenant.aiCallsUsed,
    aiMonthlyQuota: tenant.aiMonthlyQuota,
  };
}

export async function assertTenantWorkspaceLimit(
  tenantId: string
): Promise<void> {
  const usage = await getTenantPlanUsage(tenantId);
  if (!usage) return;

  const check = checkPlanLimit(
    usage.effectivePlan,
    "workspaces",
    usage.workspacesUsed,
    usage.maxWorkspaces
  );
  if (!check.allowed) {
    throw new ApiError(
      403,
      "PLAN_LIMIT_REACHED",
      `Your ${usage.effectivePlan} plan allows up to ${check.limit} workspaces (currently ${check.current}). Upgrade your plan in Settings to add more spaces.`
    );
  }
}

export async function assertTenantMemberLimit(
  tenantId: string,
  candidateUserId?: string | null
): Promise<void> {
  const [tenant, snapshot] = await Promise.all([
    db.tenant.findFirst({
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
    }),
    getBillingSnapshotForTenant(tenantId),
  ]);

  if (!tenant || !snapshot) return;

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

  const eff = snapshot.effective;
  const check = checkPlanLimit(
    eff.effectivePlan,
    "members",
    uniqueMemberIds.size,
    eff.maxMembers
  );
  if (!check.allowed) {
    throw new ApiError(
      403,
      "PLAN_LIMIT_REACHED",
      `Your ${eff.effectivePlan} plan allows up to ${check.limit} team/family members (currently ${check.current}). Upgrade your plan in Settings to invite more people.`
    );
  }
}

const FEATURE_LABELS: Record<FeatureFlagKey, string> = {
  multiItemInvoices: "Multi-Item Branded Invoices",
  agreementsAndFleet: "Worker Agreements, Fleet & Settlements",
  fullBackups: "Full JSON Workspace Backups",
  csvExport: "CSV Ledger Exports",
};

/**
 * Soft feature gate:
 * - Always allowed in FREE_LAUNCH mode and for active VIP/Comp accounts.
 * - In FREEMIUM mode, blocks creating new gated actions with 403 FEATURE_LOCKED
 *   while preserving full read access to existing data.
 */
export async function assertTenantFeature(
  tenantId: string,
  feature: FeatureFlagKey
): Promise<void> {
  const snapshot = await getBillingSnapshotForTenant(tenantId);
  if (!snapshot) return;

  const eff = snapshot.effective;
  if (eff.monetizationMode === "FREE_LAUNCH" || eff.featureFlags[feature]) {
    return;
  }

  throw new ApiError(
    403,
    "FEATURE_LOCKED",
    `${FEATURE_LABELS[feature]} requires a Pro plan. Upgrade in Settings → Plan & Billing.`
  );
}
