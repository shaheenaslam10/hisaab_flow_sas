import { z } from "zod";
import { WalletType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  formatDecimal,
  getWalletBalances,
  toDecimal,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const createWalletSchema = z.object({
  name: z.string().trim().min(2, "Wallet name must be at least 2 characters").max(80),
  type: z.nativeEnum(WalletType),
  ownerUserId: z.string().trim().min(1).nullable().optional(),
  isExternalCustodian: z.boolean().optional(),
  openingBalance: z.union([z.string(), z.number()]).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const wallets = await getWalletBalances(
      workspaceId,
      viewerScopeFromAccess(access)
    );

    return apiSuccess(wallets, {
      count: wallets.length,
      canManageWallets: access.canManageWallets,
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
    const access = await requireWorkspaceRole(user.id, workspaceId, "wallets:manage");

    const rawBody: unknown = await req.json();
    const input = createWalletSchema.parse(rawBody);
    const openingBalance =
      input.openingBalance !== undefined
        ? toDecimal(input.openingBalance)
        : toDecimal(0);

    const isExternalCustodian =
      input.isExternalCustodian ?? input.type === "CUSTODIAN_EXTERNAL";

    if (input.ownerUserId) {
      const member = await db.workspaceMember.findFirst({
        where: {
          workspaceId,
          userId: input.ownerUserId,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!member) {
        throw new ApiError(
          400,
          "MEMBER_NOT_FOUND",
          "Assigned wallet owner must be an active member of this workspace"
        );
      }
    }

    const wallet = await db.$transaction(async (tx) => {
      const created = await tx.wallet.create({
        data: {
          workspaceId,
          ownerUserId: input.ownerUserId ?? null,
          name: input.name,
          type: input.type,
          isExternalCustodian,
          openingBalance,
        },
        include: {
          owner: { select: { name: true } },
        },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "WALLET_CREATED",
          entityType: "Wallet",
          entityId: created.id,
          metadata: {
            name: created.name,
            type: created.type,
            isExternalCustodian: created.isExternalCustodian,
            openingBalance: formatDecimal(created.openingBalance),
          },
        },
        tx
      );

      return created;
    });

    return apiSuccess(
      {
        id: wallet.id,
        workspaceId: wallet.workspaceId,
        ownerUserId: wallet.ownerUserId,
        ownerName: wallet.owner?.name ?? null,
        name: wallet.name,
        type: wallet.type,
        isExternalCustodian: wallet.isExternalCustodian,
        openingBalance: formatDecimal(wallet.openingBalance),
        currentBalance: formatDecimal(wallet.openingBalance),
        isActive: wallet.isActive,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
