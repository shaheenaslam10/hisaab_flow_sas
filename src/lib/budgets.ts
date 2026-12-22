import { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatDecimal } from "@/lib/ledger";
import type { WorkspaceAccessContext } from "@/lib/rbac";

const ZERO = new Prisma.Decimal(0);

export type BudgetStatus = "OK" | "WARNING" | "EXCEEDED";

export interface CategoryBudgetItemDTO {
  id: string;
  workspaceId: string;
  categoryId: string;
  categoryName: string;
  categoryKind: string;
  categoryColor: string | null;
  monthlyLimit: string;
  alertThresholdPct: number;
  actualSpent: string;
  remaining: string;
  pctUsed: number;
  status: BudgetStatus;
}

export function getMonthWindow(refDate: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const start = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), 1, 0, 0, 0, 0)
  );
  const end = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  );
  return { start, end };
}

export async function listCategoryBudgets(
  workspaceId: string,
  refDate: Date = new Date()
): Promise<CategoryBudgetItemDTO[]> {
  const { start, end } = getMonthWindow(refDate);

  const [budgets, spentGroups] = await Promise.all([
    db.categoryBudget.findMany({
      where: {
        workspaceId,
        category: { deletedAt: null },
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            kind: true,
            color: true,
          },
        },
      },
      orderBy: { category: { name: "asc" } },
    }),
    db.transaction.groupBy({
      by: ["categoryId"],
      where: {
        workspaceId,
        status: "POSTED",
        reversesTransactionId: null,
        kind: { in: ["EXPENSE", "ADVANCE_KHARCHA"] },
        categoryId: { not: null },
        occurredAt: { gte: start, lt: end },
      },
      _sum: { totalAmount: true },
    }),
  ]);

  const spentMap = new Map<string, Prisma.Decimal>();
  for (const row of spentGroups) {
    if (row.categoryId) {
      spentMap.set(row.categoryId, row._sum.totalAmount ?? ZERO);
    }
  }

  return budgets.map((b) => {
    const spent = spentMap.get(b.categoryId) ?? ZERO;
    const remaining = b.monthlyLimit.minus(spent);
    const pctUsed = b.monthlyLimit.greaterThan(ZERO)
      ? Math.round(spent.div(b.monthlyLimit).mul(100).toNumber())
      : 0;
    const status: BudgetStatus =
      pctUsed >= 100
        ? "EXCEEDED"
        : pctUsed >= b.alertThresholdPct
          ? "WARNING"
          : "OK";

    return {
      id: b.id,
      workspaceId: b.workspaceId,
      categoryId: b.categoryId,
      categoryName: b.category.name,
      categoryKind: b.category.kind,
      categoryColor: b.category.color,
      monthlyLimit: formatDecimal(b.monthlyLimit),
      alertThresholdPct: b.alertThresholdPct,
      actualSpent: formatDecimal(spent),
      remaining: formatDecimal(remaining),
      pctUsed,
      status,
    };
  });
}

export async function upsertCategoryBudget(
  access: WorkspaceAccessContext,
  input: {
    categoryId: string;
    monthlyLimit: Prisma.Decimal;
    alertThresholdPct?: number;
  }
) {
  const workspaceId = access.workspace.id;
  if (input.monthlyLimit.lessThanOrEqualTo(ZERO)) {
    throw new ApiError(400, "INVALID_LIMIT", "Monthly budget limit must be greater than 0");
  }

  const category = await db.category.findFirst({
    where: { id: input.categoryId, workspaceId, deletedAt: null },
    select: { id: true, name: true },
  });

  if (!category) {
    throw new ApiError(404, "CATEGORY_NOT_FOUND", "Category not found in this workspace");
  }

  const threshold = input.alertThresholdPct ?? 80;

  return db.$transaction(async (tx) => {
    const budget = await tx.categoryBudget.upsert({
      where: {
        workspaceId_categoryId: {
          workspaceId,
          categoryId: category.id,
        },
      },
      update: {
        monthlyLimit: input.monthlyLimit,
        alertThresholdPct: threshold,
      },
      create: {
        workspaceId,
        categoryId: category.id,
        monthlyLimit: input.monthlyLimit,
        alertThresholdPct: threshold,
      },
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "CATEGORY_BUDGET_UPSERTED",
        entityType: "CategoryBudget",
        entityId: budget.id,
        metadata: {
          categoryName: category.name,
          monthlyLimit: formatDecimal(input.monthlyLimit),
          alertThresholdPct: threshold,
        },
      },
      tx
    );

    return budget;
  });
}

export async function deleteCategoryBudget(
  access: WorkspaceAccessContext,
  budgetId: string
): Promise<void> {
  const workspaceId = access.workspace.id;
  const existing = await db.categoryBudget.findFirst({
    where: { id: budgetId, workspaceId },
    include: { category: { select: { name: true } } },
  });
  if (!existing) {
    throw new ApiError(404, "BUDGET_NOT_FOUND", "Budget not found");
  }

  await db.$transaction(async (tx) => {
    await tx.categoryBudget.delete({ where: { id: existing.id } });
    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId,
        actorUserId: access.userId,
        action: "CATEGORY_BUDGET_DELETED",
        entityType: "CategoryBudget",
        entityId: existing.id,
        metadata: { categoryName: existing.category.name },
      },
      tx
    );
  });
}
