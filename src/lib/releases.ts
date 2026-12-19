import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/api";
import { getLocalDataDir } from "@/lib/storage";

export const MAX_APK_BYTES = 150 * 1024 * 1024; // 150MB
export const ANDROID_APK_DOWNLOAD_URL = "/api/v1/downloads/android-apk";

export interface AndroidReleaseMetadata {
  available: boolean;
  version: string | null;
  fileName: string | null;
  sizeBytes: number;
  releaseNotes: string | null;
  uploadedAt: string | null;
  downloadUrl: string;
}

interface StoredReleaseJson {
  version: string;
  fileName: string;
  sizeBytes: number;
  releaseNotes: string | null;
  uploadedAt: string;
}

/**
 * Android .apk packages are ZIP archives starting with PK\x03\x04.
 */
export function isValidApkMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function getReleasesDir(): string {
  return path.join(getLocalDataDir(), "releases");
}

function getLatestApkPath(): string {
  return path.join(getReleasesDir(), "hisaabflow-latest.apk");
}

function getLatestMetaPath(): string {
  return path.join(getReleasesDir(), "latest.json");
}

export function sanitizeVersionLabel(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, "");
  if (cleaned.length < 1 || cleaned.length > 32) {
    throw new ApiError(
      400,
      "INVALID_VERSION",
      "Provide a valid version label (e.g., 1.0.0)"
    );
  }
  return cleaned;
}

export async function getAndroidReleaseMeta(): Promise<AndroidReleaseMetadata> {
  const apkPath = getLatestApkPath();
  const metaPath = getLatestMetaPath();

  try {
    const [apkStat, metaRaw] = await Promise.all([
      fs.stat(apkPath),
      fs.readFile(metaPath, "utf8"),
    ]);
    if (!apkStat.isFile() || apkStat.size <= 0) {
      return {
        available: false,
        version: null,
        fileName: null,
        sizeBytes: 0,
        releaseNotes: null,
        uploadedAt: null,
        downloadUrl: ANDROID_APK_DOWNLOAD_URL,
      };
    }

    const parsed = JSON.parse(metaRaw) as Partial<StoredReleaseJson>;
    const version =
      typeof parsed.version === "string" && parsed.version.trim()
        ? parsed.version.trim()
        : "1.0.0";
    const fileName =
      typeof parsed.fileName === "string" && parsed.fileName.trim()
        ? parsed.fileName.trim()
        : `HisaabFlow-v${version}.apk`;

    return {
      available: true,
      version,
      fileName,
      sizeBytes: apkStat.size,
      releaseNotes:
        typeof parsed.releaseNotes === "string" ? parsed.releaseNotes : null,
      uploadedAt:
        typeof parsed.uploadedAt === "string"
          ? parsed.uploadedAt
          : apkStat.mtime.toISOString(),
      downloadUrl: ANDROID_APK_DOWNLOAD_URL,
    };
  } catch {
    return {
      available: false,
      version: null,
      fileName: null,
      sizeBytes: 0,
      releaseNotes: null,
      uploadedAt: null,
      downloadUrl: ANDROID_APK_DOWNLOAD_URL,
    };
  }
}

export async function getAndroidApkDownloadTarget(): Promise<{
  filePath: string;
  meta: AndroidReleaseMetadata;
} | null> {
  const meta = await getAndroidReleaseMeta();
  if (!meta.available) return null;
  return {
    filePath: getLatestApkPath(),
    meta,
  };
}

export async function saveAndroidRelease(params: {
  buffer: Buffer;
  version: string;
  releaseNotes?: string | null;
}): Promise<AndroidReleaseMetadata> {
  if (params.buffer.byteLength <= 0 || params.buffer.byteLength > MAX_APK_BYTES) {
    throw new ApiError(
      400,
      "FILE_TOO_LARGE",
      "APK file size must be between 1 byte and 150MB"
    );
  }

  if (!isValidApkMagicBytes(params.buffer)) {
    throw new ApiError(
      400,
      "INVALID_APK_FILE",
      "Uploaded file is not a valid Android APK archive (missing PK zip signature)"
    );
  }

  const version = sanitizeVersionLabel(params.version);
  const fileName = `HisaabFlow-v${version}.apk`;
  const uploadedAt = new Date().toISOString();
  const releaseNotes = params.releaseNotes?.trim().slice(0, 500) || null;

  const dir = getReleasesDir();
  await fs.mkdir(dir, { recursive: true });

  const suffix = crypto.randomBytes(6).toString("hex");
  const tmpApk = path.join(dir, `hisaabflow-${suffix}.apk.tmp`);
  const tmpMeta = path.join(dir, `latest-${suffix}.json.tmp`);

  const storedMeta: StoredReleaseJson = {
    version,
    fileName,
    sizeBytes: params.buffer.byteLength,
    releaseNotes,
    uploadedAt,
  };

  await fs.writeFile(tmpApk, params.buffer);
  await fs.writeFile(tmpMeta, JSON.stringify(storedMeta, null, 2), "utf8");

  // Atomic swap on POSIX & Windows
  await fs.rename(tmpApk, getLatestApkPath());
  await fs.rename(tmpMeta, getLatestMetaPath());

  return {
    available: true,
    ...storedMeta,
    downloadUrl: ANDROID_APK_DOWNLOAD_URL,
  };
}
