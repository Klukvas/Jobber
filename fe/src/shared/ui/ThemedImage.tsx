import type { CSSProperties } from "react";
import { cn } from "@/shared/lib/utils";

interface ThemedImageProps {
  readonly src: string;
  readonly darkSrc: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  readonly style?: CSSProperties;
}

/**
 * One image per theme, switched by the `.dark` class in CSS rather than by
 * the theme store: the prerendered HTML has no `.dark`, so a src chosen in
 * JS would flash the light shot and then download the second one. Both are
 * lazy, and the browser skips the hidden (`display: none`) one.
 *
 * Both keep the alt text: `display: none` already drops the hidden image from
 * the accessibility tree, so screen readers announce one image in either
 * theme. Marking the dark one `aria-hidden` would leave dark-theme readers
 * with no image at all, since which one is hidden is decided by CSS.
 */
export function ThemedImage({
  src,
  darkSrc,
  alt,
  width,
  height,
  className,
  style,
}: ThemedImageProps) {
  return (
    <>
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={cn(className, "dark:hidden")}
        style={style}
        loading="lazy"
        decoding="async"
      />
      <img
        src={darkSrc}
        alt={alt}
        width={width}
        height={height}
        className={cn(className, "hidden dark:block")}
        style={style}
        loading="lazy"
        decoding="async"
      />
    </>
  );
}
