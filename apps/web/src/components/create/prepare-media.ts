/**
 * Client-side image prep: downscale + recompress (strips EXIF via canvas redraw).
 * Videos pass through unchanged (Wasm FFmpeg would be a later enhancement).
 */

const MAX_EDGE = 1920;
const JPEG_QUALITY = 0.84;

export async function prepareMediaFile(file: File): Promise<{
  file: File;
  compressed: boolean;
  originalBytes: number;
  resultBytes: number;
}> {
  const originalBytes = file.size;
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return { file, compressed: false, originalBytes, resultBytes: originalBytes };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return { file, compressed: false, originalBytes, resultBytes: originalBytes };
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();

    const preferWebp = file.type === "image/webp";
    const mime = preferWebp ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, JPEG_QUALITY),
    );
    if (!blob || blob.size >= originalBytes * 0.98) {
      return { file, compressed: false, originalBytes, resultBytes: originalBytes };
    }

    const ext = preferWebp ? "webp" : "jpg";
    const name = file.name.replace(/\.[^.]+$/, "") + `.${ext}`;
    const next = new File([blob], name, { type: mime, lastModified: Date.now() });
    return {
      file: next,
      compressed: true,
      originalBytes,
      resultBytes: next.size,
    };
  } catch {
    return { file, compressed: false, originalBytes, resultBytes: originalBytes };
  }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
