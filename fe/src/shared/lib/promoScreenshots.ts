// Bump after retaking promo screenshots to refresh CDN and browser caches.
const PROMO_SCREENSHOT_VERSION = "20261228b";

/** Captured at 1280×800 and DPR 2; `X@1280.png` is the same shot halved. */
const FULL_WIDTH = 2560;
const SMALL_WIDTH = 1280;
const FULL_HEIGHT = 1600;

/**
 * Rendered widths for `sizes`: the public container is 1180px with 24px
 * padding on each side, and feature rows split it in two with a 64px gap
 * from `lg`.
 */
export const PROMO_SIZES_FULL = "(min-width: 1180px) 1132px, calc(100vw - 48px)";
export const PROMO_SIZES_HALF =
  "(min-width: 1180px) 534px, (min-width: 1024px) calc(50vw - 56px), calc(100vw - 48px)";

export function promoScreenshotSrc(filename: string): string {
  return `/screenshots/${filename}?v=${PROMO_SCREENSHOT_VERSION}`;
}

/** The dark-theme twin of a screenshot: `X.png` is served as `X.dark.png`. */
export function promoScreenshotDarkSrc(filename: string): string {
  return promoScreenshotSrc(toDark(filename));
}

function toDark(filename: string): string {
  return filename.replace(/\.png$/, ".dark.png");
}

function srcSetFor(filename: string): string {
  const small = filename.replace(/\.png$/, `@${SMALL_WIDTH}.png`);
  return `${promoScreenshotSrc(small)} ${SMALL_WIDTH}w, ${promoScreenshotSrc(filename)} ${FULL_WIDTH}w`;
}

/** Both theme twins of a screenshot with their 1280/2560 `srcset`, for BrowserMockup or ThemedImage. */
export function promoScreenshot(filename: string) {
  return {
    src: promoScreenshotSrc(filename),
    darkSrc: promoScreenshotDarkSrc(filename),
    srcSet: srcSetFor(filename),
    darkSrcSet: srcSetFor(toDark(filename)),
    width: FULL_WIDTH,
    height: FULL_HEIGHT,
  } as const;
}
