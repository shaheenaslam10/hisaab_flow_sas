import type {
  TenantPlan,
  WorkspaceRole,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  parseEnabledModules,
  type WorkspaceModules,
} from "@/lib/workspace-modules";

export interface UserWorkspaceSummary {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantPlan: TenantPlan;
  name: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  currency: string;
  enabledModules: Partial<WorkspaceModules> | null;
  role: WorkspaceRole;
  canViewProfit: boolean;
  scopeNote: string | null;
}

export async function getUserWorkspaces(
  userId: string
): Promise<UserWorkspaceSummary[]> {
  const memberships = await db.workspaceMember.findMany({
    where: {
      userId,
      isActive: true,
      deletedAt: null,
      workspace: {
        isActive: true,
        deletedAt: null,
        tenant: {
          deletedAt: null,
        },
      },
    },
    include: {
      workspace: {
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              plan: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return memberships.map((membership) => ({
    id: membership.workspace.id,
    tenantId: membership.workspace.tenant.id,
    tenantName: membership.workspace.tenant.name,
    tenantPlan: membership.workspace.tenant.plan,
    name: membership.workspace.name,
    type: membership.workspace.type,
    template: membership.workspace.template,
    currency: membership.workspace.currency,
    enabledModules: parseEnabledModules(membership.workspace.enabledModules),
    role: membership.role,
    canViewProfit:
      membership.role === "PRIMARY_OWNER" || membership.canViewProfit,
    scopeNote: membership.scopeNote,
  }));
}
