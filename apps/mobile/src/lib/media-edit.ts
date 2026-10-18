import { manipulateAsync, SaveFormat } from "expo-image-manipulator";

export type AspectId = "1:1" | "4:5" | "16:9" | "original";

export const ASPECTS: { id: AspectId; label: string; ratio: number | null }[] =
  [
    { id: "original", label: "Original", ratio: null },
    { id: "1:1", label: "1:1", ratio: 1 },
    { id: "4:5", label: "4:5", ratio: 4 / 5 },
    { id: "16:9", label: "16:9", ratio: 16 / 9 },
  ];

/**
 * Center-crop an image to the target aspect ratio and return a new local URI.
 * Videos are left unchanged (use Cloudinary trim for clips).
 */
export async function cropImageToAspect(
  uri: string,
  aspect: AspectId,
): Promise<string> {
  if (aspect === "original") return uri;
  const target = ASPECTS.find((a) => a.id === aspect)?.ratio;
  if (!target) return uri;

  const meta = await manipulateAsync(uri, [], { format: SaveFormat.JPEG });
  const w = meta.width;
  const h = meta.height;
  if (!w || !h) return uri;

  const current = w / h;
  let cropW = w;
  let cropH = h;
  let originX = 0;
  let originY = 0;

  if (current > target) {
    cropW = Math.round(h * target);
    originX = Math.round((w - cropW) / 2);
  } else if (current < target) {
    cropH = Math.round(w / target);
    originY = Math.round((h - cropH) / 2);
  } else {
    return uri;
  }

  const result = await manipulateAsync(
    uri,
    [
      {
        crop: {
          originX,
          originY,
          width: cropW,
          height: cropH,
        },
      },
    ],
    { compress: 0.92, format: SaveFormat.JPEG },
  );
  return result.uri;
}
