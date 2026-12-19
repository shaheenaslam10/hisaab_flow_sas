export interface CompressImageOptions {
  maxWidth?: number;
  maxBytes?: number;
}

const DEFAULT_MAX_WIDTH = 1280;
const DEFAULT_MAX_BYTES = 400 * 1024; // 400KB
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5, 0.38];

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image"));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses any browser image File to WebP (<= maxWidth px, stepping quality down
 * until <= 400KB). Gracefully falls back to the original File if non-image or
 * if Canvas/WebP encoding is unavailable.
 */
export async function compressImageToWebP(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  if (!file.type.startsWith("image/")) {
    return file;
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  if (file.type === "image/webp" && file.size <= maxBytes) {
    return file;
  }

  try {
    const img = await loadImage(file);
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let bestBlob: Blob | null = null;
    for (const quality of QUALITY_STEPS) {
      const blob = await canvasToBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") {
        // Browser does not support WebP encoding; fall back cleanly.
        return file;
      }
      bestBlob = blob;
      if (blob.size <= maxBytes) {
        break;
      }
    }

    if (!bestBlob) return file;

    const baseName = file.name.replace(/\.[^/.]+$/, "") || "photo";
    return new File([bestBlob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
