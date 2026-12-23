import { z } from "zod";
import {
  AgreementKind,
  AgreementRateType,
  SettlementCycle,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDecimal, toDecimal, viewerScopeFromAccess } from "@/lib/ledger";
import { assertTenantFeature } from "@/lib/plan-limits";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  listAgreementSummaries,
  resolveHybridFixedAmount,
} from "@/lib/agreements";

const createAgreementSchema = z.object({
  partyId: z.string().trim().min(1, "Select a party for this agreement"),
  assetLeaseId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(2, "Agreement title must be at least 2 characters").max(120),
  scopeLabel: z.string().trim().max(120).nullable().optional(),
  kind: z.nativeEnum(AgreementKind),
  settlementCycle: z.nativeEnum(SettlementCycle).default("WEEKLY"),
  hasKharchaAccount: z.boolean().optional(),
  rateType: z.nativeEnum(AgreementRateType),
  fixedAmount: z.union([z.string(), z.number()]).nullable().optional(),
  rentComponent: z.union([z.string(), z.number()]).nullable().optional(),
  extraFixedComponent: z.union([z.string(), z.number()]).nullable().optional(),
  profitSharePct: z.union([z.string(), z.number()]).nullable().optional(),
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
    if (access.isCustodianScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Custodians do not have access to workspace agreements"
      );
    }

    const agreements = await listAgreementSummaries(
      workspaceId,
      viewerScopeFromAccess(access)
    );

    return apiSuccess(agreements, {
      count: agreements.length,
      canManageAgreements: access.canApprove,
      canSettle: access.canApprove,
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
    const access = await requireWorkspaceRole(
      user.id,
      workspaceId,
      "approvals:review"
    );
    await assertTenantFeature(access.workspace.tenantId, "agreementsAndFleet");

    const rawBody: unknown = await req.json();
    const input = createAgreementSchema.parse(rawBody);

    const party = await db.party.findFirst({
      where: { id: input.partyId, workspaceId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!party) {
      throw new ApiError(404, "PARTY_NOT_FOUND", "Selected party not found");
    }

    let resolvedAssetLeaseId: string | null = null;
    if (input.assetLeaseId) {
      const asset = await db.assetLease.findFirst({
        where: { id: input.assetLeaseId, workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!asset) {
        throw new ApiError(404, "ASSET_NOT_FOUND", "Selected vehicle/asset not found");
      }
      resolvedAssetLeaseId = asset.id;
    }

    const rawFixedAmount =
      input.fixedAmount !== undefined &&
      input.fixedAmount !== null &&
      input.fixedAmount !== ""
        ? toDecimal(input.fixedAmount)
        : null;

    const rawRent =
      input.rentComponent !== undefined &&
      input.rentComponent !== null &&
      input.rentComponent !== ""
        ? toDecimal(input.rentComponent)
        : null;

    const rawExtra =
      input.extraFixedComponent !== undefined &&
      input.extraFixedComponent !== null &&
      input.extraFixedComponent !== ""
        ? toDecimal(input.extraFixedComponent)
        : null;

    if (
      (rawRent !== null && rawRent.lessThan(0)) ||
      (rawExtra !== null && rawExtra.lessThan(0)) ||
      (rawFixedAmount !== null && rawFixedAmount.lessThan(0))
    ) {
      throw new ApiError(400, "INVALID_AMOUNT", "Fixed, rent, and extra amounts cannot be negative");
    }

    const { rentComponent, extraFixedComponent, fixedAmount } =
      resolveHybridFixedAmount({
        rentComponent: rawRent,
        extraFixedComponent: rawExtra,
        fixedAmount: rawFixedAmount,
      });

    const profitSharePct =
      input.profitSharePct !== undefined &&
      input.profitSharePct !== null &&
      input.profitSharePct !== ""
        ? toDecimal(input.profitSharePct)
        : null;

    if (
      profitSharePct !== null &&
      (profitSharePct.lessThan(0) || profitSharePct.greaterThan(100))
    ) {
      throw new ApiError(
        400,
        "INVALID_PERCENTAGE",
        "Profit share percentage must be between 0 and 100"
      );
    }

    const hasKharchaAccount =
      input.hasKharchaAccount ??
      (input.kind === "IN_HOUSE_WORKER" || input.kind === "ASSOCIATED_TEAM");

    const created = await db.$transaction(async (tx) => {
      const agreement = await tx.agreement.create({
        data: {
          workspaceId,
          partyId: input.partyId,
          assetLeaseId: resolvedAssetLeaseId,
          title: input.title,
          scopeLabel: input.scopeLabel?.trim() || null,
          kind: input.kind,
          settlementCycle: input.settlementCycle,
          hasKharchaAccount,
          rateType: input.rateType,
          fixedAmount,
          rentComponent,
          extraFixedComponent,
          profitSharePct,
          notes: input.notes?.trim() || null,
        },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "AGREEMENT_CREATED",
          entityType: "Agreement",
          entityId: agreement.id,
          metadata: {
            partyName: party.name,
            kind: agreement.kind,
            rateType: agreement.rateType,
            fixedAmount: fixedAmount ? formatDecimal(fixedAmount) : null,
            profitSharePct: profitSharePct ? formatDecimal(profitSharePct) : null,
          },
        },
        tx
      );

      return agreement;
    });

    const summaries = await listAgreementSummaries(
      workspaceId,
      viewerScopeFromAccess(access)
    );
    const createdSummary = summaries.find((a) => a.id === created.id);

    return apiSuccess(createdSummary ?? created, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
