import { z } from "zod";
import {
  Prisma,
  WorkLogDirection,
  WorkLogStatus,
  WorkLogType,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  attachPhotosToWorkLogs,
  createWorkLog,
  WORK_LOG_INCLUDE,
} from "@/lib/agreements";

const createWorkLogSchema = z.object({
  agreementId: z.string().trim().min(1, "Select an agreement"),
  unitId: z.string().trim().min(1).nullable().optional(),
  logType: z.nativeEnum(WorkLogType).optional(),
  direction: z.nativeEnum(WorkLogDirection).optional(),
  occurredAt: z.string().datetime().optional(),
  title: z.string().trim().min(2, "Add a short work/trip description").max(160),
  quantity: z.union([z.string(), z.number()]).optional(),
  grossAmount: z.union([z.string(), z.number()]).optional(),
  deductionAmount: z.union([z.string(), z.number()]).optional(),
  payableAmount: z.union([z.string(), z.number()]).optional(),
  addCostToUnit: z.boolean().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  autoApprove: z.boolean().optional(),
  attachmentIds: z.array(z.string().trim().min(1)).max(5).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    if (access.isCustodianScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Custodians do not have access to worker and partner work logs"
      );
    }

    const url = new URL(req.url);
    const agreementId = url.searchParams.get("agreementId");
    const statusParam = url.searchParams.get("status");
    const partyId = url.searchParams.get("partyId");

    const where: Prisma.WorkLogWhereInput = { workspaceId };

    if (agreementId) where.agreementId = agreementId;
    if (partyId) where.partyId = partyId;
    if (
      statusParam &&
      Object.values(WorkLogStatus).includes(statusParam as WorkLogStatus)
    ) {
      where.status = statusParam as WorkLogStatus;
    }

    if (access.isContributorScoped) {
      where.OR = [
        { submittedByUserId: user.id },
        { party: { linkedUserId: user.id } },
      ];
    }

    const rows = await db.workLog.findMany({
      where,
      include: WORK_LOG_INCLUDE,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: 60,
    });

    const items = await attachPhotosToWorkLogs(workspaceId, rows);
    return apiSuccess(items, {
      count: items.length,
      canApprove: access.canApprove,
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
    const access = await requireWorkspaceRole(user.id, workspaceId, "worklog:submit");

    const rawBody: unknown = await req.json();
    const input = createWorkLogSchema.parse(rawBody);

    const created = await createWorkLog(access, {
      agreementId: input.agreementId,
      unitId: input.unitId ?? null,
      logType: input.logType,
      direction: input.direction,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
      title: input.title,
      quantity:
        input.quantity !== undefined ? toDecimal(input.quantity) : undefined,
      grossAmount:
        input.grossAmount !== undefined
          ? toDecimal(input.grossAmount)
          : undefined,
      deductionAmount:
        input.deductionAmount !== undefined
          ? toDecimal(input.deductionAmount)
          : undefined,
      payableAmount:
        input.payableAmount !== undefined
          ? toDecimal(input.payableAmount)
          : undefined,
      addCostToUnit: input.addCostToUnit,
      notes: input.notes ?? null,
      autoApprove: input.autoApprove,
      attachmentIds: input.attachmentIds,
    });

    return apiSuccess(created, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
