import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { getAndroidApkDownloadTarget } from "@/lib/releases";

export async function GET() {
  try {
    const target = await getAndroidApkDownloadTarget();
    if (!target) {
      throw new ApiError(
        404,
        "APK_NOT_AVAILABLE",
        "Android APK release has not been uploaded yet"
      );
    }

    const versionLabel = target.meta.version ?? "1.0.0";
    const downloadName = `HisaabFlow-v${versionLabel}.apk`;
    const nodeStream = createReadStream(target.filePath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Content-Length": String(target.meta.sizeBytes),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
