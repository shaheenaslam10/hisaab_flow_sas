import { z } from "zod";
import { PartyType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { normalizePhone, requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  formatDecimal,
  getPartyBalances,
  toDecimal,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";

const createPartySchema = z.object({
  name: z.string().trim().min(2, "Party name must be at least 2 characters").max(100),
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  type: z.nativeEnum(PartyType),
  linkedUserId: z.string().trim().min(1).nullable().optional(),
  openingBalance: z.union([z.string(), z.number()]).optional(),
  notes: z.string().trim().max(240).optional().or(z.literal("")),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const url = new URL(req.url);
    const typeParam = url.searchParams.get("type");
    const parsedType =
      typeParam && Object.values(PartyType).includes(typeParam as PartyType)
        ? (typeParam as PartyType)
        : undefined;

    const parties = await getPartyBalances(
      workspaceId,
      viewerScopeFromAccess(access),
      parsedType
    );

    return apiSuccess(parties, {
      count: parties.length,
      canManageParties: access.canManageParties,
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
    const access = await requireWorkspaceRole(user.id, workspaceId, "parties:manage");

    const rawBody: unknown = await req.json();
    const input = createPartySchema.parse(rawBody);
    const openingBalance =
      input.openingBalance !== undefined
        ? toDecimal(input.openingBalance)
        : toDecimal(0);

    if (input.linkedUserId) {
      const member = await db.workspaceMember.findFirst({
        where: {
          workspaceId,
          userId: input.linkedUserId,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!member) {
        throw new ApiError(
          400,
          "MEMBER_NOT_FOUND",
          "Linked user must be an active member of this workspace"
        );
      }
    }

    const party = await db.$transaction(async (tx) => {
      const created = await tx.party.create({
        data: {
          workspaceId,
          name: input.name,
          phone: input.phone ? normalizePhone(input.phone) : null,
          type: input.type,
          linkedUserId: input.linkedUserId ?? null,
          openingBalance,
          notes: input.notes || null,
        },
      });

      await writeAuditLog(
        {
          tenantId: access.workspace.tenantId,
          workspaceId,
          actorUserId: user.id,
          action: "PARTY_CREATED",
          entityType: "Party",
          entityId: created.id,
          metadata: {
            name: created.name,
            type: created.type,
            openingBalance: formatDecimal(created.openingBalance),
          },
        },
        tx
      );

      return created;
    });

    return apiSuccess(
      {
        id: party.id,
        workspaceId: party.workspaceId,
        linkedUserId: party.linkedUserId,
        name: party.name,
        phone: party.phone,
        type: party.type,
        openingBalance: formatDecimal(party.openingBalance),
        currentBalance: formatDecimal(party.openingBalance),
        notes: party.notes,
        isActive: party.isActive,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
