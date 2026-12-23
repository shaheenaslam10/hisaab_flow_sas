import { z } from "zod";
import { WorkspaceTemplate, WorkspaceType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import {
  createSession,
  hashPassword,
  normalizeIdentifier,
  normalizePhone,
  setSessionCookie,
} from "@/lib/auth";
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
import { parseEnabledModules } from "@/lib/workspace-modules";
import { getUserWorkspaces } from "@/lib/workspace-queries";

const WORKSPACE_TEMPLATE_ENUMS = new Set<string>(
  Object.values(WorkspaceTemplate)
);

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number is too short")
      .max(20)
      .optional()
      .or(z.literal("")),
    password: z.string().min(6, "Password must be at least 6 characters").max(128),
    tenantName: z.string().trim().min(2).max(100).optional(),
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
      return { name: "Home Expenses", type: "HOME" };
    case "WORKSHOP_FLEET":
      return { name: "Godown & Workshop", type: "GODOWN" };
    case "RETAIL_GENERAL":
      return { name: "Main Retail Shop", type: "BUSINESS" };
    default:
      return { name: "My Workspace", type: "PERSONAL" };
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
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { id: true, email: true, phone: true },
    });

    if (existing) {
      throw new ApiError(
        409,
        "USER_EXISTS",
        existing.email === email && email
          ? "An account with this email already exists"
          : "An account with this phone number already exists"
      );
    }

    const requestedCode = (
      input.templateCode ??
      input.template ??
      "FURNITURE_SHOP"
    ).toUpperCase();

    const dbTemplate = await db.industryTemplate.findFirst({
      where: { code: requestedCode, isActive: true },
    });

    const template: WorkspaceTemplate = WORKSPACE_TEMPLATE_ENUMS.has(
      requestedCode
    )
      ? (requestedCode as WorkspaceTemplate)
      : "CUSTOM";
    const defaults = defaultWorkspaceForTemplate(template);
    const workspaceName =
      input.workspaceName ?? (dbTemplate ? dbTemplate.name : defaults.name);
    const workspaceType =
      input.workspaceType ??
      (dbTemplate ? dbTemplate.defaultWorkspaceType : defaults.type);
    const tenantName = input.tenantName ?? `${input.name}'s Organization`;
    const passwordHash = await hashPassword(input.password);

    const initialModules = parseEnabledModules(dbTemplate?.defaultModules);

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
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          tenantId: tenant.id,
          name: workspaceName,
          type: workspaceType,
          template,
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
          tenantId: tenant.id,
          workspaceId: workspace.id,
          actorUserId: user.id,
          action: "WORKSPACE_CREATED",
          entityType: "Workspace",
          entityId: workspace.id,
          metadata: {
            source: "register",
            workspaceName: workspace.name,
            template: workspace.template,
          },
        },
        tx
      );

      return { user };
    });

    const { token, session } = await createSession(
      created.user.id,
      req.headers.get("user-agent")
    );
    const workspaces = await getUserWorkspaces(created.user.id);

    const response = apiSuccess(
      {
        user: created.user,
        token,
        workspaces,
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
