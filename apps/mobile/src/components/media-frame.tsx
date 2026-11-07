import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { cld, isVideoMedia, mediaUrl } from "@/lib/config";
import { makeStyles } from "@/providers/theme-provider";

type Props = {
  url: string | null | undefined;
  mediaType?: string | null;
  /** width / height of the frame. Height comes ONLY from this. */
  ratio: number;
  /** Explicit width (carousel pages); defaults to 100% of the parent. */
  width?: number;
  /** Play video only while on screen. */
  active?: boolean;
  muted?: boolean;
  /** Duck the clip's own sound under an attached song. */
  volume?: number;
  contentFit?: "cover" | "contain";
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * Fixed-ratio media frame (Instagram technique): the media cover-fills a
 * box whose size never depends on the media's natural dimensions; a
 * neutral surface + fade-in hides loading so rows never jump.
 */
export function MediaFrame({
  url,
  mediaType,
  ratio,
  width,
  active = true,
  muted = true,
  volume = 1,
  contentFit = "cover",
  style,
  children,
}: Props) {
  const styles = useStyles();
  const raw = mediaUrl(url ?? "");
  const isVideo = Boolean(raw) && isVideoMedia(mediaType ?? undefined, url ?? "");
  // Images: device-sized Cloudinary rendition instead of the original.
  const uri = isVideo ? raw : cld(raw, { w: 1080 });

  return (
    <View
      style={[
        styles.frame,
        width ? { width } : styles.fullWidth,
        { aspectRatio: ratio },
        style,
      ]}
    >
      {!uri ? null : isVideo ? (
        active ? (
          <FrameVideo
            uri={uri}
            muted={muted}
            volume={volume}
            contentFit={contentFit}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.videoIdle]} />
        )
      ) : (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={200}
          recyclingKey={uri}
        />
      )}
      {children}
    </View>
  );
}

function FrameVideo({
  uri,
  muted,
  volume,
  contentFit,
}: {
  uri: string;
  muted: boolean;
  volume: number;
  contentFit: "cover" | "contain";
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = muted;
    p.volume = volume;
    try {
      p.play();
    } catch {
      /* decoder may be busy */
    }
  });

  useEffect(() => {
    try {
      player.muted = muted;
      player.volume = volume;
      player.play();
    } catch {
      /* player released */
    }
  }, [muted, volume, player]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit={contentFit}
      nativeControls={false}
    />
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    frame: {
      overflow: "hidden",
      backgroundColor: colors.soft,
    },
    videoIdle: {
      backgroundColor: colors.media,
    },
    fullWidth: { width: "100%" },
  }),
);
