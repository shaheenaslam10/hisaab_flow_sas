import {
  Prisma,
  type WorkspaceRole,
  type WorkspaceTemplate,
  type WorkspaceType,
} from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  buildScopedTransactionWhere,
  formatDecimal,
  getWalletBalances,
  getWhoOwesWhom,
  viewerScopeFromAccess,
} from "@/lib/ledger";
import { getWorkspaceSmartNudges } from "@/lib/nudges";
import {
  hasRolePermission,
  type WorkspaceAccessContext,
} from "@/lib/rbac";
import {
  getSpaceGroup,
  parseEnabledModules,
  resolveWorkspaceModules,
  type SpaceGroup,
  type WorkspaceModules,
} from "@/lib/workspace-modules";

const ZERO = new Prisma.Decimal(0);

export interface SpaceOverviewItemDTO {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  currency: string;
  group: SpaceGroup;
  role: WorkspaceRole;
  enabledModules: WorkspaceModules;
  walletBalance: string;
  toReceive: string;
  toPay: string;
  pendingCount: number;
  dueNudgesCount: number;
}

export interface CurrencyCombinedSummaryDTO {
  currency: string;
  spaceCount: number;
  totalWalletBalance: string;
  totalToReceive: string;
  totalToPay: string;
  totalPendingApprovals: number;
  totalDueNudges: number;
}

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth(req);

    const memberships = await db.workspaceMember.findMany({
      where: {
        userId: user.id,
        isActive: true,
        deletedAt: null,
        workspace: {
          isActive: true,
          deletedAt: null,
          tenant: {
            deletedAt: null,
            isSuspended: false,
          },
        },
      },
      include: {
        workspace: {
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    const spaces: SpaceOverviewItemDTO[] = await Promise.all(
      memberships.map(async (membership) => {
        const { tenant, ...workspace } = membership.workspace;
        const access: WorkspaceAccessContext = {
          userId: user.id,
          workspace,
          member: membership,
          memberRole: membership.role,
          effectiveRole: membership.role,
          canViewProfit:
            membership.role === "PRIMARY_OWNER" || membership.canViewProfit,
          canApprove: hasRolePermission(
            membership.role,
            "approvals:review",
            membership.canViewProfit
          ),
          canVoid: hasRolePermission(
            membership.role,
            "transactions:void",
            membership.canViewProfit
          ),
          canManageWallets: hasRolePermission(
            membership.role,
            "wallets:manage",
            membership.canViewProfit
          ),
          canManageParties: hasRolePermission(
            membership.role,
            "parties:manage",
            membership.canViewProfit
          ),
          isCustodianScoped: membership.role === "CUSTODIAN",
          isContributorScoped: membership.role === "CONTRIBUTOR",
        };

        const viewerScope = viewerScopeFromAccess(access);
        const resolvedModules = resolveWorkspaceModules({
          type: workspace.type,
          template: workspace.template,
          enabledModules: parseEnabledModules(workspace.enabledModules),
        });

        const [wallets, whoOwesWhom, nudgeResult, pendingCount] =
          await Promise.all([
            access.isContributorScoped
              ? Promise.resolve([])
              : getWalletBalances(workspace.id, viewerScope),
            getWhoOwesWhom(workspace.id, viewerScope),
            getWorkspaceSmartNudges(access),
            (async () => {
              if (access.isCustodianScoped) {
                return 0;
              }
              if (access.isContributorScoped) {
                const scopedWhere = await buildScopedTransactionWhere(
                  workspace.id,
                  viewerScope
                );
                const [txCount, wlCount] = await Promise.all([
                  db.transaction.count({
                    where: { AND: [scopedWhere, { status: "PENDING" }] },
                  }),
                  db.workLog.count({
                    where: {
                      workspaceId: workspace.id,
                      status: "PENDING",
                      party: { linkedUserId: user.id },
                    },
                  }),
                ]);
                return txCount + wlCount;
              }

              const [txCount, wlCount] = await Promise.all([
                db.transaction.count({
                  where: { workspaceId: workspace.id, status: "PENDING" },
                }),
                db.workLog.count({
                  where: { workspaceId: workspace.id, status: "PENDING" },
                }),
              ]);
              return txCount + wlCount;
            })(),
          ]);

        let walletBalanceDecimal = ZERO;
        if (access.isCustodianScoped) {
          walletBalanceDecimal = wallets.reduce(
            (sum, w) => sum.plus(new Prisma.Decimal(w.currentBalance)),
            ZERO
          );
        } else if (!access.isContributorScoped) {
          walletBalanceDecimal = wallets
            .filter((w) => !w.isExternalCustodian)
            .reduce(
              (sum, w) => sum.plus(new Prisma.Decimal(w.currentBalance)),
              ZERO
            );
        }

        // Count actionable due nudges (excluding PENDING_APPROVAL which is already in pendingCount)
        const dueNudgesCount = nudgeResult.nudges.filter(
          (n) => n.type !== "PENDING_APPROVAL"
        ).length;

        return {
          id: workspace.id,
          tenantId: tenant.id,
          tenantName: tenant.name,
          name: workspace.name,
          type: workspace.type,
          template: workspace.template,
          currency: workspace.currency,
          group: getSpaceGroup(workspace.type),
          role: membership.role,
          enabledModules: resolvedModules,
          walletBalance: formatDecimal(walletBalanceDecimal),
          toReceive: whoOwesWhom.toReceiveTotal,
          toPay: whoOwesWhom.toPayTotal,
          pendingCount,
          dueNudgesCount,
        };
      })
    );

    const bucketMap = new Map<
      string,
      {
        currency: string;
        spaceCount: number;
        totalWalletBalance: Prisma.Decimal;
        totalToReceive: Prisma.Decimal;
        totalToPay: Prisma.Decimal;
        totalPendingApprovals: number;
        totalDueNudges: number;
      }
    >();

    for (const space of spaces) {
      const existing = bucketMap.get(space.currency) ?? {
        currency: space.currency,
        spaceCount: 0,
        totalWalletBalance: ZERO,
        totalToReceive: ZERO,
        totalToPay: ZERO,
        totalPendingApprovals: 0,
        totalDueNudges: 0,
      };
      existing.spaceCount += 1;
      existing.totalWalletBalance = existing.totalWalletBalance.plus(
        new Prisma.Decimal(space.walletBalance)
      );
      existing.totalToReceive = existing.totalToReceive.plus(
        new Prisma.Decimal(space.toReceive)
      );
      existing.totalToPay = existing.totalToPay.plus(
        new Prisma.Decimal(space.toPay)
      );
      existing.totalPendingApprovals += space.pendingCount;
      existing.totalDueNudges += space.dueNudgesCount;
      bucketMap.set(space.currency, existing);
    }

    const byCurrency: CurrencyCombinedSummaryDTO[] = Array.from(
      bucketMap.values()
    ).map((bucket) => ({
      currency: bucket.currency,
      spaceCount: bucket.spaceCount,
      totalWalletBalance: formatDecimal(bucket.totalWalletBalance),
      totalToReceive: formatDecimal(bucket.totalToReceive),
      totalToPay: formatDecimal(bucket.totalToPay),
      totalPendingApprovals: bucket.totalPendingApprovals,
      totalDueNudges: bucket.totalDueNudges,
    }));

    const primary = byCurrency[0] ?? {
      currency: "PKR",
      spaceCount: 0,
      totalWalletBalance: "0.00",
      totalToReceive: "0.00",
      totalToPay: "0.00",
      totalPendingApprovals: 0,
      totalDueNudges: 0,
    };

    return apiSuccess(
      {
        combined: {
          primaryCurrency: primary.currency,
          totalWalletBalance: primary.totalWalletBalance,
          totalToReceive: primary.totalToReceive,
          totalToPay: primary.totalToPay,
          totalPendingApprovals: byCurrency.reduce(
            (sum, b) => sum + b.totalPendingApprovals,
            0
          ),
          totalDueNudges: byCurrency.reduce(
            (sum, b) => sum + b.totalDueNudges,
            0
          ),
          byCurrency,
        },
        spaces,
      },
      { count: spaces.length }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
