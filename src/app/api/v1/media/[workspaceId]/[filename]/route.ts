import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";
import {
  resolveExistingLocalMediaFile,
  sanitizeMediaFilename,
  sanitizeMediaWorkspaceId,
} from "@/lib/storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ workspaceId: string; filename: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { workspaceId, filename } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const safeWs = sanitizeMediaWorkspaceId(workspaceId);
    const safeFile = sanitizeMediaFilename(filename);
    if (!safeWs || !safeFile) {
      throw new ApiError(404, "MEDIA_NOT_FOUND", "Media file not found");
    }

    // Scope CONTRIBUTOR / CUSTODIAN to their own uploaded media (or contributor's own work-log photos)
    if (access.isContributorScoped || access.isCustodianScoped) {
      const mediaUrl = `/api/v1/media/${safeWs}/${safeFile}`;
      const attachment = await db.attachment.findFirst({
        where: { workspaceId: safeWs, url: mediaUrl },
        select: {
          uploadedByUserId: true,
          entityType: true,
          entityId: true,
        },
      });

      if (!attachment) {
        throw new ApiError(403, "FORBIDDEN", "You do not have access to this media file");
      }

      let allowed = attachment.uploadedByUserId === user.id;
      if (!allowed && access.isContributorScoped && attachment.entityType === "WORK_LOG") {
        const ownLog = await db.workLog.findFirst({
          where: {
            id: attachment.entityId,
            workspaceId: safeWs,
            OR: [
              { submittedByUserId: user.id },
              { party: { linkedUserId: user.id } },
            ],
          },
          select: { id: true },
        });
        allowed = Boolean(ownLog);
      }

      if (!allowed) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Your role can only view media attached to your own entries"
        );
      }
    }

    const resolved = await resolveExistingLocalMediaFile(safeWs, safeFile);

    if (!resolved) {
      throw new ApiError(404, "MEDIA_NOT_FOUND", "Media file not found");
    }

    const bytes = await fs.readFile(resolved.filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": resolved.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
