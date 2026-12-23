import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import { resolveExistingLocalMediaFile } from "@/lib/storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ workspaceId: string; filename: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { workspaceId, filename } = await context.params;
    await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const resolved = await resolveExistingLocalMediaFile(workspaceId, filename);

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
