import { z } from "zod";
import { CategoryKind, WorkspaceType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writePlatformAudit } from "@/lib/platform-auth";
import { db } from "@/lib/db";
import { listIndustryTemplates, requireSuperAdmin } from "@/lib/super-admin";
import { parseTemplateCategoriesJson } from "@/lib/template-seeds";
import { parseEnabledModules } from "@/lib/workspace-modules";

const modulesSchema = z
  .object({
    units: z.boolean(),
    agreements: z.boolean(),
    schedules: z.boolean(),
    assets: z.boolean(),
  })
  .nullable()
  .optional();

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
  defaultModules: modulesSchema,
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


    const created = await db.$transaction(async (tx) => {
      const row = await tx.industryTemplate.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description,
          icon: input.icon,
          defaultWorkspaceType: input.defaultWorkspaceType,
          defaultCategories: input.defaultCategories,
          ...(input.defaultModules !== undefined && input.defaultModules !== null
            ? { defaultModules: input.defaultModules }
            : {}),
          isActive: input.isActive ?? true,
        },
      });

      await writePlatformAudit(
        {
          adminId: user.id,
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
        defaultModules: parseEnabledModules(created.defaultModules),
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
