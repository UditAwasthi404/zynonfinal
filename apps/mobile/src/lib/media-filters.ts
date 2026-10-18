/** Image filter presets. Baked via Cloudinary transforms after upload. */

export type FilterId =
  | "none"
  | "mono"
  | "sepia"
  | "vivid"
  | "cool"
  | "warm"
  | "soft";

export type MediaFilter = {
  id: FilterId;
  label: string;
  /** Cloudinary transformation segment (no trailing slash). */
  cloudinary?: string;
  /** Preview overlay tint (RGBA). */
  tint?: string;
  /** Chip swatch color. */
  swatch: string;
};

export const MEDIA_FILTERS: MediaFilter[] = [
  { id: "none", label: "Original", swatch: "#E8E4DF" },
  {
    id: "mono",
    label: "Mono",
    cloudinary: "e_grayscale",
    tint: "rgba(0,0,0,0.28)",
    swatch: "#6B6B6B",
  },
  {
    id: "sepia",
    label: "Sepia",
    cloudinary: "e_sepia",
    tint: "rgba(112,66,20,0.35)",
    swatch: "#A67C52",
  },
  {
    id: "vivid",
    label: "Vivid",
    cloudinary: "e_saturation:40,e_contrast:20",
    tint: "rgba(255,40,80,0.12)",
    swatch: "#E8456A",
  },
  {
    id: "cool",
    label: "Cool",
    cloudinary: "e_art:zorro",
    tint: "rgba(40,90,180,0.22)",
    swatch: "#4A7FCF",
  },
  {
    id: "warm",
    label: "Warm",
    cloudinary: "e_art:audrey",
    tint: "rgba(255,140,40,0.22)",
    swatch: "#E89A3C",
  },
  {
    id: "soft",
    label: "Soft",
    cloudinary: "e_vibrance:30,e_contrast:-10",
    tint: "rgba(255,255,255,0.18)",
    swatch: "#F2E6DC",
  },
];

export function applyCloudinaryFilter(url: string, filterId: FilterId): string {
  if (filterId === "none") return url;
  const filter = MEDIA_FILTERS.find((f) => f.id === filterId);
  if (!filter?.cloudinary) return url;
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  return url.replace("/upload/", `/upload/${filter.cloudinary}/`);
}
