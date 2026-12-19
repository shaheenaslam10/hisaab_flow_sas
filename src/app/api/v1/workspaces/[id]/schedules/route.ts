import { z } from "zod";
import { ScheduleCadence, ScheduleKind } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDecimal, toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  listWorkspaceSchedules,
  SCHEDULE_INCLUDE,
  serializeSchedule,
} from "@/lib/schedules";

const createScheduleSchema = z.object({
  title: z.string().trim().min(2, "Schedule title must be at least 2 characters").max(120),
  kind: z.nativeEnum(ScheduleKind).default("EXPENSE"),
  cadence: z.nativeEnum(ScheduleCadence),
  intervalDays: z.number().int().min(1).max(365).nullable().optional(),
  estimatedAmount: z.union([z.string(), z.number()]),
  isFlexibleEstimate: z.boolean().default(true),
  defaultWalletId: z.string().trim().min(1).nullable().optional(),
  toWalletId: z.string().trim().min(1).nullable().optional(),
  defaultCategoryId: z.string().trim().min(1).nullable().optional(),
  defaultPartyId: z.string().trim().min(1).nullable().optional(),
  assetLeaseId: z.string().trim().min(1).nullable().optional(),
  nextDueAt: z.string().datetime().optional(),
  reminderLeadDays: z.number().int().min(0).max(30).default(0),
  notes: z.string().trim().max(300).nullable().optional(),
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
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Your role in this workspace does not have access to recurring schedules"
      );
    }

    const schedules = await listWorkspaceSchedules(workspaceId);
    return apiSuccess(schedules, {
      count: schedules.length,
      canManageSchedules:
        access.isSuperAdmin ||
        (!access.isCustodianScoped && !access.isContributorScoped),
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
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const rawBody: unknown = await req.json();
    const input = createScheduleSchema.parse(rawBody);
    const estimatedAmount = toDecimal(input.estimatedAmount);

    if (estimatedAmount.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Estimated amount must be greater than 0");
    }

    if (input.cadence === "CUSTOM_DAYS" && !input.intervalDays) {
      throw new ApiError(
        400,
        "INTERVAL_REQUIRED",
        "Provide intervalDays for custom day schedules"
      );
    }

    const created = await db.$transaction(async (tx) => {
      const row = await tx.recurringSchedule.create({
        data: {
          workspaceId,
          title: input.title,
          kind: input.kind,
          cadence: input.cadence,
          intervalDays: input.cadence === "CUSTOM_DAYS" ? input.intervalDays ?? 7 : null,
          estimatedAmount,
          isFlexibleEstimate: input.isFlexibleEstimate,
          defaultWalletId: input.defaultWalletId ?? null,
          toWalletId: input.kind === "TRANSFER" ? input.toWalletId ?? null : null,
          defaultCategoryId: input.defaultCategoryId ?? null,
          defaultPartyId: input.defaultPartyId ?? null,
          assetLeaseId: input.assetLeaseId ?? null,
          nextDueAt: input.nextDueAt ? new Date(input.nextDueAt) : new Date(),
          reminderLeadDays: input.reminderLeadDays,
          notes: input.notes?.trim() || null,
        },
        include: SCHEDULE_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "SCHEDULE_CREATED",
          entityType: "RecurringSchedule",
          entityId: row.id,
          metadata: {
            title: row.title,
            cadence: row.cadence,
            estimatedAmount: formatDecimal(estimatedAmount),
          },
        },
        tx
      );

      return row;
    });

    return apiSuccess(serializeSchedule(created), {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
