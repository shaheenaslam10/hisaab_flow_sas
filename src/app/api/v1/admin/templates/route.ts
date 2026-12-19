import { z } from "zod";
import { CategoryKind, WorkspaceType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { listIndustryTemplates, requireSuperAdmin } from "@/lib/super-admin";
import { parseTemplateCategoriesJson } from "@/lib/template-seeds";

const templateCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  kind: z.nativeEnum(CategoryKind),
  icon: z.string().trim().min(1).max(40).default("receipt"),
  color: z.string().trim().min(4).max(20).default("#141413"),
});

const createTemplateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, "_")),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(260),
  icon: z.string().trim().min(1).max(40).default("layers"),
  defaultWorkspaceType: z.nativeEnum(WorkspaceType).default("BUSINESS"),
  defaultCategories: z.array(templateCategorySchema).min(1).max(25),
  isActive: z.boolean().optional(),
});

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
    const templates = await listIndustryTemplates({ activeOnly: false });
    return apiSuccess(templates);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireSuperAdmin(req);
    const rawBody: unknown = await req.json();
    const input = createTemplateSchema.parse(rawBody);

    const duplicate = await db.industryTemplate.findUnique({
      where: { code: input.code },
      select: { id: true },
    });

    if (duplicate) {
      throw new ApiError(
        409,
        "TEMPLATE_CODE_EXISTS",
        `Template code "${input.code}" already exists`
      );
    }

    const platformTenant = await db.tenant.findFirst({
      where: { deletedAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const created = await db.$transaction(async (tx) => {
      const row = await tx.industryTemplate.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description,
          icon: input.icon,
          defaultWorkspaceType: input.defaultWorkspaceType,
          defaultCategories: input.defaultCategories,
          isActive: input.isActive ?? true,
        },
      });

      if (platformTenant) {
        await writeAuditLog(
          {
            tenantId: platformTenant.id,
            workspaceId: null,
            actorUserId: user.id,
            action: "ADMIN_TEMPLATE_CREATED",
            entityType: "IndustryTemplate",
            entityId: row.id,
            metadata: {
              code: row.code,
              name: row.name,
              categoryCount: input.defaultCategories.length,
            },
          },
          tx
        );
      }

      return row;
    });

    return apiSuccess(
      {
        id: created.id,
        code: created.code,
        name: created.name,
        description: created.description,
        icon: created.icon,
        defaultWorkspaceType: created.defaultWorkspaceType,
        defaultCategories: parseTemplateCategoriesJson(created.defaultCategories),
        isActive: created.isActive,
        updatedAt: created.updatedAt.toISOString(),
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
