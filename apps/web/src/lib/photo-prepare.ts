const MAX_WIDTH = 1080;

/** Re-encode an image as a JPEG at most 1080px wide so uploads stay small. */
export async function preparePhoto(source: Blob): Promise<File> {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode photo"))),
      "image/jpeg",
      0.85,
    ),
  );
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
