import { z } from "zod";
import { ScheduleCadence } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { SCHEDULE_INCLUDE, serializeSchedule } from "@/lib/schedules";

const updateScheduleSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  cadence: z.nativeEnum(ScheduleCadence).optional(),
  intervalDays: z.number().int().min(1).max(365).nullable().optional(),
  estimatedAmount: z.union([z.string(), z.number()]).optional(),
  isFlexibleEstimate: z.boolean().optional(),
  defaultWalletId: z.string().trim().min(1).nullable().optional(),
  toWalletId: z.string().trim().min(1).nullable().optional(),
  defaultCategoryId: z.string().trim().min(1).nullable().optional(),
  nextDueAt: z.string().datetime().optional(),
  reminderLeadDays: z.number().int().min(0).max(30).optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, scheduleId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const existing = await db.recurringSchedule.findFirst({
      where: { id: scheduleId, workspaceId, deletedAt: null },
      select: { id: true, isActive: true },
    });
    if (!existing) {
      throw new ApiError(404, "SCHEDULE_NOT_FOUND", "Schedule not found");
    }

    const rawBody: unknown = await req.json();
    const input = updateScheduleSchema.parse(rawBody);

    const parsedEstimatedAmount =
      input.estimatedAmount !== undefined
        ? toDecimal(input.estimatedAmount)
        : undefined;
    if (parsedEstimatedAmount && parsedEstimatedAmount.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Estimated amount must be greater than 0");
    }

    const walletIds = Array.from(
      new Set(
        [input.defaultWalletId, input.toWalletId].filter(
          (id): id is string => Boolean(id)
        )
      )
    );
    if (walletIds.length > 0) {
      const validWallets = await db.wallet.findMany({
        where: { id: { in: walletIds }, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (validWallets.length !== walletIds.length) {
        throw new ApiError(400, "WALLET_NOT_FOUND", "Selected wallet does not belong to this workspace");
      }
    }
    if (input.defaultCategoryId) {
      const validCat = await db.category.findFirst({
        where: { id: input.defaultCategoryId, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!validCat) {
        throw new ApiError(400, "CATEGORY_NOT_FOUND", "Selected category does not belong to this workspace");
      }
    }

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.recurringSchedule.update({
        where: { id: scheduleId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.cadence !== undefined ? { cadence: input.cadence } : {}),
          ...(input.intervalDays !== undefined
            ? { intervalDays: input.intervalDays }
            : {}),
          ...(parsedEstimatedAmount !== undefined
            ? { estimatedAmount: parsedEstimatedAmount }
            : {}),
          ...(input.isFlexibleEstimate !== undefined
            ? { isFlexibleEstimate: input.isFlexibleEstimate }
            : {}),
          ...(input.defaultWalletId !== undefined
            ? { defaultWalletId: input.defaultWalletId }
            : {}),
          ...(input.toWalletId !== undefined ? { toWalletId: input.toWalletId } : {}),
          ...(input.defaultCategoryId !== undefined
            ? { defaultCategoryId: input.defaultCategoryId }
            : {}),
          ...(input.nextDueAt !== undefined
            ? { nextDueAt: new Date(input.nextDueAt) }
            : {}),
          ...(input.reminderLeadDays !== undefined
            ? { reminderLeadDays: input.reminderLeadDays }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: SCHEDULE_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "SCHEDULE_UPDATED",
          entityType: "RecurringSchedule",
          entityId: row.id,
          metadata: { isActive: row.isActive },
        },
        tx
      );

      return row;
    });

    return apiSuccess(serializeSchedule(updated));
  } catch (error) {
    return handleApiError(error);
  }
}
