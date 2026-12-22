import { z } from "zod";
import { WorkspaceTemplate, WorkspaceType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertTenantWorkspaceLimit } from "@/lib/plan-limits";
import {
  applyTemplateCategoriesToWorkspace,
  parseTemplateCategoriesJson,
  seedDefaultCategories,
  seedStarterWallet,
} from "@/lib/template-seeds";
import {
  normalizeWorkspaceTemplateForType,
  parseEnabledModules,
} from "@/lib/workspace-modules";
import { getUserWorkspaces } from "@/lib/workspace-queries";

const WORKSPACE_TEMPLATE_ENUMS = new Set<string>(
  Object.values(WorkspaceTemplate)
);

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(100),
  type: z.nativeEnum(WorkspaceType),
  template: z.nativeEnum(WorkspaceTemplate).default("CUSTOM"),
  templateCode: z.string().trim().min(2).max(40).optional(),
  currency: z.string().trim().min(3).max(5).default("PKR"),
  tenantId: z.string().trim().min(1).optional(),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth(req);
    const workspaces = await getUserWorkspaces(user.id);
    return apiSuccess(workspaces, { count: workspaces.length });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth(req);
    const rawBody: unknown = await req.json();
    const input = createWorkspaceSchema.parse(rawBody);

    let targetTenantId = input.tenantId;

    if (targetTenantId) {
      const tenant = await db.tenant.findFirst({
        where: { id: targetTenantId, deletedAt: null },
        include: {
          workspaces: {
            where: { deletedAt: null },
            include: {
              members: {
                where: {
                  userId: user.id,
                  isActive: true,
                  deletedAt: null,
                  role: { in: ["PRIMARY_OWNER", "CO_OWNER"] },
                },
                select: { id: true },
              },
            },
          },
        },
      });

      if (!tenant) {
        throw new ApiError(404, "TENANT_NOT_FOUND", "Tenant not found");
      }

      const canCreateInTenant =
        tenant.ownerUserId === user.id ||
        tenant.workspaces.some((ws) => ws.members.length > 0);

      if (!canCreateInTenant) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "You do not have permission to add workspaces to this organization"
        );
      }
    } else {
      const ownedTenant = await db.tenant.findFirst({
        where: { ownerUserId: user.id, deletedAt: null },
        orderBy: { createdAt: "asc" },
      });

      if (ownedTenant) {
        targetTenantId = ownedTenant.id;
      } else {
        const ownerMembership = await db.workspaceMember.findFirst({
          where: {
            userId: user.id,
            isActive: true,
            deletedAt: null,
            role: { in: ["PRIMARY_OWNER", "CO_OWNER"] },
            workspace: { deletedAt: null, tenant: { deletedAt: null } },
          },
          include: {
            workspace: { select: { tenantId: true } },
          },
        });

        if (ownerMembership) {
          targetTenantId = ownerMembership.workspace.tenantId;
        }
      }
    }

    if (targetTenantId) {
      await assertTenantWorkspaceLimit(targetTenantId);
    }

    const requestedCode = (
      input.templateCode ?? input.template
    ).toUpperCase();
    const rawEnumTemplate: WorkspaceTemplate = WORKSPACE_TEMPLATE_ENUMS.has(
      requestedCode
    )
      ? (requestedCode as WorkspaceTemplate)
      : "CUSTOM";
    const resolvedEnumTemplate = normalizeWorkspaceTemplateForType(
      input.type,
      rawEnumTemplate
    );
    const lookupCode =
      resolvedEnumTemplate !== rawEnumTemplate
        ? resolvedEnumTemplate
        : requestedCode;
    const dbTemplate = await db.industryTemplate.findFirst({
      where: { code: lookupCode, isActive: true },
    });
    const initialModules = parseEnabledModules(dbTemplate?.defaultModules);

    const created = await db.$transaction(async (tx) => {
      let resolvedTenantId = targetTenantId;
      if (!resolvedTenantId) {
        const newTenant = await tx.tenant.create({
          data: {
            name: `${user.name}'s Organization`,
            ownerUserId: user.id,
          },
        });
        resolvedTenantId = newTenant.id;
      }

      const workspace = await tx.workspace.create({
        data: {
          tenantId: resolvedTenantId,
          name: input.name,
          type: input.type,
          template: resolvedEnumTemplate,
          currency: input.currency.toUpperCase(),
          ...(initialModules ? { enabledModules: initialModules } : {}),
        },
        include: {
          tenant: { select: { id: true, name: true, plan: true } },
        },
      });

      const membership = await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: "PRIMARY_OWNER",
          canViewProfit: true,
        },
      });

      const customCategories = dbTemplate
        ? parseTemplateCategoriesJson(dbTemplate.defaultCategories)
        : [];
      if (customCategories.length > 0) {
        await applyTemplateCategoriesToWorkspace(
          workspace.id,
          customCategories,
          tx
        );
      } else {
        await seedDefaultCategories(workspace.id, workspace.template, tx);
      }
      await seedStarterWallet(workspace.id, user.id, workspace.template, tx);

      await writeAuditLog(
        {
          tenantId: resolvedTenantId,
          workspaceId: workspace.id,
          actorUserId: user.id,
          action: "WORKSPACE_CREATED",
          entityType: "Workspace",
          entityId: workspace.id,
          metadata: {
            name: workspace.name,
            type: workspace.type,
            template: workspace.template,
          },
        },
        tx
      );

      return { workspace, membership };
    });

    return apiSuccess(
      {
        id: created.workspace.id,
        tenantId: created.workspace.tenant.id,
        tenantName: created.workspace.tenant.name,
        tenantPlan: created.workspace.tenant.plan,
        name: created.workspace.name,
        type: created.workspace.type,
        template: created.workspace.template,
        currency: created.workspace.currency,
        enabledModules: parseEnabledModules(created.workspace.enabledModules),
        role: created.membership.role,
        canViewProfit: created.membership.canViewProfit,
        scopeNote: created.membership.scopeNote,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
