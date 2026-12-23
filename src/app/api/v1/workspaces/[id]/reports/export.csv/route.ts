import { NextResponse } from "next/server";
import {
  Prisma,
  TransactionKind,
  TransactionStatus,
} from "@/generated/prisma/client";
import { ApiError, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  buildScopedTransactionWhere,
  serializeTransaction,
  TRANSACTION_INCLUDE,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { formatPktDateIso } from "@/lib/pkt-time";
import { assertTenantFeature } from "@/lib/plan-limits";
import { requireWorkspaceRole } from "@/lib/rbac";
import { buildTransactionsCsv, parseDateRangeParam } from "@/lib/reports";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    if (access.isContributorScoped || access.isCustodianScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "CSV ledger exports are available to workspace owners, managers, and staff"
      );
    }
    await assertTenantFeature(access.workspace.tenantId, "csvExport");

    const url = new URL(req.url);
    const kindParam = url.searchParams.get("kind");
    const statusParam = url.searchParams.get("status");
    const walletId = url.searchParams.get("walletId");
    const partyId = url.searchParams.get("partyId");
    const q = url.searchParams.get("q")?.trim();
    const fromDate = parseDateRangeParam(url.searchParams.get("from"), false);
    const toDate = parseDateRangeParam(url.searchParams.get("to"), true);

    const scopedWhere = await buildScopedTransactionWhere(
      workspaceId,
      viewerScopeFromAccess(access)
    );
    const andConditions: Prisma.TransactionWhereInput[] = [scopedWhere];

    if (
      kindParam &&
      Object.values(TransactionKind).includes(kindParam as TransactionKind)
    ) {
      andConditions.push({ kind: kindParam as TransactionKind });
    }
    if (
      statusParam &&
      Object.values(TransactionStatus).includes(statusParam as TransactionStatus)
    ) {
      andConditions.push({ status: statusParam as TransactionStatus });
    }
    if (walletId) {
      andConditions.push({ lines: { some: { walletId } } });
    }
    if (partyId) {
      andConditions.push({
        OR: [{ partyId }, { lines: { some: { partyId } } }],
      });
    }
    if (q) {
      andConditions.push({
        OR: [
          { title: { contains: q } },
          { notes: { contains: q } },
          { party: { name: { contains: q } } },
          { category: { name: { contains: q } } },
        ],
      });
    }
    if (fromDate || toDate) {
      const occurredAtFilter: Prisma.DateTimeFilter = {};
      if (fromDate) occurredAtFilter.gte = fromDate;
      if (toDate) occurredAtFilter.lte = toDate;
      andConditions.push({ occurredAt: occurredAtFilter });
    }

    const where: Prisma.TransactionWhereInput =
      andConditions.length === 1 ? andConditions[0] : { AND: andConditions };

    const rows = await db.transaction.findMany({
      where,
      include: TRANSACTION_INCLUDE,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: 2500,
    });

    const csv = buildTransactionsCsv(rows.map(serializeTransaction));
    const safeSlug = access.workspace.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "ledger";
    const todayTag = formatPktDateIso(new Date());

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hisaabflow-${safeSlug}-${todayTag}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
