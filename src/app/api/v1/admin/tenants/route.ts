import { z } from "zod";
import {
  TenantPlan,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import {
  hashPassword,
  normalizeIdentifier,
  normalizePhone,
} from "@/lib/auth";
import { defaultSpaceNameForTemplate } from "@/lib/billing";
import { db } from "@/lib/db";
import { writePlatformAudit } from "@/lib/platform-auth";
import { requireSuperAdmin } from "@/lib/super-admin";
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

const WORKSPACE_TEMPLATE_ENUMS = new Set<string>(
  Object.values(WorkspaceTemplate)
);

const createTenantAccountSchema = z
  .object({
    ownerName: z
      .string()
      .trim()
      .min(2, "Owner name must be at least 2 characters")
      .max(80),
    email: z
      .string()
      .trim()
      .email("Enter a valid email")
      .optional()
      .or(z.literal("")),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number is too short")
      .max(20)
      .optional()
      .or(z.literal("")),
    password: z
      .string()
      .min(8, "Temporary password must be at least 8 characters")
      .max(128),
    tenantName: z.string().trim().min(2).max(100).optional(),
    plan: z.nativeEnum(TenantPlan).default("PRO"),
    isCompFree: z.boolean().default(true),
    compPlan: z.enum(["PRO", "ENTERPRISE"] as const).optional(),
    compNote: z.string().trim().max(200).nullable().optional(),
    compExpiresAt: z.string().datetime().nullable().optional(),
    spaces: z
      .array(
        z.object({
          templateCode: z.string().trim().min(2).max(40),
          name: z.string().trim().min(1).max(100).optional(),
        })
      )
      .min(1, "Select at least one starter workspace")
      .max(10, "Maximum 10 starter workspaces at once"),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: "Provide either an email address or phone number",
    path: ["email"],
  });

function defaultTypeForCode(code: string): WorkspaceType {
  switch (code.toUpperCase()) {
    case "HOME_HOUSEHOLD":
      return "HOME";
    case "WORKSHOP_FLEET":
      return "GODOWN";
    case "CUSTOM":
      return "PERSONAL";
    default:
      return "BUSINESS";
  }
}

export async function POST(req: Request) {
  try {
    const { user: admin } = await requireSuperAdmin(req);
    const rawBody: unknown = await req.json();
    const input = createTenantAccountSchema.parse(rawBody);

    const email = input.email ? normalizeIdentifier(input.email) : null;
    const phone = input.phone ? normalizePhone(input.phone) : null;

    const existing = await db.user.findFirst({
      where: {
        OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
      },
      select: { id: true, email: true, phone: true },
    });
    if (existing) {
      throw new ApiError(
        409,
        "USER_EXISTS",
        existing.email === email
          ? "An account with this email already exists"
          : "An account with this phone number already exists"
      );
    }

    const templateCodes = Array.from(
      new Set(input.spaces.map((s) => s.templateCode.toUpperCase()))
    );
    const dbTemplates = await db.industryTemplate.findMany({
      where: { code: { in: templateCodes }, isActive: true },
    });
    const dbTemplateMap = new Map(dbTemplates.map((t) => [t.code, t]));

    const passwordHash = await hashPassword(input.password);
    const tenantName = input.tenantName?.trim() || `${input.ownerName}'s Group`;
    const compPlan: TenantPlan | null = input.isCompFree
      ? (input.compPlan ?? (input.plan === "ENTERPRISE" ? "ENTERPRISE" : "PRO"))
      : null;
    const compExpiresAt =
      input.isCompFree && input.compExpiresAt
        ? new Date(input.compExpiresAt)
        : null;

    const aiQuotaByPlan: Record<TenantPlan, number> = {
      FREE: 100,
      PRO: 1000,
      ENTERPRISE: 10000,
    };

    const created = await db.$transaction(async (tx) => {
      const owner = await tx.user.create({
        data: {
          name: input.ownerName,
          email,
          phone,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      });

      const effectiveStoredPlan: TenantPlan = input.isCompFree
        ? (compPlan ?? "PRO")
        : input.plan;

      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          ownerUserId: owner.id,
          plan: effectiveStoredPlan,
          subscriptionStatus:
            !input.isCompFree && input.plan !== "FREE" ? "ACTIVE" : "FREE",
          isCompFree: input.isCompFree,
          compPlan,
          compNote: input.isCompFree ? input.compNote?.trim() || null : null,
          compExpiresAt,
          aiMonthlyQuota: aiQuotaByPlan[effectiveStoredPlan],
        },
      });

      const createdSpaces: Array<{
        id: string;
        name: string;
        type: WorkspaceType;
        template: WorkspaceTemplate;
      }> = [];

      for (const space of input.spaces) {
        const code = space.templateCode.toUpperCase();
        const dbTpl = dbTemplateMap.get(code);
        const wsType: WorkspaceType = dbTpl
          ? dbTpl.defaultWorkspaceType
          : defaultTypeForCode(code);
        const rawEnum: WorkspaceTemplate = WORKSPACE_TEMPLATE_ENUMS.has(code)
          ? (code as WorkspaceTemplate)
          : "CUSTOM";
        const normalizedTemplate = normalizeWorkspaceTemplateForType(
          wsType,
          rawEnum
        );
        const wsName =
          space.name?.trim() ||
          defaultSpaceNameForTemplate(code, dbTpl?.name);
        const initialModules = parseEnabledModules(dbTpl?.defaultModules);

        const ws = await tx.workspace.create({
          data: {
            tenantId: tenant.id,
            name: wsName,
            type: wsType,
            template: normalizedTemplate,
            currency: "PKR",
            ...(initialModules ? { enabledModules: initialModules } : {}),
          },
        });

        await tx.workspaceMember.create({
          data: {
            workspaceId: ws.id,
            userId: owner.id,
            role: "PRIMARY_OWNER",
            canViewProfit: true,
            isActive: true,
          },
        });

        await seedStarterWallet(ws.id, owner.id, normalizedTemplate, tx);
        if (dbTpl) {
          await applyTemplateCategoriesToWorkspace(
            ws.id,
            parseTemplateCategoriesJson(dbTpl.defaultCategories),
            tx
          );
        } else {
          await seedDefaultCategories(ws.id, normalizedTemplate, tx);
        }

        createdSpaces.push({
          id: ws.id,
          name: ws.name,
          type: ws.type,
          template: ws.template,
        });
      }

      await writePlatformAudit(
        {
          adminId: admin.id,
          action: "ADMIN_TENANT_CREATED",
          entityType: "Tenant",
          entityId: tenant.id,
          metadata: {
            tenantName: tenant.name,
            ownerEmail: owner.email,
            ownerPhone: owner.phone,
            plan: tenant.plan,
            isCompFree: tenant.isCompFree,
            compPlan: tenant.compPlan,
            compNote: tenant.compNote,
            compExpiresAt: compExpiresAt ? compExpiresAt.toISOString() : null,
            spaceCount: createdSpaces.length,
          },
        },
        tx
      );

      return { owner, tenant, workspaces: createdSpaces };
    });

    return apiSuccess(
      {
        tenantId: created.tenant.id,
        tenantName: created.tenant.name,
        plan: created.tenant.plan,
        isCompFree: created.tenant.isCompFree,
        compPlan: created.tenant.compPlan,
        compNote: created.tenant.compNote,
        compExpiresAt: created.tenant.compExpiresAt
          ? created.tenant.compExpiresAt.toISOString()
          : null,
        owner: created.owner,
        workspaces: created.workspaces,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
