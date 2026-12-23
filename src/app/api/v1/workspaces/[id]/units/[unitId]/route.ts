import { z } from "zod";
import { UnitStatus } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal, toQuantityDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { serializeUnitDetail, UNIT_DETAIL_INCLUDE } from "@/lib/units";

const updateUnitSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  status: z.nativeEnum(UnitStatus).optional(),
  expectedSalePrice: z.union([z.string(), z.number()]).nullable().optional(),
  lowStockThreshold: z.union([z.string(), z.number()]).nullable().optional(),
  customerPartyId: z.string().trim().min(1).nullable().optional(),
  supplierPartyId: z.string().trim().min(1).nullable().optional(),
});

async function getUnitAttachments(workspaceId: string, unitId: string) {
  const rows = await db.attachment.findMany({
    where: {
      workspaceId,
      entityType: "UNIT",
      entityId: unitId,
    },
    orderBy: { createdAt: "desc" },
  });

  return rows.map((a) => ({
    id: a.id,
    workspaceId: a.workspaceId,
    entityType: a.entityType,
    entityId: a.entityId,
    url: a.url,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    caption: a.caption,
    uploadedByUserId: a.uploadedByUserId,
    createdAt: a.createdAt.toISOString(),
  }));
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, unitId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");
    if (access.isContributorScoped || access.isCustodianScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Your role in this workspace does not have access to inventory units"
      );
    }

    const [unit, attachments] = await Promise.all([
      db.unit.findFirst({
        where: { id: unitId, workspaceId, deletedAt: null },
        include: UNIT_DETAIL_INCLUDE,
      }),
      getUnitAttachments(workspaceId, unitId),
    ]);

    if (!unit) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Unit not found");
    }

    return apiSuccess(
      serializeUnitDetail(unit, attachments, access.canViewProfit),
      {
        canViewProfit: access.canViewProfit,
        canWriteUnits:
          (!access.isCustodianScoped && !access.isContributorScoped),
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, unitId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const rawBody: unknown = await req.json();
    const input = updateUnitSchema.parse(rawBody);

    const existing = await db.unit.findFirst({
      where: { id: unitId, workspaceId, deletedAt: null },
      select: { id: true, code: true, status: true },
    });

    if (!existing) {
      throw new ApiError(404, "UNIT_NOT_FOUND", "Unit not found");
    }

    const parsedExpectedSalePrice =
      input.expectedSalePrice !== undefined
        ? input.expectedSalePrice === null
          ? null
          : toDecimal(input.expectedSalePrice)
        : undefined;
    if (parsedExpectedSalePrice && parsedExpectedSalePrice.lessThan(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Expected sale price cannot be negative");
    }

    const parsedLowStockThreshold =
      input.lowStockThreshold !== undefined
        ? input.lowStockThreshold === null
          ? null
          : toQuantityDecimal(input.lowStockThreshold)
        : undefined;
    if (parsedLowStockThreshold && parsedLowStockThreshold.lessThan(0)) {
      throw new ApiError(400, "INVALID_QUANTITY", "Low stock threshold cannot be negative");
    }

    // Validate referenced parties belong to this workspace
    const referencedPartyIds = Array.from(
      new Set(
        [input.customerPartyId, input.supplierPartyId].filter(
          (id): id is string => Boolean(id)
        )
      )
    );
    if (referencedPartyIds.length > 0) {
      const validParties = await db.party.findMany({
        where: {
          id: { in: referencedPartyIds },
          workspaceId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (validParties.length !== referencedPartyIds.length) {
        throw new ApiError(
          400,
          "PARTY_NOT_FOUND",
          "Selected customer or supplier party does not belong to this workspace"
        );
      }
    }

    // Block manually flipping a SOLD unit's status when it is linked to an active SalesInvoice
    if (
      input.status !== undefined &&
      existing.status === "SOLD" &&
      input.status !== "SOLD"
    ) {
      const activeInvoiceItem = await db.salesInvoiceItem.findFirst({
        where: {
          unitId,
          invoice: {
            workspaceId,
            status: { not: "VOIDED" },
          },
        },
        select: { invoice: { select: { invoiceNumber: true } } },
      });
      if (activeInvoiceItem) {
        throw new ApiError(
          400,
          "UNIT_LOCKED_BY_INVOICE",
          `This unit was sold on Invoice ${activeInvoiceItem.invoice.invoiceNumber}. Void the invoice instead of changing status manually.`
        );
      }
    }

    const updated = await db.$transaction(async (tx) => {
      const unit = await tx.unit.update({
        where: { id: unitId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(parsedExpectedSalePrice !== undefined
            ? { expectedSalePrice: parsedExpectedSalePrice }
            : {}),
          ...(parsedLowStockThreshold !== undefined
            ? { lowStockThreshold: parsedLowStockThreshold }
            : {}),
          ...(input.customerPartyId !== undefined
            ? { customerPartyId: input.customerPartyId }
            : {}),
          ...(input.supplierPartyId !== undefined
            ? { supplierPartyId: input.supplierPartyId }
            : {}),
        },
        include: UNIT_DETAIL_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "UNIT_UPDATED",
          entityType: "Unit",
          entityId: unit.id,
          metadata: {
            code: unit.code,
            previousStatus: existing.status,
            nextStatus: unit.status,
          },
        },
        tx
      );

      return unit;
    });

    const attachments = await getUnitAttachments(workspaceId, unitId);
    return apiSuccess(
      serializeUnitDetail(updated, attachments, access.canViewProfit)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
