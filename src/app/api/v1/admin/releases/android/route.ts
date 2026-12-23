import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { writePlatformAudit } from "@/lib/platform-auth";
import { MAX_APK_BYTES, saveAndroidRelease } from "@/lib/releases";
import { requireSuperAdmin } from "@/lib/super-admin";

export async function POST(req: Request) {
  try {
    const { user } = await requireSuperAdmin(req);
    const formData = await req.formData();

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new ApiError(400, "FILE_REQUIRED", "Attach an Android .apk file");
    }

    const fileNameLower = fileEntry.name.toLowerCase();
    if (!fileNameLower.endsWith(".apk")) {
      throw new ApiError(
        400,
        "INVALID_EXTENSION",
        "Only .apk Android package files are allowed"
      );
    }

    const rawVersion = formData.get("version");
    const version =
      typeof rawVersion === "string" && rawVersion.trim().length > 0
        ? rawVersion.trim()
        : "";
    if (!version) {
      throw new ApiError(
        400,
        "VERSION_REQUIRED",
        "Provide a release version (e.g., 1.0.0)"
      );
    }

    const rawNotes = formData.get("releaseNotes");
    const releaseNotes =
      typeof rawNotes === "string" && rawNotes.trim().length > 0
        ? rawNotes.trim()
        : null;

    if (fileEntry.size <= 0 || fileEntry.size > MAX_APK_BYTES) {
      throw new ApiError(
        400,
        "APK_SIZE_INVALID",
        "APK file size must be between 1 byte and 150MB"
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveAndroidRelease({
      buffer,
      version,
      releaseNotes,
    });


    await writePlatformAudit({
      adminId: user.id,
      action: "ADMIN_ANDROID_APK_UPLOADED",
      entityType: "AndroidRelease",
      entityId: saved.version ?? "latest",
      metadata: {
        version: saved.version,
        fileName: saved.fileName,
        sizeBytes: saved.sizeBytes,
      },
    });

    return apiSuccess(saved, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
