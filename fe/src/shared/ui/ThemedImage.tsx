import type { CSSProperties } from "react";
import { cn } from "@/shared/lib/utils";

interface ThemedImageProps {
  readonly src: string;
  readonly darkSrc: string;
  readonly srcSet?: string;
  readonly darkSrcSet?: string;
  readonly sizes?: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** The above-the-fold hero image: fetch it early instead of lazily. */
  readonly priority?: boolean;
}

/**
 * One image per theme, switched by the `.dark` class in CSS rather than by
 * the theme store: the prerendered HTML has no `.dark`, so a src chosen in
 * JS would flash the light shot and then download the second one. Both are
 * lazy, and the browser skips the hidden (`display: none`) one.
 *
 * `priority` makes only the light twin eager: which twin is visible is decided
 * by a class set from localStorage, and the HTML cannot pick an eager image by
 * it. Light is the default theme, so it gets the early fetch; the dark twin
 * stays lazy, so a light-theme visitor never downloads it. A dark-theme visitor
 * also fetches the light one.
 *
 * Both keep the alt text: `display: none` already drops the hidden image from
 * the accessibility tree, so screen readers announce one image in either
 * theme. Marking the dark one `aria-hidden` would leave dark-theme readers
 * with no image at all, since which one is hidden is decided by CSS.
 */
export function ThemedImage({
  src,
  darkSrc,
  srcSet,
  darkSrcSet,
  sizes,
  alt,
  width,
  height,
  className,
  style,
  priority = false,
}: ThemedImageProps) {
  return (
    <>
      <img
        src={src}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        alt={alt}
        width={width}
        height={height}
        className={cn(className, "dark:hidden")}
        style={style}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
      />
      <img
        src={darkSrc}
        srcSet={darkSrcSet}
        sizes={darkSrcSet ? sizes : undefined}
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
