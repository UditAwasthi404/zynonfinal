import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { toast } from "./toast";

export type CapturedPhoto = { uri: string; width?: number };

const MAX_WIDTH = 1080;

/** Camera or gallery photo; null when cancelled or permission is denied. */
export async function capturePhoto(
  source: "camera" | "library",
): Promise<CapturedPhoto | null> {
  const perm =
    source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    toast.error(
      source === "camera"
        ? "Allow camera access to take a photo."
        : "Allow photo library access to continue.",
    );
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.9,
  };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width } : null;
}

/** Downscale to at most 1080px wide JPEG so uploads stay small. */
export async function preparePhotoForUpload(photo: CapturedPhoto) {
  const ctx = ImageManipulator.manipulate(photo.uri);
  if (photo.width && photo.width > MAX_WIDTH) ctx.resize({ width: MAX_WIDTH });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  return { uri: saved.uri, name: "photo.jpg", type: "image/jpeg" };
}
