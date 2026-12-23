import { z } from "zod";
import {
  Prisma,
  UnitCostType,
  UnitMode,
  UnitStatus,
} from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDecimal, toQuantityDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  addUnitCostInTx,
  generateNextUnitCode,
  serializeUnitSummary,
  UNIT_SUMMARY_INCLUDE,
} from "@/lib/units";

const createUnitSchema = z.object({
  code: z.string().trim().min(2).max(24).optional().or(z.literal("")),
  title: z.string().trim().min(2, "Unit title must be at least 2 characters").max(120),
  description: z.string().trim().max(400).nullable().optional(),
  mode: z.nativeEnum(UnitMode),
  status: z.nativeEnum(UnitStatus).optional(),
  quantity: z.union([z.string(), z.number()]).optional(),
  unitOfMeasure: z.string().trim().min(1).max(20).optional(),
  lowStockThreshold: z.union([z.string(), z.number()]).nullable().optional(),
  supplierPartyId: z.string().trim().min(1).nullable().optional(),
  customerPartyId: z.string().trim().min(1).nullable().optional(),
  expectedSalePrice: z.union([z.string(), z.number()]).nullable().optional(),
  initialCost: z
    .object({
      costType: z.nativeEnum(UnitCostType).optional(),
      label: z.string().trim().min(2).max(120).optional(),
      amount: z.union([z.string(), z.number()]),
      paidByWalletId: z.string().trim().min(1).nullable().optional(),
      partyId: z.string().trim().min(1).nullable().optional(),
    })
    .optional(),
  attachmentId: z.string().trim().min(1).optional(),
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
        "Your role in this workspace does not have access to inventory units"
      );
    }

    const url = new URL(req.url);
    const modeParam = url.searchParams.get("mode");
    const statusParam = url.searchParams.get("status");
    const q = url.searchParams.get("q")?.trim();
    const lowStockOnly = url.searchParams.get("lowStockOnly") === "true";

    const where: Prisma.UnitWhereInput = {
      workspaceId,
      deletedAt: null,
    };

    if (modeParam && Object.values(UnitMode).includes(modeParam as UnitMode)) {
      where.mode = modeParam as UnitMode;
    }

    if (
      statusParam &&
      Object.values(UnitStatus).includes(statusParam as UnitStatus)
    ) {
      where.status = statusParam as UnitStatus;
    }

    if (q) {
      where.OR = [
        { code: { contains: q } },
        { title: { contains: q } },
        { description: { contains: q } },
      ];
    }

    const units = await db.unit.findMany({
      where,
      include: UNIT_SUMMARY_INCLUDE,
      orderBy: [{ createdAt: "desc" }],
    });

    const unitIds = units.map((u) => u.id);
    const coverAttachments =
      unitIds.length > 0
        ? await db.attachment.findMany({
            where: {
              workspaceId,
              entityType: "UNIT",
              entityId: { in: unitIds },
            },
            orderBy: { createdAt: "asc" },
            select: { entityId: true, url: true },
          })
        : [];

    const coverByUnit = new Map<string, string>();
    for (const att of coverAttachments) {
      if (!coverByUnit.has(att.entityId)) {
        coverByUnit.set(att.entityId, att.url);
      }
    }

    let serialized = units.map((u) =>
      serializeUnitSummary(u, coverByUnit.get(u.id) ?? null, access.canViewProfit)
    );

    if (lowStockOnly) {
      serialized = serialized.filter((u) => u.isLowStock);
    }

    return apiSuccess(serialized, {
      count: serialized.length,
      canViewProfit: access.canViewProfit,
      canWriteUnits:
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
    const input = createUnitSchema.parse(rawBody);

    const quantity =
      input.quantity !== undefined
        ? toQuantityDecimal(input.quantity)
        : toQuantityDecimal(1);
    if (quantity.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "INVALID_QUANTITY", "Quantity must be greater than 0");
    }

    const lowStockThreshold =
      input.lowStockThreshold !== undefined && input.lowStockThreshold !== null
        ? toQuantityDecimal(input.lowStockThreshold)
        : null;
    if (lowStockThreshold !== null && lowStockThreshold.lessThan(0)) {
      throw new ApiError(400, "INVALID_QUANTITY", "Low stock threshold cannot be negative");
    }

    const expectedSalePrice =
      input.expectedSalePrice !== undefined && input.expectedSalePrice !== null
        ? toDecimal(input.expectedSalePrice)
        : null;
    if (expectedSalePrice !== null && expectedSalePrice.lessThan(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Expected sale price cannot be negative");
    }

    // Validate referenced parties belong to this workspace (prevents cross-tenant Mixed-ID injection)
    const referencedPartyIds = Array.from(
      new Set(
        [input.supplierPartyId, input.customerPartyId].filter(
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
          "Selected supplier or customer party does not belong to this workspace"
        );
      }
    }

    const defaultStatus: UnitStatus =
      input.status ??
      (input.mode === "PASS_THROUGH"
        ? "BOOKED"
        : input.mode === "REFURBISH" || input.mode === "MANUFACTURED"
          ? "IN_PROGRESS"
          : "READY");

    const created = await db.$transaction(async (tx) => {
      const code =
        input.code && input.code.trim().length > 0
          ? input.code.trim().toUpperCase()
          : await generateNextUnitCode(
              workspaceId,
              input.mode,
              tx,
              access.workspace.template
            );

      const duplicate = await tx.unit.findUnique({
        where: { workspaceId_code: { workspaceId, code } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ApiError(
          409,
          "DUPLICATE_UNIT_CODE",
          `Unit code ${code} already exists in this workspace`
        );
      }

      const unit = await tx.unit.create({
        data: {
          workspaceId,
          code,
          title: input.title,
          description: input.description?.trim() || null,
          mode: input.mode,
          status: defaultStatus,
          quantity,
          unitOfMeasure: input.unitOfMeasure?.trim() || "pcs",
          lowStockThreshold,
          supplierPartyId: input.supplierPartyId ?? null,
          customerPartyId: input.customerPartyId ?? null,
          expectedSalePrice,
        },
      });

      if (input.initialCost) {
        const costAmount = toDecimal(input.initialCost.amount);
        if (costAmount.greaterThan(0)) {
          const isPassThrough = input.mode === "PASS_THROUGH";
          await addUnitCostInTx(tx, access, {
            unitId: unit.id,
            unitCode: unit.code,
            unitTitle: unit.title,
            costType:
              input.initialCost.costType ??
              (isPassThrough ? "PASS_THROUGH_SOURCE" : "PURCHASE"),
            label:
              input.initialCost.label ??
              (isPassThrough
                ? "Pass-through supplier booking"
                : "Initial purchase cost"),
            amount: costAmount,
            paidByWalletId: input.initialCost.paidByWalletId ?? null,
            partyId:
              input.initialCost.partyId ?? input.supplierPartyId ?? null,
          });
        }
      }

      if (input.attachmentId) {
        await tx.attachment.updateMany({
          where: { id: input.attachmentId, workspaceId },
          data: { entityType: "UNIT", entityId: unit.id },
        });
      }

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "UNIT_CREATED",
          entityType: "Unit",
          entityId: unit.id,
          metadata: {
            code: unit.code,
            title: unit.title,
            mode: unit.mode,
            status: unit.status,
          },
        },
        tx
      );

      const full = await tx.unit.findUniqueOrThrow({
        where: { id: unit.id },
        include: UNIT_SUMMARY_INCLUDE,
      });

      const cover = await tx.attachment.findFirst({
        where: { workspaceId, entityType: "UNIT", entityId: unit.id },
        orderBy: { createdAt: "asc" },
        select: { url: true },
      });

      return serializeUnitSummary(full, cover?.url ?? null, access.canViewProfit);
    });

    return apiSuccess(created, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
