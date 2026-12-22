import { z } from "zod";
import { CategoryKind, WorkspaceType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writePlatformAudit } from "@/lib/platform-auth";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/super-admin";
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

const updateTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().min(4).max(260).optional(),
    icon: z.string().trim().min(1).max(40).optional(),
    defaultWorkspaceType: z.nativeEnum(WorkspaceType).optional(),
    defaultCategories: z.array(templateCategorySchema).min(1).max(25).optional(),
    defaultModules: modulesSchema,
    isActive: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.description !== undefined ||
      d.icon !== undefined ||
      d.defaultWorkspaceType !== undefined ||
      d.defaultCategories !== undefined ||
      d.defaultModules !== undefined ||
      d.isActive !== undefined,
    { message: "Provide at least one template field to update" }
  );

export async function PATCH(
  req: Request,
  context: { params: Promise<{ templateId: string }> }
) {
  try {
    const { user } = await requireSuperAdmin(req);
    const { templateId } = await context.params;

    const rawBody: unknown = await req.json();
    const input = updateTemplateSchema.parse(rawBody);

    const existing = await db.industryTemplate.findUnique({
      where: { id: templateId },
    });

    if (!existing) {
      throw new ApiError(404, "TEMPLATE_NOT_FOUND", "Industry template not found");
    }


    const updated = await db.$transaction(async (tx) => {
      const row = await tx.industryTemplate.update({
        where: { id: templateId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.icon !== undefined ? { icon: input.icon } : {}),
          ...(input.defaultWorkspaceType !== undefined
            ? { defaultWorkspaceType: input.defaultWorkspaceType }
            : {}),
          ...(input.defaultCategories !== undefined
            ? { defaultCategories: input.defaultCategories }
            : {}),
          ...(input.defaultModules !== undefined
            ? {
                defaultModules:
                  input.defaultModules === null
                    ? undefined
                    : input.defaultModules,
              }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      await writePlatformAudit(
        {
          adminId: user.id,
          action: "ADMIN_TEMPLATE_UPDATED",
          entityType: "IndustryTemplate",
          entityId: row.id,
          metadata: {
            code: row.code,
            name: row.name,
            isActive: row.isActive,
          },
        },
        tx
      );

      return row;
    });

    return apiSuccess({
      id: updated.id,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      icon: updated.icon,
      defaultWorkspaceType: updated.defaultWorkspaceType,
      defaultCategories: parseTemplateCategoriesJson(updated.defaultCategories),
      defaultModules: parseEnabledModules(updated.defaultModules),
      isActive: updated.isActive,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
