import { z } from "zod";
import { WorkspaceTemplate } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  applyTemplateCategoriesToWorkspace,
  DEFAULT_INDUSTRY_TEMPLATES,
  parseTemplateCategoriesJson,
  type TemplateCategorySeed,
} from "@/lib/template-seeds";

const applyTemplateSchema = z.object({
  templateCode: z.string().trim().min(2).max(40),
});

const WORKSPACE_TEMPLATE_ENUMS = new Set<string>(
  Object.values(WorkspaceTemplate)
);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "workspace:override"
    );

    const rawBody: unknown = await req.json();
    const input = applyTemplateSchema.parse(rawBody);
    const normalizedCode = input.templateCode.toUpperCase();

    const dbTemplate = await db.industryTemplate.findFirst({
      where: { code: normalizedCode, isActive: true },
    });

    let templateName = normalizedCode;
    let categories: TemplateCategorySeed[] = [];

    if (dbTemplate) {
      templateName = dbTemplate.name;
      categories = parseTemplateCategoriesJson(dbTemplate.defaultCategories);
    } else {
      const builtIn = DEFAULT_INDUSTRY_TEMPLATES.find(
        (t) => t.code === normalizedCode
      );
      if (!builtIn) {
        throw new ApiError(
          404,
          "TEMPLATE_NOT_FOUND",
          "Selected industry template was not found or is inactive"
        );
      }
      templateName = builtIn.name;
      categories = builtIn.defaultCategories;
    }

    const nextEnumTemplate: WorkspaceTemplate = WORKSPACE_TEMPLATE_ENUMS.has(
      normalizedCode
    )
      ? (normalizedCode as WorkspaceTemplate)
      : "CUSTOM";

    const result = await db.$transaction(async (tx) => {
      const updatedWorkspace = await tx.workspace.update({
        where: { id: workspaceId },
        data: { template: nextEnumTemplate },
        select: { id: true, name: true, template: true },
      });

      const categoryStats = await applyTemplateCategoriesToWorkspace(
        workspaceId,
        categories,
        tx
      );

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "WORKSPACE_TEMPLATE_APPLIED",
          entityType: "Workspace",
          entityId: workspaceId,
          metadata: {
            templateCode: normalizedCode,
            templateName,
            workspaceTemplateEnum: nextEnumTemplate,
            addedCategories: categoryStats.addedCount,
            skippedCategories: categoryStats.skippedCount,
          },
        },
        tx
      );

      return {
        workspace: updatedWorkspace,
        templateCode: normalizedCode,
        templateName,
        ...categoryStats,
      };
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
