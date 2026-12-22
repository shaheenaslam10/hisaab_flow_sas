import { z } from "zod";
import { WorkspaceRole } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import {
  createWorkspaceInvite,
  listWorkspaceInvites,
} from "@/lib/invites";
import { requireWorkspaceRole } from "@/lib/rbac";

const createInviteSchema = z.object({
  role: z.nativeEnum(WorkspaceRole),
  canViewProfit: z.boolean().optional(),
  autoCreateCustodianWallet: z.boolean().optional(),
  walletName: z.string().trim().max(80).nullable().optional(),
  inviteeLabel: z.string().trim().max(80).nullable().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    await requireWorkspaceRole(user.id, workspaceId, "members:manage");

    const invites = await listWorkspaceInvites(workspaceId);
    return apiSuccess(invites, { count: invites.length });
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
      "members:manage"
    );

    const rawBody: unknown = await req.json();
    const input = createInviteSchema.parse(rawBody);
    const invite = await createWorkspaceInvite(access, input);

    const origin = new URL(req.url).origin;
    return apiSuccess(
      {
        ...invite,
        inviteUrl: `${origin}/join/${invite.token}`,
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
