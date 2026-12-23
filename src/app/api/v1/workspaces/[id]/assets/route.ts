import { z } from "zod";
import { AssetType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDecimal, toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { listWorkspaceAssets } from "@/lib/schedules";

const createAssetSchema = z.object({
  name: z.string().trim().min(2, "Asset name must be at least 2 characters").max(120),
  assetType: z.nativeEnum(AssetType),
  depositAmount: z.union([z.string(), z.number()]).optional(),
  depositLabel: z.string().trim().max(60).nullable().optional(),
  monthlyRent: z.union([z.string(), z.number()]).nullable().optional(),
  landlordPartyId: z.string().trim().min(1).nullable().optional(),
  assignedPartyId: z.string().trim().min(1).nullable().optional(),
  maintenanceCycleMonths: z.number().int().min(1).max(120).nullable().optional(),
  nextMaintenanceDueAt: z.string().datetime().nullable().optional(),
  leaseRenewalDueAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  createMonthlyRentSchedule: z.boolean().optional(),
  defaultRentWalletId: z.string().trim().min(1).nullable().optional(),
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
        "Your role in this workspace does not have access to workspace assets and leases"
      );
    }

    const assets = await listWorkspaceAssets(workspaceId);
    return apiSuccess(assets, {
      count: assets.length,
      canManageAssets:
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
    const input = createAssetSchema.parse(rawBody);

    const depositAmount =
      input.depositAmount !== undefined && input.depositAmount !== ""
        ? toDecimal(input.depositAmount)
        : toDecimal(0);
    if (depositAmount.lessThan(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Deposit amount cannot be negative");
    }

    const monthlyRent =
      input.monthlyRent !== undefined &&
      input.monthlyRent !== null &&
      input.monthlyRent !== ""
        ? toDecimal(input.monthlyRent)
        : null;
    if (monthlyRent !== null && monthlyRent.lessThan(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Monthly rent cannot be negative");
    }

    const partyIds = Array.from(
      new Set(
        [input.landlordPartyId, input.assignedPartyId].filter(
          (id): id is string => Boolean(id)
        )
      )
    );
    if (partyIds.length > 0) {
      const validParties = await db.party.findMany({
        where: { id: { in: partyIds }, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (validParties.length !== partyIds.length) {
        throw new ApiError(
          400,
          "PARTY_NOT_FOUND",
          "Selected landlord or assigned party does not belong to this workspace"
        );
      }
    }
    if (input.defaultRentWalletId) {
      const validWallet = await db.wallet.findFirst({
        where: { id: input.defaultRentWalletId, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!validWallet) {
        throw new ApiError(
          400,
          "WALLET_NOT_FOUND",
          "Selected rent wallet does not belong to this workspace"
        );
      }
    }

    const createdId = await db.$transaction(async (tx) => {
      const asset = await tx.assetLease.create({
        data: {
          workspaceId,
          name: input.name,
          assetType: input.assetType,
          depositAmount,
          depositLabel: input.depositLabel?.trim() || null,
          monthlyRent,
          landlordPartyId: input.landlordPartyId ?? null,
          assignedPartyId: input.assignedPartyId ?? null,
          maintenanceCycleMonths: input.maintenanceCycleMonths ?? null,
          nextMaintenanceDueAt: input.nextMaintenanceDueAt
            ? new Date(input.nextMaintenanceDueAt)
            : null,
          leaseRenewalDueAt: input.leaseRenewalDueAt
            ? new Date(input.leaseRenewalDueAt)
            : null,
          notes: input.notes?.trim() || null,
        },
      });

      if (depositAmount.greaterThan(0)) {
        await tx.assetEvent.create({
          data: {
            workspaceId,
            assetLeaseId: asset.id,
            eventType: "PAGRI_DEPOSIT",
            title: `${asset.depositLabel ?? "Initial Deposit"} recorded`,
            amount: depositAmount,
            occurredAt: new Date(),
            partyId: asset.landlordPartyId,
            createdByUserId: user.id,
          },
        });
      }

      if (input.createMonthlyRentSchedule && monthlyRent && monthlyRent.greaterThan(0)) {
        const nextMonth = new Date();
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        await tx.recurringSchedule.create({
          data: {
            workspaceId,
            title: `${asset.name} — Monthly Rent`,
            kind: "EXPENSE",
            cadence: "MONTHLY",
            estimatedAmount: monthlyRent,
            isFlexibleEstimate: false,
            defaultWalletId: input.defaultRentWalletId ?? null,
            defaultPartyId: asset.landlordPartyId,
            assetLeaseId: asset.id,
            nextDueAt: nextMonth,
            reminderLeadDays: 3,
          },
        });
      }

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "ASSET_LEASE_CREATED",
          entityType: "AssetLease",
          entityId: asset.id,
          metadata: {
            name: asset.name,
            assetType: asset.assetType,
            depositAmount: formatDecimal(depositAmount),
          },
        },
        tx
      );

      return asset.id;
    });

    const all = await listWorkspaceAssets(workspaceId);
    const summary = all.find((a) => a.id === createdId);
    return apiSuccess(summary ?? { id: createdId }, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
