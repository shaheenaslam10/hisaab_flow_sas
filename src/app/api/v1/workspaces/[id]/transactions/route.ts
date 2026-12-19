import { z } from "zod";
import {
  Prisma,
  TransactionKind,
  TransactionStatus,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  buildScopedTransactionWhere,
  formatDecimal,
  serializeTransaction,
  toDecimal,
  TRANSACTION_INCLUDE,
  validateTransactionBalance,
  validateTransactionLines,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { parseDateRangeParam } from "@/lib/reports";

const lineSchema = z.object({
  walletId: z.string().trim().min(1).nullable().optional(),
  partyId: z.string().trim().min(1).nullable().optional(),
  amountDelta: z.union([z.string(), z.number()]),
  lineNote: z.string().trim().max(160).nullable().optional(),
});

const createTransactionSchema = z.object({
  kind: z.nativeEnum(TransactionKind),
  totalAmount: z.union([z.string(), z.number()]),
  occurredAt: z.string().datetime().optional(),
  title: z.string().trim().min(2, "Add a short title for this entry").max(140),
  notes: z.string().trim().max(400).nullable().optional(),
  categoryId: z.string().trim().min(1).nullable().optional(),
  partyId: z.string().trim().min(1).nullable().optional(),
  submitAsPending: z.boolean().optional(),
  attachmentId: z.string().trim().min(1).optional(),
  clientRequestId: z.string().trim().min(4).max(120).optional(),
  lines: z.array(lineSchema).min(1, "Add at least one wallet or party line"),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const url = new URL(req.url);
    const kindParam = url.searchParams.get("kind");
    const statusParam = url.searchParams.get("status");
    const walletId = url.searchParams.get("walletId");
    const partyId = url.searchParams.get("partyId");
    const q = url.searchParams.get("q")?.trim();
    const fromDate = parseDateRangeParam(url.searchParams.get("from"), false);
    const toDate = parseDateRangeParam(url.searchParams.get("to"), true);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20)
    );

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
      andConditions.push({
        lines: { some: { walletId } },
      });
    }

    if (partyId) {
      andConditions.push({
        OR: [{ partyId }, { lines: { some: { partyId } } }],
      });
    }

    if (q) {
      andConditions.push({
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
          { party: { name: { contains: q, mode: "insensitive" } } },
          { category: { name: { contains: q, mode: "insensitive" } } },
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

    const [total, rows, rangeTotals] = await Promise.all([
      db.transaction.count({ where }),
      db.transaction.findMany({
        where,
        include: TRANSACTION_INCLUDE,
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.transaction.groupBy({
        by: ["kind"],
        where: {
          AND: [where, { status: "POSTED", reversesTransactionId: null }],
        },
        _sum: { totalAmount: true },
      }),
    ]);

    let totalIncome = new Prisma.Decimal(0);
    let totalExpense = new Prisma.Decimal(0);
    for (const row of rangeTotals) {
      const amt = row._sum.totalAmount ?? new Prisma.Decimal(0);
      if (row.kind === "INCOME") totalIncome = totalIncome.plus(amt);
      if (row.kind === "EXPENSE" || row.kind === "ADVANCE_KHARCHA") {
        totalExpense = totalExpense.plus(amt);
      }
    }

    return apiSuccess(rows.map(serializeTransaction), {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      canApprove: access.canApprove,
      canVoid: access.canVoid,
      totalIncome: formatDecimal(totalIncome),
      totalExpense: formatDecimal(totalExpense),
      netCashflow: formatDecimal(totalIncome.minus(totalExpense)),
    });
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
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const rawBody: unknown = await req.json();
    const input = createTransactionSchema.parse(rawBody);

    if (input.clientRequestId) {
      const existing = await db.transaction.findUnique({
        where: {
          workspaceId_clientRequestId: {
            workspaceId,
            clientRequestId: input.clientRequestId,
          },
        },
        include: TRANSACTION_INCLUDE,
      });

      if (existing) {
        return apiSuccess(
          serializeTransaction(existing),
          { deduplicated: true },
          200
        );
      }
    }

    const totalAmount = toDecimal(input.totalAmount);
    if (totalAmount.lessThanOrEqualTo(0)) {
      throw new ApiError(
        400,
        "INVALID_AMOUNT",
        "Total transaction amount must be greater than 0"
      );
    }

    const validatedLines = await validateTransactionLines(
      workspaceId,
      input.lines,
      access
    );

    validateTransactionBalance(input.kind, totalAmount, validatedLines);

    if (input.categoryId) {
      const category = await db.category.findFirst({
        where: { id: input.categoryId, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!category) {
        throw new ApiError(400, "CATEGORY_NOT_FOUND", "Invalid category selected");
      }
    }

    if (input.partyId) {
      const party = await db.party.findFirst({
        where: { id: input.partyId, workspaceId, deletedAt: null },
        select: { id: true, linkedUserId: true },
      });
      if (!party) {
        throw new ApiError(400, "PARTY_NOT_FOUND", "Invalid party selected");
      }
      if (access.isContributorScoped && party.linkedUserId !== user.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Contributors can only submit entries for their own linked party"
        );
      }
    }

    const isPending =
      access.isContributorScoped || Boolean(input.submitAsPending);
    const status: TransactionStatus = isPending ? "PENDING" : "POSTED";

    const created = await db.$transaction(async (tx) => {
      const record = await tx.transaction.create({
        data: {
          workspaceId,
          kind: input.kind,
          status,
          totalAmount,
          occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
          title: input.title,
          notes: input.notes?.trim() || null,
          categoryId: input.categoryId ?? null,
          partyId: input.partyId ?? null,
          clientRequestId: input.clientRequestId ?? null,
          createdByUserId: user.id,
          approvedByUserId: status === "POSTED" ? user.id : null,
          approvedAt: status === "POSTED" ? new Date() : null,
          lines: {
            create: validatedLines.map((line) => ({
              walletId: line.walletId,
              partyId: line.partyId,
              amountDelta: line.amountDelta,
              lineNote: line.lineNote,
            })),
          },
        },
        include: TRANSACTION_INCLUDE,
      });

      if (input.attachmentId) {
        await tx.attachment.updateMany({
          where: { id: input.attachmentId, workspaceId },
          data: { entityType: "TRANSACTION", entityId: record.id },
        });
      }

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action:
            status === "PENDING"
              ? "TRANSACTION_SUBMITTED_PENDING"
              : "TRANSACTION_POSTED",
          entityType: "Transaction",
          entityId: record.id,
          metadata: {
            kind: record.kind,
            status: record.status,
            totalAmount: formatDecimal(record.totalAmount),
            lineCount: record.lines.length,
          },
        },
        tx
      );

      return record;
    });

    return apiSuccess(serializeTransaction(created), {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
