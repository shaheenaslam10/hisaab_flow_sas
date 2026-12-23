import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { generateTransactionDraft } from "@/lib/ai-draft";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAiEnabled } from "@/lib/features";
import { requireWorkspaceRole } from "@/lib/rbac";

const draftRequestSchema = z
  .object({
    text: z.string().trim().max(500).optional(),
    imageBase64: z.string().max(3_000_000).optional(),
    imageMimeType: z
      .enum(["image/webp", "image/jpeg", "image/png"])
      .optional(),
  })
  .refine((d) => Boolean((d.text && d.text.length > 0) || d.imageBase64), {
    message: "Provide voice/text input or a receipt image to parse",
  });

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isAiEnabled()) {
      throw new ApiError(
        503,
        "FEATURE_DISABLED",
        "AI features are currently disabled."
      );
    }

    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const rawBody: unknown = await req.json();
    const input = draftRequestSchema.parse(rawBody);

    if (input.imageBase64 && !input.imageMimeType) {
      throw new ApiError(400, "MIME_REQUIRED", "Specify imageMimeType for receipt photos");
    }

    const [tenant, wallets, parties, categories] = await Promise.all([
      db.tenant.findUnique({
        where: { id: access.workspace.tenantId },
        select: {
          id: true,
          aiMonthlyQuota: true,
          aiCallsUsed: true,
          aiQuotaResetAt: true,
        },
      }),
      db.wallet.findMany({
        where: {
          workspaceId,
          isActive: true,
          deletedAt: null,
          ...(access.isCustodianScoped ? { ownerUserId: user.id } : {}),
        },
        select: { id: true, name: true },
        orderBy: { createdAt: "asc" },
      }),
      db.party.findMany({
        where: {
          workspaceId,
          isActive: true,
          deletedAt: null,
          ...(access.isContributorScoped ? { linkedUserId: user.id } : {}),
        },
        select: { id: true, name: true, type: true },
        orderBy: { name: "asc" },
      }),
      db.category.findMany({
        where: { workspaceId, deletedAt: null },
        select: { id: true, name: true, kind: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const now = new Date();
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    let currentUsed = tenant?.aiCallsUsed ?? 0;
    const monthlyQuota = tenant?.aiMonthlyQuota ?? 100;

    if (
      tenant &&
      now.getTime() - tenant.aiQuotaResetAt.getTime() >= THIRTY_DAYS_MS
    ) {
      await db.tenant.update({
        where: { id: tenant.id },
        data: { aiCallsUsed: 0, aiQuotaResetAt: now },
      });
      currentUsed = 0;
    }

    const quotaExceeded = currentUsed >= monthlyQuota;

    const draft = await generateTransactionDraft({
      text: input.text,
      imageBase64: input.imageBase64,
      imageMimeType: input.imageMimeType,
      allowLiveAi: !quotaExceeded,
      context: { wallets, parties, categories },
    });

    if (draft.source === "ai" && tenant) {
      await db.tenant.update({
        where: { id: tenant.id },
        data: { aiCallsUsed: { increment: 1 } },
      });
      currentUsed += 1;
    }

    return apiSuccess(draft, {
      source: draft.source,
      quotaExceeded,
      aiCallsUsed: currentUsed,
      aiMonthlyQuota: monthlyQuota,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
