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
  /** The above-the-fold hero image: fetched at high priority. */
  readonly priority?: boolean;
}

/**
 * One image per theme, switched by the `.dark` class in CSS rather than by
 * the theme store: the prerendered HTML has no `.dark`, so a src chosen in
 * JS would flash the light shot and then download the second one. Both are
 * lazy, and the browser skips the hidden (`display: none`) one.
 *
 * `priority` (the above-the-fold hero) raises both twins to
 * `fetchpriority="high"` but keeps them lazy. Which twin is visible is decided
 * by a class set from localStorage, so the HTML cannot make only that one
 * eager, and an eager hidden twin would be downloaded for nothing. A lazy image
 * in the viewport is fetched right after layout, the hidden one never is.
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
        loading="lazy"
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
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
      />
    </>
  );
}
