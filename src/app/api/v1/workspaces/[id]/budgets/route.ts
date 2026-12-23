import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import {
  deleteCategoryBudget,
  listCategoryBudgets,
  upsertCategoryBudget,
} from "@/lib/budgets";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const upsertBudgetSchema = z.object({
  categoryId: z.string().trim().min(1),
  monthlyLimit: z.union([z.string(), z.number()]),
  alertThresholdPct: z.number().int().min(10).max(100).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    if (access.isContributorScoped || access.isCustodianScoped) {
      return apiSuccess([], { count: 0, canManageBudgets: false });
    }

    const url = new URL(req.url);
    const monthParam = url.searchParams.get("month");
    const budgets = await listCategoryBudgets(workspaceId, new Date(), monthParam);
    const canManageBudgets =
      access.effectiveRole === "PRIMARY_OWNER" ||
      access.effectiveRole === "CO_OWNER" ||
      access.effectiveRole === "MANAGER";

    return apiSuccess(budgets, {
      count: budgets.length,
      canManageBudgets,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "categories:manage"
    );

    const rawBody: unknown = await req.json();
    const input = upsertBudgetSchema.parse(rawBody);

    await upsertCategoryBudget(access, {
      categoryId: input.categoryId,
      monthlyLimit: toDecimal(input.monthlyLimit),
      alertThresholdPct: input.alertThresholdPct,
    });

    const url = new URL(req.url);
    const monthParam = url.searchParams.get("month");
    const budgets = await listCategoryBudgets(workspaceId, new Date(), monthParam);
    return apiSuccess(budgets, { count: budgets.length });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "categories:manage"
    );

    const url = new URL(req.url);
    const budgetId = url.searchParams.get("budgetId")?.trim();
    if (!budgetId) {
      throw new ApiError(400, "MISSING_BUDGET_ID", "Specify budgetId to remove");
    }

    await deleteCategoryBudget(access, budgetId);
    return apiSuccess({ deleted: true, budgetId });
  } catch (error) {
    return handleApiError(error);
  }
}
