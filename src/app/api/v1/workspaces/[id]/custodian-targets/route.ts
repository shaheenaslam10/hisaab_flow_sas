import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";

/**
 * Returns ONLY non-sensitive target labels (names & IDs — zero balances,
 * zero phone numbers, zero customer lists, zero profit data) so a CUSTODIAN
 * can submit a PENDING cash handoff to a shop wallet or a PENDING online
 * supplier payout for the owner's 1-tap approval.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    if (access.isContributorScoped) {
      throw new ApiError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "Contributors cannot access custodian transfer targets"
      );
    }

    const [myWallets, shopWallets, suppliers] = await Promise.all([
      db.wallet.findMany({
        where: {
          workspaceId,
          ownerUserId: user.id,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, name: true, type: true },
        orderBy: { createdAt: "asc" },
      }),
      db.wallet.findMany({
        where: {
          workspaceId,
          isExternalCustodian: false,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, name: true, type: true },
        orderBy: { createdAt: "asc" },
      }),
      db.party.findMany({
        where: {
          workspaceId,
          type: "SUPPLIER",
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return apiSuccess({
      myWallets,
      shopWallets,
      suppliers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
