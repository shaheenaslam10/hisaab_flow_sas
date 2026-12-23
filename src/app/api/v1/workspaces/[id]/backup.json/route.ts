import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertTenantFeature } from "@/lib/plan-limits";
import { requireWorkspaceRole } from "@/lib/rbac";

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "workspace"
  );
}

export async function GET(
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

    if (access.effectiveRole !== "PRIMARY_OWNER") {
      throw new ApiError(
        403,
        "PRIMARY_OWNER_ONLY",
        "Only a Primary Owner can download full workspace backups"
      );
    }
    await assertTenantFeature(access.workspace.tenantId, "fullBackups");

    const [
      members,
      wallets,
      categories,
      parties,
      units,
      invoices,
      transactions,
      agreements,
      workLogs,
      settlements,
      schedules,
      assets,
      budgets,
    ] = await Promise.all([
      db.workspaceMember.findMany({
        where: { workspaceId, deletedAt: null },
        select: {
          id: true,
          role: true,
          scopeNote: true,
          canViewProfit: true,
          isActive: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              preferredLocale: true,
            },
          },
        },
      }),
      db.wallet.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { createdAt: "asc" },
      }),
      db.category.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { createdAt: "asc" },
      }),
      db.party.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { createdAt: "asc" },
      }),
      db.unit.findMany({
        where: { workspaceId, deletedAt: null },
        include: { costs: { orderBy: { occurredAt: "asc" } } },
        orderBy: { createdAt: "asc" },
      }),
      db.salesInvoice.findMany({
        where: { workspaceId },
        include: { items: true },
        orderBy: { issuedAt: "desc" },
      }),
      db.transaction.findMany({
        where: { workspaceId },
        include: { lines: true },
        orderBy: { occurredAt: "desc" },
      }),
      db.agreement.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { createdAt: "asc" },
      }),
      db.workLog.findMany({
        where: { workspaceId },
        orderBy: { occurredAt: "desc" },
      }),
      db.settlement.findMany({
        where: { workspaceId },
        orderBy: { settledAt: "desc" },
      }),
      db.recurringSchedule.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { nextDueAt: "asc" },
      }),
      db.assetLease.findMany({
        where: { workspaceId, deletedAt: null },
        include: { events: { orderBy: { occurredAt: "desc" } } },
        orderBy: { createdAt: "asc" },
      }),
      db.categoryBudget.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    await writeAuditLog({
      tenantId: access.workspace.tenantId,
      workspaceId,
      actorUserId: user.id,
      action: "WORKSPACE_BACKUP_EXPORTED",
      entityType: "Workspace",
      entityId: workspaceId,
      metadata: {
        transactionsCount: transactions.length,
        unitsCount: units.length,
        invoicesCount: invoices.length,
      },
    });

    const exportedAt = new Date().toISOString();
    const dateStamp = exportedAt.slice(0, 10);
    const filename = `hisaabflow-backup-${slugifyName(access.workspace.name)}-${dateStamp}.json`;

    const payload = {
      schemaVersion: "hisaabflow-backup-v1",
      exportedAt,
      workspace: {
        id: access.workspace.id,
        name: access.workspace.name,
        type: access.workspace.type,
        template: access.workspace.template,
        currency: access.workspace.currency,
        enabledModules: access.workspace.enabledModules,
        createdAt: access.workspace.createdAt,
      },
      counts: {
        members: members.length,
        wallets: wallets.length,
        categories: categories.length,
        parties: parties.length,
        units: units.length,
        invoices: invoices.length,
        transactions: transactions.length,
        agreements: agreements.length,
        workLogs: workLogs.length,
        settlements: settlements.length,
        schedules: schedules.length,
        assets: assets.length,
        budgets: budgets.length,
      },
      data: {
        members,
        wallets,
        categories,
        parties,
        units,
        invoices,
        transactions,
        agreements,
        workLogs,
        settlements,
        schedules,
        assets,
        budgets,
      },
    };

    const jsonBody = JSON.stringify(payload, null, 2);

    return new NextResponse(jsonBody, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
