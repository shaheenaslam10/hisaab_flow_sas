import { z } from "zod";
import {
  TenantPlan,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import {
  createSession,
  hashPassword,
  normalizeIdentifier,
  normalizePhone,
  setSessionCookie,
} from "@/lib/auth";
import {
  defaultSpaceNameForTemplate,
  getPlanConfigsMap,
  getPlatformBillingConfig,
} from "@/lib/billing";
import { db } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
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

const spaceSelectionSchema = z.object({
  templateCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(1).max(100).optional(),
});

const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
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
      .min(8, "Password must be at least 8 characters")
      .max(128),
    tenantName: z.string().trim().min(2).max(100).optional(),
    spaces: z.array(spaceSelectionSchema).min(1).max(10).optional(),
    selectedPlan: z.nativeEnum(TenantPlan).optional(),
    startTrial: z.boolean().optional(),
    // Legacy backward-compatible single-space payload fields
    workspaceName: z.string().trim().min(2).max(100).optional(),
    workspaceType: z.nativeEnum(WorkspaceType).optional(),
    template: z.nativeEnum(WorkspaceTemplate).optional(),
    templateCode: z.string().trim().min(2).max(40).optional(),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Provide either an email address or a phone number",
    path: ["email"],
  });

function defaultWorkspaceForTemplate(template: WorkspaceTemplate): {
  name: string;
  type: WorkspaceType;
} {
  switch (template) {
    case "FURNITURE_SHOP":
      return { name: "Main Furniture Shop", type: "BUSINESS" };
    case "HOME_HOUSEHOLD":
      return { name: "Family Home", type: "HOME" };
    case "WORKSHOP_FLEET":
      return { name: "Godown & Workshop", type: "GODOWN" };
    case "RETAIL_GENERAL":
      return { name: "General Retail Shop", type: "BUSINESS" };
    default:
      return { name: "Personal Wallet", type: "PERSONAL" };
  }
}

export async function POST(req: Request) {
  try {
    const limit = checkRateLimit({
      key: `register:${getClientIp(req)}`,
      maxAttempts: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitExceededResponse(limit.retryAfterSeconds);
    }

    const rawBody: unknown = await req.json();
    const input = registerSchema.parse(rawBody);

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

    const [billingConfig, planMap] = await Promise.all([
      getPlatformBillingConfig(),
      getPlanConfigsMap(),
    ]);

    // Build normalized space requests (multi-select `spaces[]` or legacy single-space fields)
    const rawSpaces =
      input.spaces && input.spaces.length > 0
        ? input.spaces
        : [
            {
              templateCode: (
                input.templateCode ??
                input.template ??
                "FURNITURE_SHOP"
              ).toUpperCase(),
              name: input.workspaceName,
            },
          ];

    // Resolve plan & enforce exact starter workspace cap server-side
    const now = new Date();
    let initialPlan: TenantPlan = "FREE";
    let initialSubStatus: "FREE" | "TRIAL" = "FREE";
    let trialEndsAt: Date | null = null;
    let maxAllowedSpaces = Math.max(10, planMap.PRO.maxWorkspaces);

    if (billingConfig.monetizationMode === "FREEMIUM") {
      const wantsTrial =
        Boolean(input.startTrial) &&
        billingConfig.trialDays > 0 &&
        (input.selectedPlan === "PRO" || input.selectedPlan === "ENTERPRISE");

      if (wantsTrial && input.selectedPlan) {
        initialPlan = input.selectedPlan;
        initialSubStatus = "TRIAL";
        trialEndsAt = new Date(
          now.getTime() + billingConfig.trialDays * 24 * 60 * 60 * 1000
        );
        maxAllowedSpaces = planMap[initialPlan].maxWorkspaces;
      } else {
        initialPlan = "FREE";
        initialSubStatus = "FREE";
        maxAllowedSpaces = planMap.FREE.maxWorkspaces;
      }
    }

    if (rawSpaces.length > maxAllowedSpaces) {
      throw new ApiError(
        403,
        "PLAN_LIMIT_REACHED",
        `Your selected plan allows up to ${maxAllowedSpaces} starter workspaces. Choose fewer spaces or start a Pro trial.`
      );
    }

    const uniqueCodes = Array.from(
      new Set(rawSpaces.map((s) => s.templateCode.toUpperCase()))
    );
    const dbTemplates = await db.industryTemplate.findMany({
      where: { code: { in: uniqueCodes }, isActive: true },
    });
    const dbTemplateMap = new Map(dbTemplates.map((t) => [t.code, t]));

    const tenantName = input.tenantName?.trim() || `${input.name}'s Group`;
    const passwordHash = await hashPassword(input.password);

    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email,
          phone,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
        },
      });

      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          ownerUserId: user.id,
          plan: initialPlan,
          subscriptionStatus: initialSubStatus,
          trialEndsAt,
        },
      });

      const createdSpaces: Array<{ id: string; name: string; type: WorkspaceType }> = [];

      for (let i = 0; i < rawSpaces.length; i += 1) {
        const spaceReq = rawSpaces[i];
        const code = spaceReq.templateCode.toUpperCase();
        const dbTpl = dbTemplateMap.get(code);
        const rawEnum: WorkspaceTemplate = WORKSPACE_TEMPLATE_ENUMS.has(code)
          ? (code as WorkspaceTemplate)
          : "CUSTOM";
        const defaults = defaultWorkspaceForTemplate(rawEnum);

        // Derive space type strictly from its template (legacy single-space may supply workspaceType)
        const workspaceType: WorkspaceType = dbTpl
          ? dbTpl.defaultWorkspaceType
          : !input.spaces && input.workspaceType
            ? input.workspaceType
            : defaults.type;

        const normalizedTemplate = normalizeWorkspaceTemplateForType(
          workspaceType,
          rawEnum
        );
        const workspaceName =
          spaceReq.name?.trim() ||
          defaultSpaceNameForTemplate(code, dbTpl?.name ?? defaults.name);
        const initialModules = parseEnabledModules(dbTpl?.defaultModules);

        const workspace = await tx.workspace.create({
          data: {
            tenantId: tenant.id,
            name: workspaceName,
            type: workspaceType,
            template: normalizedTemplate,
            currency: "PKR",
            ...(initialModules ? { enabledModules: initialModules } : {}),
          },
        });

        await tx.workspaceMember.create({
          data: {
            workspaceId: workspace.id,
            userId: user.id,
            role: "PRIMARY_OWNER",
            canViewProfit: true,
            isActive: true,
          },
        });

        await seedStarterWallet(workspace.id, user.id, normalizedTemplate, tx);
        if (dbTpl) {
          await applyTemplateCategoriesToWorkspace(
            workspace.id,
            parseTemplateCategoriesJson(dbTpl.defaultCategories),
            tx
          );
        } else {
          await seedDefaultCategories(workspace.id, normalizedTemplate, tx);
        }

        await writeAuditLog(
          {
            tenantId: tenant.id,
            workspaceId: workspace.id,
            actorUserId: user.id,
            action: "WORKSPACE_CREATED",
            entityType: "Workspace",
            entityId: workspace.id,
            metadata: {
              name: workspace.name,
              type: workspace.type,
              template: workspace.template,
              templateCode: code,
              via: "REGISTER",
              plan: initialPlan,
              subscriptionStatus: initialSubStatus,
            },
          },
          tx
        );

        createdSpaces.push({
          id: workspace.id,
          name: workspace.name,
          type: workspace.type,
        });
      }

      return { user, createdSpaces };
    });

    const { token, session } = await createSession(
      created.user.id,
      req.headers.get("user-agent")
    );
    const workspaces = await getUserWorkspaces(created.user.id);
    const redirectTo = created.createdSpaces.length > 1 ? "/spaces" : "/";

    const response = apiSuccess(
      {
        user: created.user,
        token,
        workspaces,
        redirectTo,
      },
      {},
      201
    );
    setSessionCookie(response, token, session.expiresAt);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
