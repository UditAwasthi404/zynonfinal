import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { cld, isVideoMedia, mediaUrl } from "@/lib/config";
import { makeStyles } from "@/providers/theme-provider";

/** Cloudinary video → first-frame JPG (expo-image can't decode MP4). */
export function videoPosterUrl(url: string): string | null {
  const abs = mediaUrl(url);
  if (!abs.includes("res.cloudinary.com") || !abs.includes("/video/upload/")) {
    return null;
  }
  return abs
    .replace("/video/upload/", "/video/upload/so_0,f_auto,q_auto,w_400,c_limit/")
    .replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, ".jpg");
}

/** Square, cover-fit grid tile (profile, explore, tags, places, saved). */
export function GridTile({
  url,
  mediaType,
  size,
}: {
  url: string;
  mediaType?: string | null;
  size: number;
}) {
  const styles = useStyles();
  const video = isVideoMedia(mediaType ?? undefined, url);
  const uri = video ? videoPosterUrl(url) : cld(url, { w: 400 });
  return (
    <View style={[styles.tile, { width: size, height: size }]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          recyclingKey={uri}
        />
      ) : null}
      {video ? (
        <Ionicons name="play" size={16} color="#fff" style={styles.badge} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    tile: { margin: 0.5, overflow: "hidden", backgroundColor: colors.soft },
    badge: {
      position: "absolute",
      top: 6,
      right: 6,
      textShadowColor: "rgba(0,0,0,0.6)",
      textShadowRadius: 4,
    },
  }),
);
