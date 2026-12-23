import crypto from "node:crypto";
import type { WorkspaceRole } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import {
  hashPassword,
  normalizeIdentifier,
  normalizePhone,
  verifyPassword,
} from "@/lib/auth";
import { db } from "@/lib/db";
import { assertTenantMemberLimit } from "@/lib/plan-limits";
import { canManageTargetRole, type WorkspaceAccessContext } from "@/lib/rbac";
import { getSpaceGroup } from "@/lib/workspace-modules";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface WorkspaceInviteDTO {
  id: string;
  token: string;
  workspaceId: string;
  role: WorkspaceRole;
  canViewProfit: boolean;
  autoCreateCustodianWallet: boolean;
  walletName: string | null;
  inviteeLabel: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedByName: string | null;
  createdByName: string;
  createdAt: string;
  isExpired: boolean;
}

export interface PublicInviteInfoDTO {
  token: string;
  workspaceName: string;
  workspaceType: string;
  spaceGroup: "BUSINESS" | "LIFE";
  role: WorkspaceRole;
  inviteeLabel: string | null;
  autoCreateCustodianWallet: boolean;
  walletName: string | null;
  expiresAt: string;
  isExpired: boolean;
  isAccepted: boolean;
}

export async function createWorkspaceInvite(
  access: WorkspaceAccessContext,
  input: {
    role: WorkspaceRole;
    canViewProfit?: boolean;
    autoCreateCustodianWallet?: boolean;
    walletName?: string | null;
    inviteeLabel?: string | null;
  }
): Promise<WorkspaceInviteDTO> {
  if (!canManageTargetRole(access.effectiveRole, input.role)) {
    throw new ApiError(
      403,
      "ROLE_ESCALATION_DENIED",
      "Only a Primary Owner can create Primary Owner invites"
    );
  }

  await assertTenantMemberLimit(access.workspace.tenantId);

  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);
  const canViewProfit =
    input.role === "PRIMARY_OWNER"
      ? true
      : input.role === "CO_OWNER" || input.role === "PARTNER"
        ? Boolean(input.canViewProfit)
        : false;
  const autoWallet =
    input.role === "CUSTODIAN" && Boolean(input.autoCreateCustodianWallet);

  const invite = await db.$transaction(async (tx) => {
    const row = await tx.workspaceInvite.create({
      data: {
        token,
        workspaceId: access.workspace.id,
        role: input.role,
        canViewProfit,
        autoCreateCustodianWallet: autoWallet,
        walletName: autoWallet ? input.walletName?.trim() || null : null,
        inviteeLabel: input.inviteeLabel?.trim() || null,
        createdById: access.userId,
        expiresAt,
      },
      include: {
        createdBy: { select: { name: true } },
        acceptedBy: { select: { name: true } },
      },
    });

    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId: access.workspace.id,
        actorUserId: access.userId,
        action: "INVITE_CREATED",
        entityType: "WorkspaceInvite",
        entityId: row.id,
        metadata: {
          role: row.role,
          autoCreateCustodianWallet: row.autoCreateCustodianWallet,
          inviteeLabel: row.inviteeLabel,
        },
      },
      tx
    );

    return row;
  });

  return {
    id: invite.id,
    token: invite.token,
    workspaceId: invite.workspaceId,
    role: invite.role,
    canViewProfit: invite.canViewProfit,
    autoCreateCustodianWallet: invite.autoCreateCustodianWallet,
    walletName: invite.walletName,
    inviteeLabel: invite.inviteeLabel,
    expiresAt: invite.expiresAt.toISOString(),
    acceptedAt: invite.acceptedAt ? invite.acceptedAt.toISOString() : null,
    acceptedByName: invite.acceptedBy?.name ?? null,
    createdByName: invite.createdBy.name,
    createdAt: invite.createdAt.toISOString(),
    isExpired: invite.expiresAt <= new Date(),
  };
}

export async function listWorkspaceInvites(
  workspaceId: string
): Promise<WorkspaceInviteDTO[]> {
  const now = new Date();
  const rows = await db.workspaceInvite.findMany({
    where: { workspaceId },
    include: {
      createdBy: { select: { name: true } },
      acceptedBy: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return rows.map((row) => ({
    id: row.id,
    token: row.token,
    workspaceId: row.workspaceId,
    role: row.role,
    canViewProfit: row.canViewProfit,
    autoCreateCustodianWallet: row.autoCreateCustodianWallet,
    walletName: row.walletName,
    inviteeLabel: row.inviteeLabel,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    acceptedByName: row.acceptedBy?.name ?? null,
    createdByName: row.createdBy.name,
    createdAt: row.createdAt.toISOString(),
    isExpired: row.expiresAt <= now,
  }));
}

export async function revokeWorkspaceInvite(
  access: WorkspaceAccessContext,
  inviteId: string
): Promise<void> {
  const existing = await db.workspaceInvite.findFirst({
    where: { id: inviteId, workspaceId: access.workspace.id },
  });
  if (!existing) {
    throw new ApiError(404, "INVITE_NOT_FOUND", "Invite not found");
  }

  await db.$transaction(async (tx) => {
    await tx.workspaceInvite.delete({ where: { id: existing.id } });
    await writeAuditLog(
      {
        tenantId: access.workspace.tenantId,
        workspaceId: access.workspace.id,
        actorUserId: access.userId,
        action: "INVITE_REVOKED",
        entityType: "WorkspaceInvite",
        entityId: existing.id,
        metadata: { role: existing.role, inviteeLabel: existing.inviteeLabel },
      },
      tx
    );
  });
}

export async function getPublicInviteInfo(
  token: string
): Promise<PublicInviteInfoDTO> {
  const row = await db.workspaceInvite.findUnique({
    where: { token },
    include: {
      workspace: {
        select: {
          name: true,
          type: true,
          isActive: true,
          deletedAt: true,
          tenant: { select: { isSuspended: true, deletedAt: true } },
        },
      },
    },
  });

  if (
    !row ||
    !row.workspace.isActive ||
    row.workspace.deletedAt !== null ||
    row.workspace.tenant.deletedAt !== null ||
    row.workspace.tenant.isSuspended
  ) {
    throw new ApiError(404, "INVITE_NOT_FOUND", "This invite link is invalid or no longer active");
  }

  return {
    token: row.token,
    workspaceName: row.workspace.name,
    workspaceType: row.workspace.type,
    spaceGroup: getSpaceGroup(row.workspace.type),
    role: row.role,
    inviteeLabel: row.inviteeLabel,
    autoCreateCustodianWallet: row.autoCreateCustodianWallet,
    walletName: row.walletName,
    expiresAt: row.expiresAt.toISOString(),
    isExpired: row.expiresAt <= new Date(),
    isAccepted: row.acceptedAt !== null,
  };
}

export async function acceptWorkspaceInvite(
  token: string,
  params: {
    authenticatedUserId?: string | null;
    mode?: "signup" | "login";
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
  }
) {
  const invite = await db.workspaceInvite.findUnique({
    where: { token },
    include: {
      workspace: {
        select: {
          id: true,
          tenantId: true,
          name: true,
          isActive: true,
          deletedAt: true,
          tenant: { select: { isSuspended: true, deletedAt: true } },
        },
      },
    },
  });

  if (
    !invite ||
    !invite.workspace.isActive ||
    invite.workspace.deletedAt !== null ||
    invite.workspace.tenant.deletedAt !== null ||
    invite.workspace.tenant.isSuspended
  ) {
    throw new ApiError(404, "INVITE_NOT_FOUND", "Invite link is invalid or revoked");
  }

  if (invite.acceptedAt !== null) {
    throw new ApiError(409, "INVITE_ALREADY_USED", "This invite link has already been used");
  }

  if (invite.expiresAt <= new Date()) {
    throw new ApiError(410, "INVITE_EXPIRED", "This invite link has expired. Ask the owner for a new link.");
  }

  let resolvedUserId = params.authenticatedUserId ?? null;
  let resolvedUserName = "";
  let createdNewUser = false;

  if (resolvedUserId) {
    const existing = await db.user.findFirst({
      where: { id: resolvedUserId, isActive: true, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!existing) {
      throw new ApiError(401, "UNAUTHORIZED", "Signed-in account not found");
    }
    resolvedUserName = existing.name;
  } else {
    const email = params.email ? normalizeIdentifier(params.email) : null;
    const phone = params.phone ? normalizePhone(params.phone) : null;

    if (!email && !phone) {
      throw new ApiError(400, "IDENTIFIER_REQUIRED", "Enter an email address or phone number");
    }
    if (!params.password || params.password.length < 6) {
      throw new ApiError(400, "PASSWORD_REQUIRED", "Enter a password (at least 6 characters)");
    }

    const existing = await db.user.findFirst({
      where: {
        deletedAt: null,
        OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
      },
    });

    if (params.mode === "login" || existing) {
      if (!existing || !existing.isActive) {
        throw new ApiError(401, "INVALID_CREDENTIALS", "No active account found with those credentials");
      }
      const valid = await verifyPassword(params.password, existing.passwordHash);
      if (!valid) {
        throw new ApiError(
          401,
          "INVALID_CREDENTIALS",
          "An account with that email/phone already exists — enter its password to join this space."
        );
      }
      resolvedUserId = existing.id;
      resolvedUserName = existing.name;
    } else {
      if (!params.name || params.name.trim().length < 2) {
        throw new ApiError(400, "NAME_REQUIRED", "Enter your full name to create your account");
      }
      createdNewUser = true;
    }
  }

  await assertTenantMemberLimit(invite.workspace.tenantId, resolvedUserId);

  const email = params.email ? normalizeIdentifier(params.email) : null;
  const phone = params.phone ? normalizePhone(params.phone) : null;
  const passwordHash =
    createdNewUser && params.password ? await hashPassword(params.password) : null;

  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`WorkspaceInvite\` WHERE id = ${invite.id} FOR UPDATE`;

    const lockedInvite = await tx.workspaceInvite.findUnique({
      where: { id: invite.id },
      select: { id: true, acceptedAt: true, expiresAt: true },
    });

    if (!lockedInvite) {
      throw new ApiError(404, "INVITE_NOT_FOUND", "Invite link is invalid or revoked");
    }
    if (lockedInvite.acceptedAt !== null) {
      throw new ApiError(409, "INVITE_ALREADY_USED", "This invite link has already been used");
    }
    if (lockedInvite.expiresAt <= new Date()) {
      throw new ApiError(
        410,
        "INVITE_EXPIRED",
        "This invite link has expired. Ask the owner for a new link."
      );
    }

    let userId = resolvedUserId;
    let userName = resolvedUserName;

    if (createdNewUser) {
      const createdUser = await tx.user.create({
        data: {
          name: params.name!.trim(),
          email,
          phone,
          passwordHash: passwordHash!,
        },
        select: { id: true, name: true },
      });
      userId = createdUser.id;
      userName = createdUser.name;
    }

    if (!userId) {
      throw new ApiError(400, "USER_RESOLUTION_FAILED", "Could not resolve invited user");
    }

    const existingMember = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId,
        },
      },
    });

    const membership = existingMember
      ? await tx.workspaceMember.update({
          where: { id: existingMember.id },
          data: {
            role: invite.role,
            canViewProfit: invite.canViewProfit,
            isActive: true,
            deletedAt: null,
          },
        })
      : await tx.workspaceMember.create({
          data: {
            workspaceId: invite.workspaceId,
            userId,
            role: invite.role,
            canViewProfit: invite.canViewProfit,
            isActive: true,
          },
        });

    let createdWalletId: string | null = null;
    if (invite.autoCreateCustodianWallet && invite.role === "CUSTODIAN") {
      const existingWallet = await tx.wallet.findFirst({
        where: {
          workspaceId: invite.workspaceId,
          ownerUserId: userId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!existingWallet) {
        const wallet = await tx.wallet.create({
          data: {
            workspaceId: invite.workspaceId,
            ownerUserId: userId,
            name: invite.walletName?.trim() || `${userName}'s Custodian Wallet`,
            type: "CUSTODIAN_EXTERNAL",
            isExternalCustodian: true,
            openingBalance: 0,
          },
          select: { id: true },
        });
        createdWalletId = wallet.id;
      }
    }

    await tx.workspaceInvite.update({
      where: { id: invite.id },
      data: {
        acceptedAt: new Date(),
        acceptedById: userId,
      },
    });

    await writeAuditLog(
      {
        tenantId: invite.workspace.tenantId,
        workspaceId: invite.workspaceId,
        actorUserId: userId,
        action: "INVITE_ACCEPTED",
        entityType: "WorkspaceMember",
        entityId: membership.id,
        metadata: {
          inviteId: invite.id,
          role: invite.role,
          createdNewUser,
          autoCreatedWalletId: createdWalletId,
        },
      },
      tx
    );

    return {
      userId,
      userName,
      workspaceId: invite.workspaceId,
      workspaceName: invite.workspace.name,
      role: membership.role,
      createdWalletId,
      createdNewUser,
    };
  });

  return result;
}
