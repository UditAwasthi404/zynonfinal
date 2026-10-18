import {
  forwardRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";

type Props = Omit<HTMLAttributes<HTMLDivElement>, "style"> & {
  /** width / height of the frame (e.g. 0.8 for 4:5, 9/16 for stories). */
  ratio: number;
  children?: ReactNode;
  style?: CSSProperties;
};

/**
 * Fixed-ratio frame. Width = container width, height = width / ratio.
 * Children (MediaFrame) fill it absolutely; a neutral surface shows while
 * media loads so nothing reflows.
 */
export const MediaBox = forwardRef<HTMLDivElement, Props>(function MediaBox(
  { ratio, className = "", style, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      {...rest}
      className={["z-media-box relative w-full overflow-hidden", className]
        .filter(Boolean)
        .join(" ")}
      style={{ aspectRatio: String(ratio), ...style }}
    >
      {children}
    </div>
  );
});
