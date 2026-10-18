/**
 * ImageKit video player needs a non-empty `imagekitId`.
 * Media may still live on Cloudinary — playback works for any MP4 URL;
 * ImageKit ABS / seek-thumbnails only apply to `ik.imagekit.io` sources.
 */
export function getImagekitId(): string {
  return (
    process.env.NEXT_PUBLIC_IMAGEKIT_ID?.trim() ||
    process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(
      /^https?:\/\/ik\.imagekit\.io\//i,
      "",
    )
      .split("/")[0]
      ?.trim() ||
    "zynon"
  );
}

export function isImagekitUrl(url: string | null | undefined): boolean {
  return Boolean(url && /ik\.imagekit\.io/i.test(url));
}
