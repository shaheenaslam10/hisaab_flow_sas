import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { resolveExistingLocalMediaFile } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ workspaceId: string; filename: string }> }
) {
  try {
    const { workspaceId, filename } = await context.params;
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
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
