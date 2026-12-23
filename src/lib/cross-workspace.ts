import crypto from "node:crypto";
import { Prisma, type WorkspaceRole } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatDecimal,
  serializeTransaction,
  TRANSACTION_INCLUDE,
  type TransactionDTO,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const ALLOWED_CROSS_TRANSFER_ROLES = new Set<WorkspaceRole>([
  "PRIMARY_OWNER",
  "CO_OWNER",
  "MANAGER",
  "CUSTODIAN",
]);

export interface CrossWorkspaceTransferInput {
  fromWorkspaceId: string;
  fromWalletId: string;
  toWorkspaceId: string;
  toWalletId: string;
  amount: Prisma.Decimal;
  title?: string;
  notes?: string | null;
  occurredAt?: Date;
}

export async function executeCrossWorkspaceTransfer(
  userId: string,
  input: CrossWorkspaceTransferInput
): Promise<{
  linkedWorkspaceTransferId: string;
  fromTransaction: TransactionDTO;
  toTransaction: TransactionDTO;
}> {
  if (input.fromWorkspaceId === input.toWorkspaceId) {
    throw new ApiError(
      400,
      "SAME_WORKSPACE",
      "Choose two different workspaces for a cross-workspace transfer"
    );
  }

  if (input.amount.lessThanOrEqualTo(0)) {
    throw new ApiError(
      400,
      "INVALID_AMOUNT",
      "Transfer amount must be greater than 0"
    );
  }

  const [fromAccess, toAccess] = await Promise.all([
    requireWorkspaceRole(userId, input.fromWorkspaceId, "workspace:read"),
    requireWorkspaceRole(userId, input.toWorkspaceId, "workspace:read"),
  ]);

  if (
    !fromAccess.memberRole ||
    !ALLOWED_CROSS_TRANSFER_ROLES.has(fromAccess.memberRole)
  ) {
    throw new ApiError(
      403,
      "INSUFFICIENT_PERMISSIONS",
      "Your role in the source workspace does not allow cross-workspace transfers"
    );
  }

  if (
    !toAccess.memberRole ||
    !ALLOWED_CROSS_TRANSFER_ROLES.has(toAccess.memberRole)
  ) {
    throw new ApiError(
      403,
      "INSUFFICIENT_PERMISSIONS",
      "Your role in the destination workspace does not allow cross-workspace transfers"
    );
  }

  if (fromAccess.workspace.tenantId !== toAccess.workspace.tenantId) {
    throw new ApiError(
      403,
      "CROSS_TENANT_FORBIDDEN",
      "Cross-workspace transfers are only allowed between workspaces in the same organization"
    );
  }

  const [fromWallet, toWallet] = await Promise.all([
    db.wallet.findFirst({
      where: {
        id: input.fromWalletId,
        workspaceId: input.fromWorkspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, name: true, ownerUserId: true },
    }),
    db.wallet.findFirst({
      where: {
        id: input.toWalletId,
        workspaceId: input.toWorkspaceId,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, name: true, ownerUserId: true },
    }),
  ]);

  if (!fromWallet) {
    throw new ApiError(
      404,
      "WALLET_NOT_FOUND",
      "Source wallet not found in source workspace"
    );
  }

  if (!toWallet) {
    throw new ApiError(
      404,
      "WALLET_NOT_FOUND",
      "Destination wallet not found in destination workspace"
    );
  }

  if (fromAccess.isCustodianScoped && fromWallet.ownerUserId !== userId) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Custodians can only transfer from their own assigned wallet"
    );
  }

  if (toAccess.isCustodianScoped && toWallet.ownerUserId !== userId) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Custodians can only transfer into their own assigned wallet"
    );
  }

  const pairId = `xws_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const occurredAt = input.occurredAt ?? new Date();
  const baseTitle = input.title?.trim();
  const fromTitle = baseTitle
    ? `${baseTitle} (→ ${toAccess.workspace.name})`
    : `Transfer to ${toAccess.workspace.name}`;
  const toTitle = baseTitle
    ? `${baseTitle} (← ${fromAccess.workspace.name})`
    : `Transfer from ${fromAccess.workspace.name}`;
  const cleanNotes = input.notes?.trim() || null;

  const result = await db.$transaction(async (tx) => {
    // Lock both workspaces in the same order for transfers in either direction.
    for (const workspaceId of [input.fromWorkspaceId, input.toWorkspaceId].sort()) {
      await tx.$queryRaw`SELECT id FROM \`Workspace\` WHERE id = ${workspaceId} FOR UPDATE`;
    }

    const fromTx = await tx.transaction.create({
      data: {
        workspaceId: input.fromWorkspaceId,
        kind: "TRANSFER",
        status: "POSTED",
        totalAmount: input.amount,
        occurredAt,
        title: fromTitle.slice(0, 140),
        notes: cleanNotes
          ? `${cleanNotes} · Destination: ${toAccess.workspace.name} (${toWallet.name})`
          : `Sent to ${toAccess.workspace.name} (${toWallet.name})`,
        createdByUserId: userId,
        approvedByUserId: userId,
        approvedAt: new Date(),
        linkedWorkspaceTransferId: pairId,
        lines: {
          create: [
            {
              walletId: fromWallet.id,
              amountDelta: input.amount.neg(),
              lineNote: `To ${toAccess.workspace.name} — ${toWallet.name}`,
            },
          ],
        },
      },
      include: TRANSACTION_INCLUDE,
    });

    const toTx = await tx.transaction.create({
      data: {
        workspaceId: input.toWorkspaceId,
        kind: "TRANSFER",
        status: "POSTED",
        totalAmount: input.amount,
        occurredAt,
        title: toTitle.slice(0, 140),
        notes: cleanNotes
          ? `${cleanNotes} · Source: ${fromAccess.workspace.name} (${fromWallet.name})`
          : `Received from ${fromAccess.workspace.name} (${fromWallet.name})`,
        createdByUserId: userId,
        approvedByUserId: userId,
        approvedAt: new Date(),
        linkedWorkspaceTransferId: pairId,
        lines: {
          create: [
            {
              walletId: toWallet.id,
              amountDelta: input.amount,
              lineNote: `From ${fromAccess.workspace.name} — ${fromWallet.name}`,
            },
          ],
        },
      },
      include: TRANSACTION_INCLUDE,
    });

    await Promise.all([
      writeAuditLog(
        {
          tenantId: fromAccess.workspace.tenantId,
          workspaceId: input.fromWorkspaceId,
          actorUserId: userId,
          action: "CROSS_WORKSPACE_TRANSFER_OUT",
          entityType: "Transaction",
          entityId: fromTx.id,
          metadata: {
            linkedWorkspaceTransferId: pairId,
            amount: formatDecimal(input.amount),
            fromWallet: fromWallet.name,
            toWorkspaceId: input.toWorkspaceId,
            toWorkspaceName: toAccess.workspace.name,
            toWallet: toWallet.name,
          },
        },
        tx
      ),
      writeAuditLog(
        {
          tenantId: toAccess.workspace.tenantId,
          workspaceId: input.toWorkspaceId,
          actorUserId: userId,
          action: "CROSS_WORKSPACE_TRANSFER_IN",
          entityType: "Transaction",
          entityId: toTx.id,
          metadata: {
            linkedWorkspaceTransferId: pairId,
            amount: formatDecimal(input.amount),
            fromWorkspaceId: input.fromWorkspaceId,
            fromWorkspaceName: fromAccess.workspace.name,
            fromWallet: fromWallet.name,
            toWallet: toWallet.name,
          },
        },
        tx
      ),
    ]);

    return { fromTx, toTx };
  });

  return {
    linkedWorkspaceTransferId: pairId,
    fromTransaction: serializeTransaction(result.fromTx),
    toTransaction: serializeTransaction(result.toTx),
  };
}
