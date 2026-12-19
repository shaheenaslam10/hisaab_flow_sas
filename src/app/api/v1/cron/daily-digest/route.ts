import crypto from "node:crypto";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { db } from "@/lib/db";
import {
  buildWorkspaceDailyDigest,
  type DailyDigestPayload,
} from "@/lib/digest";
import { normalizeLocale } from "@/lib/i18n";

function safeTokenEquals(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const expectedSecret = process.env.CRON_SECRET?.trim();
    if (!expectedSecret) {
      throw new ApiError(
        503,
        "CRON_NOT_CONFIGURED",
        "CRON_SECRET is not configured on this server"
      );
    }

    const authHeader = req.headers.get("authorization") ?? "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!bearer || !safeTokenEquals(bearer, expectedSecret)) {
      throw new ApiError(401, "UNAUTHORIZED", "Invalid cron bearer token");
    }

    const workspaces = await db.workspace.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        tenant: {
          isSuspended: false,
          deletedAt: null,
        },
      },
      include: {
        tenant: {
          select: {
            owner: { select: { preferredLocale: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const digests: DailyDigestPayload[] = [];
    for (const ws of workspaces) {
      const digest = await buildWorkspaceDailyDigest({
        workspaceId: ws.id,
        workspaceName: ws.name,
        currency: ws.currency,
        locale: normalizeLocale(ws.tenant.owner.preferredLocale),
      });
      digests.push(digest);
    }

    const webhookUrl = process.env.DIGEST_WEBHOOK_URL?.trim();
    let webhookDelivered = false;
    let webhookStatus: number | null = null;

    if (webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "hisaabflow.daily_digest",
            generatedAt: new Date().toISOString(),
            workspaceCount: digests.length,
            digests,
          }),
          signal: AbortSignal.timeout(10000),
        });
        webhookDelivered = res.ok;
        webhookStatus = res.status;
      } catch {
        webhookDelivered = false;
      }
    }

    return apiSuccess(
      {
        processedWorkspaces: digests.length,
        webhookConfigured: Boolean(webhookUrl),
        webhookDelivered,
        webhookStatus,
        digests,
      },
      { generatedAt: new Date().toISOString() }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
