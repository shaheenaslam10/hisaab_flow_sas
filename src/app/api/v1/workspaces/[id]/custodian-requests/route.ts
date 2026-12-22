import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  formatDecimal,
  serializeTransaction,
  toDecimal,
  TRANSACTION_INCLUDE,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const custodianRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("CASH_HANDOFF"),
    fromWalletId: z.string().trim().min(1, "Select your wallet"),
    toWalletId: z.string().trim().min(1, "Select shop cash wallet"),
    amount: z.union([z.string(), z.number()]),
    title: z.string().trim().max(140).optional(),
    notes: z.string().trim().max(400).nullable().optional(),
  }),
  z.object({
    mode: z.literal("SUPPLIER_PAYOUT"),
    fromWalletId: z.string().trim().min(1, "Select your wallet"),
    supplierPartyId: z.string().trim().min(1, "Select supplier"),
    amount: z.union([z.string(), z.number()]),
    title: z.string().trim().max(140).optional(),
    notes: z.string().trim().max(400).nullable().optional(),
  }),
]);

/**
 * Allows a family CUSTODIAN (e.g., holding JazzCash / Bank) to submit a
 * PENDING cash handoff to a shop cash wallet OR a PENDING online supplier
 * payout. Always saves as PENDING so Father/Owner approves with 1 tap on /.
 */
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
      "wallet:own_transfers"
    );

    const rawBody: unknown = await req.json();
    const input = custodianRequestSchema.parse(rawBody);

    const amount = toDecimal(input.amount);
    if (amount.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "INVALID_AMOUNT", "Amount must be greater than 0");
    }

    const fromWallet = await db.wallet.findFirst({
      where: {
        id: input.fromWalletId,
        workspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, name: true, ownerUserId: true },
    });

    if (!fromWallet) {
      throw new ApiError(404, "WALLET_NOT_FOUND", "Source wallet not found");
    }

    if (fromWallet.ownerUserId !== user.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only submit custodian requests from your own assigned wallet"
      );
    }

    if (input.mode === "CASH_HANDOFF") {
      if (input.toWalletId === fromWallet.id) {
        throw new ApiError(
          400,
          "INVALID_TRANSFER",
          "Destination shop wallet must be different from your wallet"
        );
      }

      const toWallet = await db.wallet.findFirst({
        where: {
          id: input.toWalletId,
          workspaceId,
          isExternalCustodian: false,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });

      if (!toWallet) {
        throw new ApiError(
          404,
          "WALLET_NOT_FOUND",
          "Target shop cash wallet not found"
        );
      }

      const title =
        input.title?.trim() ||
        `Cash handoff: ${fromWallet.name} -> ${toWallet.name}`;

      const created = await db.$transaction(async (tx) => {
        const record = await tx.transaction.create({
          data: {
            workspaceId,
            kind: "TRANSFER",
            status: "PENDING",
            totalAmount: amount,
            occurredAt: new Date(),
            title,
            notes: input.notes?.trim() || null,
            createdByUserId: user.id,
            lines: {
              create: [
                {
                  walletId: fromWallet.id,
                  amountDelta: amount.neg(),
                  lineNote: `Cash handed over from ${fromWallet.name}`,
                },
                {
                  walletId: toWallet.id,
                  amountDelta: amount,
                  lineNote: `Cash received into ${toWallet.name}`,
                },
              ],
            },
          },
          include: TRANSACTION_INCLUDE,
        });

        await writeAuditLog(
          {
            tenantId: access.workspace.tenantId,
            workspaceId,
            actorUserId: user.id,
            action: "CUSTODIAN_REQUEST_SUBMITTED",
            entityType: "Transaction",
            entityId: record.id,
            metadata: {
              mode: "CASH_HANDOFF",
              fromWallet: fromWallet.name,
              toWallet: toWallet.name,
              amount: formatDecimal(amount),
            },
          },
          tx
        );

        return record;
      });

      return apiSuccess(serializeTransaction(created), { pendingApproval: true }, 201);
    }

    // SUPPLIER_PAYOUT
    const supplier = await db.party.findFirst({
      where: {
        id: input.supplierPartyId,
        workspaceId,
        type: "SUPPLIER",
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, name: true },
    });

    if (!supplier) {
      throw new ApiError(404, "SUPPLIER_NOT_FOUND", "Selected supplier not found");
    }

    const title =
      input.title?.trim() ||
      `Online payout to ${supplier.name} (${fromWallet.name})`;

    const created = await db.$transaction(async (tx) => {
      const record = await tx.transaction.create({
        data: {
          workspaceId,
          kind: "SETTLEMENT",
          status: "PENDING",
          totalAmount: amount,
          occurredAt: new Date(),
          title,
          notes: input.notes?.trim() || null,
          partyId: supplier.id,
          createdByUserId: user.id,
          lines: {
            create: [
              {
                walletId: fromWallet.id,
                amountDelta: amount.neg(),
                lineNote: `Online transfer from ${fromWallet.name}`,
              },
              {
                partyId: supplier.id,
                amountDelta: amount,
                lineNote: `Supplier payout to ${supplier.name}`,
              },
            ],
          },
        },
        include: TRANSACTION_INCLUDE,
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "CUSTODIAN_REQUEST_SUBMITTED",
          entityType: "Transaction",
          entityId: record.id,
          metadata: {
            mode: "SUPPLIER_PAYOUT",
            fromWallet: fromWallet.name,
            supplierName: supplier.name,
            amount: formatDecimal(amount),
          },
        },
        tx
      );

      return record;
    });

    return apiSuccess(serializeTransaction(created), { pendingApproval: true }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
