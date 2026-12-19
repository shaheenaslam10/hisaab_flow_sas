import type {
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";

export type EffectiveRole = WorkspaceRole | "SUPER_ADMIN";

export type WorkspacePermission =
  | "workspace:read"
  | "workspace:manage"
  | "workspace:override"
  | "members:read"
  | "members:manage"
  | "profit:view"
  | "ledger:write"
  | "wallet:own_transfers"
  | "wallets:manage"
  | "parties:manage"
  | "categories:manage"
  | "worklog:submit"
  | "approvals:review"
  | "transactions:void";

export const ROLE_HIERARCHY: Record<EffectiveRole, number> = {
  SUPER_ADMIN: 100,
  PRIMARY_OWNER: 60,
  CO_OWNER: 50,
  PARTNER: 45,
  MANAGER: 35,
  SALESMAN: 30,
  CUSTODIAN: 20,
  CONTRIBUTOR: 10,
};

const ROLE_PERMISSIONS: Record<WorkspaceRole, readonly WorkspacePermission[]> = {
  PRIMARY_OWNER: [
    "workspace:read",
    "workspace:manage",
    "workspace:override",
    "members:read",
    "members:manage",
    "profit:view",
    "ledger:write",
    "wallet:own_transfers",
    "wallets:manage",
    "parties:manage",
    "categories:manage",
    "worklog:submit",
    "approvals:review",
    "transactions:void",
  ],
  CO_OWNER: [
    "workspace:read",
    "workspace:manage",
    "members:read",
    "members:manage",
    "profit:view",
    "ledger:write",
    "wallet:own_transfers",
    "wallets:manage",
    "parties:manage",
    "categories:manage",
    "worklog:submit",
    "approvals:review",
    "transactions:void",
  ],
  PARTNER: [
    "workspace:read",
    "members:read",
    "profit:view",
    "ledger:write",
    "wallet:own_transfers",
    "wallets:manage",
    "parties:manage",
    "categories:manage",
    "worklog:submit",
    "approvals:review",
  ],
  MANAGER: [
    "workspace:read",
    "members:read",
    "ledger:write",
    "wallet:own_transfers",
    "wallets:manage",
    "parties:manage",
    "categories:manage",
    "worklog:submit",
    "approvals:review",
  ],
  SALESMAN: [
    "workspace:read",
    "ledger:write",
    "wallet:own_transfers",
    "parties:manage",
    "worklog:submit",
  ],
  CUSTODIAN: ["workspace:read", "wallet:own_transfers"],
  CONTRIBUTOR: ["workspace:read", "worklog:submit"],
};

export interface WorkspaceAccessContext {
  userId: string;
  workspace: Workspace;
  member: WorkspaceMember | null;
  memberRole: WorkspaceRole | null;
  effectiveRole: EffectiveRole;
  isSuperAdmin: boolean;
  canViewProfit: boolean;
  canApprove: boolean;
  canVoid: boolean;
  canManageWallets: boolean;
  canManageParties: boolean;
  isCustodianScoped: boolean;
  isContributorScoped: boolean;
}

export function hasRolePermission(
  role: WorkspaceRole,
  permission: WorkspacePermission,
  canViewProfit: boolean
): boolean {
  if (role === "PRIMARY_OWNER") {
    return true;
  }

  if (permission === "profit:view") {
    return (role === "CO_OWNER" || role === "PARTNER") && canViewProfit;
  }

  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canManageTargetRole(
  actorRole: EffectiveRole,
  targetRole: WorkspaceRole
): boolean {
  if (actorRole === "SUPER_ADMIN" || actorRole === "PRIMARY_OWNER") {
    return true;
  }

  if (actorRole === "CO_OWNER") {
    return targetRole !== "PRIMARY_OWNER";
  }

  return false;
}

export async function requireWorkspaceRole(
  userId: string,
  workspaceId: string,
  requiredPermission: WorkspacePermission
): Promise<WorkspaceAccessContext> {
  const [user, workspaceRow] = await Promise.all([
    db.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: { id: true, isSuperAdmin: true },
    }),
    db.workspace.findFirst({
      where: { id: workspaceId, isActive: true, deletedAt: null },
      include: {
        tenant: {
          select: {
            id: true,
            isSuspended: true,
            deletedAt: true,
          },
        },
      },
    }),
  ]);

  if (!user) {
    throw new ApiError(401, "UNAUTHORIZED", "Account not found or inactive");
  }

  if (!workspaceRow || workspaceRow.tenant.deletedAt !== null) {
    throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found");
  }

  if (workspaceRow.tenant.isSuspended && !user.isSuperAdmin) {
    throw new ApiError(
      403,
      "TENANT_SUSPENDED",
      "This organization account is currently suspended. Contact platform support."
    );
  }

  const { tenant: _tenant, ...workspace } = workspaceRow;
  void _tenant;

  const member = await db.workspaceMember.findFirst({
    where: {
      workspaceId,
      userId,
      isActive: true,
      deletedAt: null,
    },
  });

  if (!member) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have access to this workspace"
    );
  }

  const allowed = hasRolePermission(
    member.role,
    requiredPermission,
    member.canViewProfit
  );

  if (!allowed) {
    throw new ApiError(
      403,
      "INSUFFICIENT_PERMISSIONS",
      "Your role in this workspace does not allow this action"
    );
  }

  return {
    userId: user.id,
    workspace,
    member,
    memberRole: member.role,
    effectiveRole: member.role,
    isSuperAdmin: user.isSuperAdmin,
    canViewProfit: member.role === "PRIMARY_OWNER" || member.canViewProfit,
    canApprove: hasRolePermission(
      member.role,
      "approvals:review",
      member.canViewProfit
    ),
    canVoid: hasRolePermission(
      member.role,
      "transactions:void",
      member.canViewProfit
    ),
    canManageWallets: hasRolePermission(
      member.role,
      "wallets:manage",
      member.canViewProfit
    ),
    canManageParties: hasRolePermission(
      member.role,
      "parties:manage",
      member.canViewProfit
    ),
    isCustodianScoped: member.role === "CUSTODIAN",
    isContributorScoped: member.role === "CONTRIBUTOR",
  };
}
