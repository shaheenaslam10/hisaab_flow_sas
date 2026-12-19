import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ApiError } from "@/lib/api";

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/webp",
  "image/jpeg",
  "image/png",
]);

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2MB

export type StorageDriverMode = "s3" | "local";

export interface StoredFileResult {
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageAdapter {
  save(params: {
    workspaceId: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFileResult>;
}

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

export function getLocalDataDir(
  env: Record<string, string | undefined> = process.env
): string {
  const configured = env.LOCAL_DATA_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), "data");
}

export function validateS3Config(
  env: Record<string, string | undefined> = process.env
): { ok: true; config: S3StorageConfig } | { ok: false; missing: string[] } {
  const endpoint = env.S3_ENDPOINT?.trim() ?? "";
  const region = env.S3_REGION?.trim() || "auto";
  const bucket = env.S3_BUCKET?.trim() ?? "";
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim() ?? "";
  const publicBaseUrl = (env.S3_PUBLIC_BASE_URL?.trim() ?? "").replace(
    /\/+$/,
    ""
  );

  const missing: string[] = [];
  if (!endpoint) missing.push("S3_ENDPOINT");
  if (!bucket) missing.push("S3_BUCKET");
  if (!accessKeyId) missing.push("S3_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("S3_SECRET_ACCESS_KEY");
  if (!publicBaseUrl) missing.push("S3_PUBLIC_BASE_URL");

  if (missing.length > 0) {
    return { ok: false, missing };
  }

  return {
    ok: true,
    config: {
      endpoint,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
      publicBaseUrl,
    },
  };
}

export function getActiveStorageDriver(
  env: Record<string, string | undefined> = process.env
): StorageDriverMode {
  return env.STORAGE_DRIVER?.trim().toLowerCase() === "s3" ? "s3" : "local";
}

function extensionForMime(mimeType: string): string {
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  throw new ApiError(
    400,
    "UNSUPPORTED_MEDIA",
    "Only WebP, JPEG, and PNG images are allowed"
  );
}

export function mimeForFilename(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return null;
}

export function sanitizeMediaWorkspaceId(workspaceId: string): string | null {
  if (
    !workspaceId ||
    workspaceId.includes("..") ||
    workspaceId.includes("/") ||
    workspaceId.includes("\\") ||
    !/^[a-zA-Z0-9_-]{3,64}$/.test(workspaceId)
  ) {
    return null;
  }
  return workspaceId;
}

export function sanitizeMediaFilename(filename: string): string | null {
  if (
    !filename ||
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\") ||
    !/^[a-zA-Z0-9_-]{4,100}\.(webp|jpg|jpeg|png)$/i.test(filename)
  ) {
    return null;
  }
  return filename;
}

function assertSafeWorkspaceSegment(workspaceId: string): string {
  const safe = sanitizeMediaWorkspaceId(workspaceId);
  if (!safe) {
    throw new ApiError(
      400,
      "INVALID_WORKSPACE",
      "Invalid workspace identifier for upload"
    );
  }
  return safe;
}

export async function resolveExistingLocalMediaFile(
  workspaceId: string,
  filename: string
): Promise<{ filePath: string; mimeType: string } | null> {
  const safeWs = sanitizeMediaWorkspaceId(workspaceId);
  const safeFile = sanitizeMediaFilename(filename);
  if (!safeWs || !safeFile) return null;

  const mimeType = mimeForFilename(safeFile);
  if (!mimeType) return null;

  const candidates = [
    path.join(getLocalDataDir(), "uploads", safeWs, safeFile),
    path.join(process.cwd(), "public", "uploads", safeWs, safeFile),
  ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(/*turbopackIgnore: true*/ candidate);
      if (stat.isFile()) {
        return { filePath: candidate, mimeType };
      }
    } catch {
      // Check next fallback location
    }
  }

  return null;
}

const localDiskStorage: StorageAdapter = {
  async save({ workspaceId, buffer, mimeType }) {
    const safeWs = assertSafeWorkspaceSegment(workspaceId);
    const ext = extensionForMime(mimeType);
    const filename = `${crypto.randomUUID()}.${ext}`;

    const uploadDir = path.join(getLocalDataDir(), "uploads", safeWs);
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buffer);

    return {
      url: `/api/v1/media/${safeWs}/${filename}`,
      mimeType,
      sizeBytes: buffer.byteLength,
    };
  },
};

function createS3StorageAdapter(config: S3StorageConfig): StorageAdapter {
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: false,
  });

  return {
    async save({ workspaceId, buffer, mimeType }) {
      const safeWs = assertSafeWorkspaceSegment(workspaceId);
      const ext = extensionForMime(mimeType);
      const key = `uploads/${safeWs}/${crypto.randomUUID()}.${ext}`;

      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
          CacheControl: "public, max-age=31536000, immutable",
        })
      );

      return {
        url: `${config.publicBaseUrl}/${key}`,
        mimeType,
        sizeBytes: buffer.byteLength,
      };
    },
  };
}

export function getStorageAdapter(): StorageAdapter {
  if (getActiveStorageDriver() === "s3") {
    const validated = validateS3Config();
    if (!validated.ok) {
      throw new ApiError(
        501,
        "STORAGE_NOT_CONFIGURED",
        `STORAGE_DRIVER=s3 requires: ${validated.missing.join(", ")}`
      );
    }
    return createS3StorageAdapter(validated.config);
  }
  return localDiskStorage;
}

export function detectImageMimeFromBytes(
  bytes: Uint8Array
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }

  return null;
}

export async function storeUploadedImage(
  workspaceId: string,
  file: File
): Promise<StoredFileResult> {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    throw new ApiError(
      400,
      "UNSUPPORTED_MEDIA",
      "Only WebP, JPEG, and PNG images are allowed"
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(
      400,
      "FILE_TOO_LARGE",
      "Image size must be between 1 byte and 2MB"
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime) {
    throw new ApiError(
      400,
      "UNSUPPORTED_MEDIA",
      "File content is not a valid WebP, JPEG, or PNG image"
    );
  }

  return getStorageAdapter().save({
    workspaceId,
    buffer,
    mimeType: detectedMime,
  });
}
