import { z } from "zod";
import { CategoryKind } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";

const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(60),
  kind: z.nativeEnum(CategoryKind),
  icon: z.string().trim().max(40).optional().or(z.literal("")),
  color: z.string().trim().max(24).optional().or(z.literal("")),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const categories = await db.category.findMany({
      where: {
        workspaceId,
        deletedAt: null,
      },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    });

    return apiSuccess(categories, { count: categories.length });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    await requireWorkspaceRole(user.id, workspaceId, "categories:manage");

    const rawBody: unknown = await req.json();
    const input = createCategorySchema.parse(rawBody);

    const category = await db.category.create({
      data: {
        workspaceId,
        name: input.name,
        kind: input.kind,
        icon: input.icon || null,
        color: input.color || null,
        isDefault: false,
      },
    });

    return apiSuccess(category, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
